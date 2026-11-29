import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AppError } from '../../../../core/domain/app-error';
import { isUuid } from '../../../../core/domain/dates';
import { sanitizeFreeText } from '../../../../core/domain/text';
import {
  formatBranchDate,
  formatBranchTimeRange,
  parseUtcMillis,
  startOfBranchDayMillis,
} from '../../../../core/time/branch-time';
import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { describeError } from '../../../../shared/presentation/error-message';
import { Crumb } from '../../../../shared/presentation/molecules/breadcrumbs';
import { PageHeaderComponent } from '../../../../shared/presentation/organisms/page-header';
import {
  CancellationApprovalResult,
  CancellationCandidate,
} from '../../domain/entities/appointment';
import { cancellationWindowOpen } from '../../domain/entities/appointment';
import { ApproveCancellation } from '../../domain/usecases/approve-cancellation';
import { ListCancellationCandidates } from '../../domain/usecases/list-cancellation-candidates';

/** The most rows the server returns in one listing. A full page means some may be left out. */
const LIST_LIMIT = 200;

@Component({
  selector: 'app-cancellation-approval-page',
  imports: [FormsModule, BannerComponent, PageHeaderComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .approval-form {
      display: grid;
      gap: 20px;
      max-width: 680px;
    }
    .field-group {
      display: grid;
      gap: 6px;
    }
    .input-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .input-row select,
    .input-row input {
      flex: 1;
    }
    .char-count {
      text-align: right;
      font-size: 12px;
      color: var(--muted, #64748b);
    }
    .field-error {
      color: var(--danger, #dc2626);
      font-size: 13px;
      font-weight: 500;
    }
    .callout {
      padding: 14px 16px;
      border-radius: 12px;
      background: var(--blue-tint, #eef3fb);
      border: 1px solid var(--border, #dbe3f0);
      color: var(--blue-text, #1d4f91);
      font-size: 14px;
      line-height: 1.5;
    }
    .appointment-summary-box {
      padding: 12px 16px;
      border-radius: 10px;
      background: var(--surface-subtle, #f8fafc);
      border: 1px solid var(--border, #e2e8f0);
    }
    .actions {
      display: flex;
      gap: 12px;
      align-items: center;
    }
  `,
  template: `
    <div class="stack">
      <app-page-header
        area="Citas médicas"
        title="Aprobación de cancelación"
        [crumbs]="crumbs"
      >
        <p lede class="muted">
          Autoriza de forma excepcional la cancelación de citas médicas fuera de cupo o plazo.
        </p>
      </app-page-header>

      @if (notice(); as text) {
        <app-banner tone="success">{{ text }}</app-banner>
      }

      @if (error(); as errText) {
        <app-banner tone="danger">{{ errText }}</app-banner>
      }

      <div class="card stack">
        <div class="callout">
          <strong>Flujo administrativo:</strong>
          Elige la cita de la lista (solo aparecen las de hoy en adelante). Una vez registrada la
          aprobación, el médico podrá cancelar la cita desde su agenda médica sin ser bloqueado.
        </div>

        <form class="approval-form" (ngSubmit)="onSubmit()">
            <div class="field-group">
              <label for="appointment-select">
                <strong>Cita médica a autorizar</strong>
              </label>

              @if (loadAppointmentsError(); as loadErr) {
                <span class="field-error">{{ loadErr }}</span>
                <div class="input-row">
                  <button type="button" class="btn btn--small" (click)="loadAppointments()">
                    Reintentar
                  </button>
                </div>
              } @else if (loadingAppointments()) {
                <p class="muted small">Cargando citas confirmadas...</p>
              } @else if (appointments().length === 0) {
                <p class="muted small">
                  No hay citas confirmadas de hoy en adelante.
                </p>
              }

              <div class="input-row">
                <select
                  id="appointment-select"
                  name="appointmentSelect"
                  class="input"
                  [ngModel]="selectedOption()"
                  (ngModelChange)="onSelectOption($event)"
                  [disabled]="submitting() || loadingAppointments()"
                >
                  <option value="">-- Selecciona una cita --</option>
                  @for (appt of appointments(); track appt.id) {
                    <option [value]="appt.id" [disabled]="appt.hasApproval" [selected]="selectedOption() === appt.id">
                      {{ formatAppointmentOption(appt) }}
                    </option>
                  }
                </select>
                <button
                  type="button"
                  class="btn btn--small"
                  [disabled]="submitting() || loadingAppointments()"
                  (click)="loadAppointments()"
                  title="Recargar citas disponibles"
                >
                  Actualizar
                </button>
              </div>

              @if (appointments().length >= listLimit && !loadingAppointments()) {
                <p class="muted small">
                  Se muestran las primeras {{ listLimit }} citas de hoy en adelante.
                </p>
              }

              @if (appointmentIdError(); as err) {
                <span class="field-error">{{ err }}</span>
              }
            </div>

          @if (selectedAppointment(); as appt) {
            <div class="appointment-summary-box stack">
              <div class="row spread">
                <div>
                  <strong>{{ dateOf(appt.startUtc) }} &bull; {{ timeRangeOf(appt.startUtc, appt.endUtc) }}</strong>
                  <p class="muted small">
                    Médico: <strong>Dr(a). {{ appt.doctor.name }}</strong>
                    @if (appt.doctor.professionalRegistration) {
                      &bull; Nº Registro: <strong>{{ appt.doctor.professionalRegistration }}</strong>
                    }
                  </p>
                </div>
                <div>
                  @if (appt.hasApproval) {
                    <span class="badge badge--warning">Ya cuenta con aprobación</span>
                  } @else {
                    <span class="badge badge--neutral">ID: {{ appt.id }}</span>
                  }
                </div>
              </div>
            </div>
          }

          <div class="field-group">
            <label for="approval-reason">
              <strong>Motivo de la aprobación</strong>
            </label>
            <textarea
              id="approval-reason"
              name="approvalReason"
              class="input"
              rows="4"
              maxlength="1500"
              placeholder="Detalla el motivo por el cual se autoriza esta cancelación..."
              [ngModel]="reason()"
              (ngModelChange)="onReasonChange($event)"
              (input)="onReasonInput($event)"
              [disabled]="submitting()"
            ></textarea>
            <div class="char-count">{{ reason().length }} / 1500 caracteres</div>
            @if (reasonError(); as err) {
              <span class="field-error">{{ err }}</span>
            }
          </div>

          <div class="actions">
            <button
              type="submit"
              class="btn btn--primary"
              [disabled]="submitting() || !appointmentId() || (selectedAppointment()?.hasApproval ?? false) || windowClosed()"
            >
              {{ submitting() ? 'Registrando aprobación...' : 'Registrar aprobación' }}
            </button>
            <button
              type="button"
              class="btn"
              [disabled]="submitting()"
              (click)="onReset()"
            >
              Limpiar
            </button>
            <a routerLink="/inicio" class="btn btn--ghost">Volver al inicio</a>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class CancellationApprovalPage implements OnInit {
  private readonly approveCancellation = inject(ApproveCancellation);
  private readonly listCancellationCandidates = inject(ListCancellationCandidates);
  private readonly route = inject(ActivatedRoute);

  protected readonly crumbs: readonly Crumb[] = [
    { label: 'Inicio', link: '/inicio' },
    { label: 'Aprobación de cancelación' },
  ];

  protected readonly listLimit = LIST_LIMIT;

  protected readonly appointments = signal<readonly CancellationCandidate[]>([]);
  protected readonly loadingAppointments = signal(false);
  protected readonly loadAppointmentsError = signal<string | null>(null);

  protected readonly selectedOption = signal<string>('');
  protected readonly appointmentId = signal(
    this.route.snapshot.queryParamMap.get('cita_id') ??
      this.route.snapshot.queryParamMap.get('id') ??
      '',
  );
  protected readonly reason = signal('');

  protected readonly submitting = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly appointmentIdError = signal<string | null>(null);
  protected readonly reasonError = signal<string | null>(null);

  protected readonly selectedAppointment = computed(() => {
    const id = this.appointmentId().trim().toLowerCase();
    if (!id) {
      return null;
    }
    return this.appointments().find((a) => a.id.toLowerCase() === id) ?? null;
  });

  /** An approval comes too late once the appointment's cancellation window has closed. */
  protected windowClosed(): boolean {
    const appointment = this.selectedAppointment();
    return appointment !== null && !cancellationWindowOpen(appointment.startUtc);
  }

  async ngOnInit(): Promise<void> {
    await this.loadAppointments(true);
  }

  /**
   * Loads the confirmed appointments for the current search. The first load honours an
   * appointment id given in the URL; later loads only keep the selector consistent.
   */
  protected async loadAppointments(initial = false): Promise<void> {
    this.loadingAppointments.set(true);
    this.loadAppointmentsError.set(null);
    try {
      const items = await this.listCancellationCandidates.execute({
        status: 'CONFIRMADA',
        doctorRegistration: null,
        limit: LIST_LIMIT,
      });
      // Only today onwards: an appointment already past cannot be authorized for cancellation.
      const from = startOfBranchDayMillis();
      const upcoming = items
        .filter((a) => parseUtcMillis(a.startUtc) >= from)
        .sort((a, b) => parseUtcMillis(a.startUtc) - parseUtcMillis(b.startUtc));
      this.appointments.set(upcoming);
      if (initial) {
        this.selectInitialAppointment(upcoming);
      } else {
        this.keepSelectionConsistent(upcoming);
      }
    } catch (err) {
      this.loadAppointmentsError.set(describeError(err).message);
    } finally {
      this.loadingAppointments.set(false);
    }
  }

  /** The first load: keeps the URL appointment selected when it is listed, else the first one. */
  private selectInitialAppointment(items: readonly CancellationCandidate[]): void {
    const currentId = this.appointmentId().trim().toLowerCase();
    const found = currentId ? items.find((a) => a.id.toLowerCase() === currentId) : undefined;
    const pick = found ?? items.find((a) => !a.hasApproval) ?? items[0];
    this.selectedOption.set(pick?.id ?? '');
    this.appointmentId.set(pick?.id ?? '');
  }

  /** Later loads: keep the current choice if it is still listed, else pick the first listed one. */
  private keepSelectionConsistent(items: readonly CancellationCandidate[]): void {
    const current = this.appointmentId().trim().toLowerCase();
    const kept = current ? items.find((a) => a.id.toLowerCase() === current) : undefined;
    if (kept) {
      this.selectedOption.set(kept.id);
      return;
    }
    const first = items.find((a) => !a.hasApproval) ?? items[0];
    this.selectedOption.set(first?.id ?? '');
    this.appointmentId.set(first?.id ?? '');
  }

  protected formatAppointmentOption(appt: CancellationCandidate): string {
    const date = this.dateOf(appt.startUtc);
    const time = this.timeRangeOf(appt.startUtc, appt.endUtc);
    const doctor = `Dr(a). ${appt.doctor.name}`;
    const reg = appt.doctor.professionalRegistration
      ? ` [Nº ${appt.doctor.professionalRegistration}]`
      : '';
    const statusNote = appt.hasApproval ? ' (Ya cuenta con aprobación)' : '';
    return `${date} ${time} - ${doctor}${reg}${statusNote}`;
  }

  protected dateOf(utc: string): string {
    return formatBranchDate(utc);
  }

  protected timeRangeOf(startUtc: string, endUtc: string): string {
    return formatBranchTimeRange(startUtc, endUtc);
  }

  protected onSelectOption(value: string): void {
    this.selectedOption.set(value);
    this.appointmentId.set(value);
    if (this.appointmentIdError()) {
      this.appointmentIdError.set(null);
    }
  }

  protected onSelectChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.onSelectOption(value);
  }

  protected onReasonChange(value: string): void {
    const cleaned = sanitizeFreeText(value);
    this.reason.set(cleaned);
    if (this.reasonError()) {
      this.reasonError.set(null);
    }
  }

  protected onReasonInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    const cleaned = sanitizeFreeText(value);
    if (cleaned !== value) {
      (event.target as HTMLTextAreaElement).value = cleaned;
    }
    this.onReasonChange(cleaned);
  }

  protected onReset(): void {
    this.reason.set('');
    this.appointmentIdError.set(null);
    this.reasonError.set(null);
    this.notice.set(null);
    this.error.set(null);
    const items = this.appointments();
    const first = items.find((a) => !a.hasApproval) ?? items[0];
    this.selectedOption.set(first?.id ?? '');
    this.appointmentId.set(first?.id ?? '');
  }

  protected async onSubmit(): Promise<void> {
    this.notice.set(null);
    this.error.set(null);

    const id = this.appointmentId().trim();
    const motivo = this.reason().trim();

    let hasClientErrors = false;
    if (!id || !isUuid(id)) {
      this.appointmentIdError.set('Selecciona una cita de la lista.');
      hasClientErrors = true;
    } else {
      this.appointmentIdError.set(null);
    }

    if (motivo.length < 1) {
      this.reasonError.set('El motivo de la aprobación es obligatorio.');
      hasClientErrors = true;
    } else if (motivo.length > 1500) {
      this.reasonError.set('El motivo no puede superar los 1500 caracteres.');
      hasClientErrors = true;
    } else {
      this.reasonError.set(null);
    }

    if (hasClientErrors) {
      return;
    }

    this.submitting.set(true);
    try {
      const result: CancellationApprovalResult = await this.approveCancellation.execute({
        appointmentId: id,
        reason: motivo,
      });

      this.notice.set(
        `Aprobación registrada con éxito para la cita ${result.appointmentId}. El médico ya puede proceder a cancelarla.`,
      );
      this.reason.set('');
      await this.loadAppointments();
    } catch (err) {
      if (err instanceof AppError && err.status === 409) {
        this.error.set(
          'Esta cita ya cuenta con una aprobación registrada o ya no puede ser cancelada.',
        );
      } else if (err instanceof AppError && err.status === 404) {
        this.error.set('No encontramos ninguna cita con el identificador ingresado.');
      } else if (err instanceof AppError && err.status === 403) {
        this.error.set('No tienes permiso para aprobar cancelaciones de citas.');
      } else {
        this.error.set(describeError(err).message);
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
