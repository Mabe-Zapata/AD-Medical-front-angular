import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ContingencyModeService } from '../../../../core/http/contingency-mode.service';
import { formatBranchDate, formatBranchTimeRange } from '../../../../core/time/branch-time';
import { describeError } from '../../../../shared/presentation/error-message';
import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { Crumb } from '../../../../shared/presentation/molecules/breadcrumbs';
import { OptionCombobox } from '../../../../shared/presentation/molecules/option-combobox';
import { PaginatorComponent } from '../../../../shared/presentation/molecules/paginator';
import { PageHeaderComponent } from '../../../../shared/presentation/organisms/page-header';
import { PageState } from '../../../../shared/presentation/pagination';
import {
  Consultorio,
  DAY_NAMES,
  DoctorHours,
  DoctorOption,
  GenerationResult,
  ProposedSlot,
  WorkBlock,
  LaboratoryStaff,
} from '../../domain/entities/work-hours';
import { ContingencyDoctorHours } from '../../domain/ports/work-hours.repository';
import { mondayOf, weekProblem } from '../../domain/policies/work-hours-policy';

const HOUR_MS = 60 * 60 * 1000;

/** Branch time is a whole number of hours from UTC, so the UTC minutes are the branch minutes. */
function isOnTheHour(iso: string): boolean {
  return new Date(iso).getUTCMinutes() === 0;
}
import {
  GenerateWeek,
  GetDoctorWorkHours,
  ListConsultorios,
  ListContingencySchedules,
  ListDoctors,
  ProposeWeek,
  GenerateLaboratoryWeek,
  ListLaboratorists,
  ProposeLaboratoryWeek,
} from '../../domain/usecases/work-hours-usecases';

const CONTINGENCY_NOTICE = 'datos de respaldo, pueden no estar al día';

const WINDOW_NAMES: Record<ProposedSlot['window'], string> = {
  MANANA: 'Toma de muestras (mañana)',
  TARDE: 'Consultas (tarde)',
};

/** Container: the administrator plans one week of one-hour slots from each doctor's hours. */
@Component({
  selector: 'app-weekly-planning-page',
  imports: [FormsModule, BannerComponent, PageHeaderComponent, PaginatorComponent, OptionCombobox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .slot-check {
      accent-color: var(--primary, #ea580c);
      cursor: pointer;
      height: 16px;
      margin: 0;
      width: 16px;
    }
    .grid-form {
      display: grid;
      gap: 14px;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    }
    /* Fields start at the same top edge even when their helper texts differ in height. */
    .grid-2 {
      align-items: start;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    }
    .grid-2 label {
      display: grid;
      gap: 6px;
      font-size: 13px;
      font-weight: 700;
    }
    .day {
      border: 1px solid var(--line, #e5e7eb);
      border-radius: 14px;
      display: grid;
      gap: 10px;
      padding: 12px 14px;
    }
    .day legend {
      font-weight: 700;
      padding: 0 6px;
    }
    .block {
      align-items: center;
      flex-wrap: wrap;
    }
    .plain {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .hours {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    }
    /* One line per weekday: the day on the left, its time ranges on the right. */
    .day-row {
      display: grid;
      grid-template-columns: 6.5rem 1fr;
      gap: 8px;
      padding: 6px 0;
      border-bottom: 1px solid var(--border, #e2e8f0);
    }
    .day-row:last-child {
      border-bottom: none;
    }
    .visually-hidden {
      border: 0;
      clip: rect(0 0 0 0);
      height: 1px;
      overflow: hidden;
      position: absolute;
      white-space: nowrap;
      width: 1px;
    }
  `,
  template: `
    <div class="stack">
      <app-page-header area="Administración" title="Planificación semanal" [crumbs]="crumbs">
        <p lede class="muted">
          Crea las citas de una semana a partir del horario que declaró cada médico. Antes de generar,
          revisa la propuesta.
        </p>
      </app-page-header>

      @if (!contingency.active()) {
      <section class="card stack">
        <h2>1. Elige médico y semana</h2>
        @if (listError(); as message) {
          <app-banner tone="danger">{{ message }}</app-banner>
        }
        <div class="grid-2">
          <div class="row" role="group" aria-label="Qué planificas" style="grid-column: 1 / -1; gap: 8px">
            <button
              type="button"
              class="btn btn--small"
              [class.btn--primary]="mode() === 'medico'"
              [attr.aria-pressed]="mode() === 'medico'"
              (click)="chooseMode('medico')"
            >
              Consultas de un médico
            </button>
            <button
              type="button"
              class="btn btn--small"
              [class.btn--primary]="mode() === 'laboratorista'"
              [attr.aria-pressed]="mode() === 'laboratorista'"
              (click)="chooseMode('laboratorista')"
            >
              Toma de muestras (laboratorio)
            </button>
          </div>
          @if (mode() === 'medico') {
            <label>
              Médico
              <app-option-combobox
                id="planning-doctor"
                placeholder="Escribe el nombre del médico"
                [options]="doctorOptions()"
                [value]="doctorId()"
                (valueChange)="chooseDoctor($event)"
              />
            </label>
          } @else {
            <label>
              Responsable de la toma de muestras de la semana
              <app-option-combobox
                id="planning-laboratorist"
                placeholder="Escribe el nombre del laboratorista"
                [options]="laboratoristOptions()"
                [value]="laboratoristId()"
                (valueChange)="chooseLaboratorist($event)"
              />
            </label>
          }
          <label>
            Semana (lunes)
            <input class="input" type="date" [ngModel]="week()" (ngModelChange)="chooseWeek($event)" />
          </label>
          <label>
            Consultorio
            <app-option-combobox
              id="planning-office"
              placeholder="Escribe el consultorio o la sucursal"
              [options]="officeOptions()"
              [value]="consultorioId()"
              (valueChange)="consultorioId.set($event)"
            />
          </label>
        </div>
        @if (weekIssue(); as text) {
          <app-banner tone="warning">{{ text }}</app-banner>
        }
      </section>

      @if (mode() === 'medico' && hours(); as declared) {
        <section class="card stack">
          <h2>Horario declarado por el médico</h2>
          <p class="muted small">Desde el {{ dateLabel(declared.effectiveFrom) }} aplica el horario que sigue.</p>
          <div class="hours">
            <div>
              <h3>Esta semana</h3>
              @for (row of dayRows(declared.current); track row.day) {
                <div class="day-row">
                  <strong>{{ row.day }}</strong>
                  <span>{{ row.ranges }}</span>
                </div>
              } @empty {
                <p class="muted">Sin horas de atención.</p>
              }
            </div>
            <div>
              <h3>Próxima semana en adelante</h3>
              @for (row of dayRows(declared.next); track row.day) {
                <div class="day-row">
                  <strong>{{ row.day }}</strong>
                  <span>{{ row.ranges }}</span>
                </div>
              } @empty {
                <p class="muted">Sin horas de atención.</p>
              }
            </div>
          </div>
        </section>
      }

      <section class="card stack">
        <h2>2. Revisa la propuesta</h2>
        @if (!proposal()) {
          <div class="row">
            <button type="button" class="btn btn--primary" (click)="preview()" [disabled]="!canPreview() || previewing()">
              {{ previewing() ? 'Calculando…' : 'Ver propuesta' }}
            </button>
          </div>
        }
        @if (previewError(); as message) {
          <app-banner tone="danger">{{ message }}</app-banner>
        }
        @if (proposal(); as slots) {
          @if (slots.length === 0) {
            @if (mode() === 'medico') {
              <p class="muted">Esa semana no tiene horas de atención para este médico. No se creará nada.</p>
            } @else {
              <p class="muted">
                No quedan horarios de muestras libres esa semana (lunes a sábado, 08:00 a 12:00): ya
                pasaron o están asignados a otro laboratorista. Elige otra semana.
              </p>
            }
          } @else {
            <p class="muted small">
              @if (mode() === 'medico') {
                {{ visibleSlots().length }} consultas de 1 hora. Seleccionadas: {{ visibleSelectedCount() }}.
              } @else {
                {{ visibleSlots().length }} horarios de 15 minutos de toma de muestras (08:00 a 12:00).
                Seleccionados: {{ visibleSelectedCount() }}.
              }
            </p>
            <div class="row" role="group" aria-label="Filtrar por día" style="flex-wrap: wrap; gap: 8px">
              @for (day of ['', ...proposalDays()]; track day) {
                <button
                  type="button"
                  class="btn btn--small"
                  [class.btn--primary]="dayFilter() === day"
                  [attr.aria-pressed]="dayFilter() === day"
                  (click)="chooseDay(day)"
                >
                  {{ day || 'Todos los días' }}
                </button>
              }
            </div>
            @if (!weekConfirmed()) {
              <div class="row">
                <button type="button" class="btn btn--small btn--ghost" (click)="selectAll(true)">
                  {{ dayFilter() ? 'Seleccionar este día' : 'Seleccionar todos' }}
                </button>
                <button type="button" class="btn btn--small btn--ghost" (click)="selectAll(false)">
                  {{ dayFilter() ? 'Quitar este día' : 'Quitar todos' }}
                </button>
              </div>
            }
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th scope="col" aria-label="Crear"></th>
                    <th scope="col">Día</th>
                    <th scope="col">Hora</th>
                    <th scope="col">Atiende</th>
                  </tr>
                </thead>
                <tbody>
                  @for (slot of pagedSlots(); track slot.startUtc) {
                    <tr>
                      <td>
                        <input
                          type="checkbox"
                          class="slot-check"
                          [attr.aria-label]="'Crear ' + dayOf(slot.startUtc) + ' ' + timeOf(slot)"
                          [checked]="isSelected(slot)"
                          (change)="toggle(slot)"
                        />
                      </td>
                      <td>{{ dayOf(slot.startUtc) }}</td>
                      <td>{{ timeOf(slot) }}</td>
                      <td>{{ windowName(slot.window) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-paginator [total]="filteredSlots().length" [state]="pager" />
          }
        }
      </section>

      @if (proposal()?.length) {
        <section class="card stack">
          <h2>3. Generar la semana</h2>
          @if (!consultorioId()) {
            <p class="muted small">Elige el consultorio para poder generar.</p>
          }
          @if (generating()) {
            <p class="muted"><span class="spinner" aria-hidden="true"></span> Creando horarios…</p>
          }
          @if (generateError(); as message) {
            <app-banner tone="danger">{{ message }}</app-banner>
          }
          @if (result(); as done) {
            <app-banner tone="success">
              Se crearon {{ done.created }} horarios. {{ done.existing }} ya existían y no se repitieron.
            </app-banner>
          }
          @if (weekConfirmed()) {
            <p class="muted small">Esta semana ya está generada. No hay horarios nuevos que crear.</p>
          } @else if (!confirming()) {
            <div class="row">
              <button type="button" class="btn btn--primary" (click)="confirming.set(true)" [disabled]="!consultorioId() || generating() || selectedCount() === 0">
                Generar semana
              </button>
            </div>
          } @else {
            <app-banner tone="warning">
              Se crearán {{ visibleSelectedCount() }} {{ mode() === 'medico' ? 'consultas' : 'horarios de muestras' }} en {{ consultorioLabel() }}. Los horarios que ya existen no se duplican.
            </app-banner>
            <div class="row">
              <button type="button" class="btn btn--primary" (click)="generate()" [disabled]="generating()">
                Sí, generar
              </button>
              <button type="button" class="btn btn--ghost" (click)="confirming.set(false)">Cancelar</button>
            </div>
          }
        </section>
      }
      }

      @if (contingency.active()) {
        <section class="card stack" aria-labelledby="contingency-hours-title">
          <h2 id="contingency-hours-title">Horarios de los médicos hoy</h2>
          <app-banner tone="warning">{{ contingencyNotice }}</app-banner>
          @if (listError(); as message) {
            <app-banner tone="danger">{{ message }}</app-banner>
          }
          @for (doctor of contingencyDoctors(); track doctor.doctorId) {
            <div class="stack">
              <h3>{{ doctor.name }}</h3>
              <p class="muted small">Desde el {{ dateLabel(doctor.effectiveFrom) }} aplica el horario que sigue.</p>
              @for (row of dayRows(doctor.blocks); track row.day) {
                <div class="day-row">
                  <strong>{{ row.day }}</strong>
                  <span>{{ row.ranges }}</span>
                </div>
              } @empty {
                <p class="muted">Sin horas de atención.</p>
              }
            </div>
          } @empty {
            <p class="muted">No hay médicos con horario vigente hoy.</p>
          }
        </section>
      }
    </div>
  `,
})
export class WeeklyPlanningPage {
  protected readonly crumbs: readonly Crumb[] = [
    { label: 'Inicio', link: '/inicio' },
    { label: 'Planificación semanal' },
  ];
  protected readonly pager = new PageState();

  private readonly listDoctors = inject(ListDoctors);
  private readonly listConsultorios = inject(ListConsultorios);
  private readonly getDoctorHours = inject(GetDoctorWorkHours);
  private readonly proposeWeek = inject(ProposeWeek);
  private readonly generateWeek = inject(GenerateWeek);
  private readonly listLaboratorists = inject(ListLaboratorists);
  private readonly proposeLaboratoryWeek = inject(ProposeLaboratoryWeek);
  private readonly generateLaboratoryWeek = inject(GenerateLaboratoryWeek);
  private readonly listContingency = inject(ListContingencySchedules);
  protected readonly contingency = inject(ContingencyModeService);
  protected readonly contingencyNotice = CONTINGENCY_NOTICE;
  protected readonly contingencyDoctors = signal<ContingencyDoctorHours[]>([]);

  protected readonly doctors = signal<DoctorOption[]>([]);
  protected readonly doctorOptions = computed(() => this.doctors().map((doctor) => ({ value: doctor.id, label: doctor.name })));
  protected readonly laboratoristOptions = computed(() =>
    this.laboratorists().map((person) => ({ value: person.id, label: person.name })),
  );
  protected readonly officeOptions = computed(() =>
    this.offices().map((office) => ({ value: office.id, label: `${office.office} · ${office.name}` })),
  );
  protected readonly offices = signal<Consultorio[]>([]);
  protected readonly listError = signal<string | null>(null);

  protected readonly doctorId = signal('');
  protected readonly week = signal(mondayOf(new Date()));
  protected readonly consultorioId = signal('');
  /** What the administrator plans: the doctor's consultations, or the week's sample collections. */
  protected readonly mode = signal<'medico' | 'laboratorista'>('medico');
  protected readonly laboratorists = signal<LaboratoryStaff[]>([]);
  protected readonly laboratoristId = signal('');
  protected readonly hours = signal<DoctorHours | null>(null);

  protected readonly previewing = signal(false);
  protected readonly previewError = signal<string | null>(null);
  protected readonly proposal = signal<ProposedSlot[] | null>(null);
  /** UTC starts of the proposed slots the administrator keeps; all of them by default. */
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedCount = computed(() => this.selected().size);
  /** The administrator already generated this week: nothing more to create. */
  protected readonly weekConfirmed = signal(false);

  protected readonly confirming = signal(false);
  protected readonly generating = signal(false);
  protected readonly generateError = signal<string | null>(null);
  protected readonly result = signal<GenerationResult | null>(null);

  protected readonly weekIssue = computed(() => weekProblem(this.week()));
  protected readonly canPreview = computed(
    () => !this.weekIssue() && !!(this.mode() === 'medico' ? this.doctorId() : this.laboratoristId()),
  );
  protected readonly consultorioLabel = computed(() => {
    const office = this.offices().find((item) => item.id === this.consultorioId());
    return office ? `${office.office} · ${office.name}` : 'el consultorio elegido';
  });
  /** Consultations are shown in one-hour blocks; samples keep their 15-minute steps. */
  protected readonly visibleSlots = computed(() => {
    const all = this.proposal() ?? [];
    return this.mode() === 'medico' ? all.filter((slot) => isOnTheHour(slot.startUtc)) : all;
  });
  protected readonly visibleSelectedCount = computed(
    () => this.visibleSlots().filter((slot) => this.selected().has(slot.startUtc)).length,
  );
  /** The day shown in the table; '' shows the whole week. */
  protected readonly dayFilter = signal('');
  protected readonly proposalDays = computed(() => [
    ...new Set(this.visibleSlots().map((slot) => this.dayOf(slot.startUtc))),
  ]);
  protected readonly filteredSlots = computed(() => {
    const day = this.dayFilter();
    return this.visibleSlots().filter((slot) => !day || this.dayOf(slot.startUtc) === day);
  });
  protected readonly pagedSlots = computed(() => this.pager.slice(this.filteredSlots()));

  constructor() {
    void this.loadLists();
    // Reloads when Azure SQL goes down or comes back, so the page switches mode on its own.
    let started = false;
    effect(() => {
      this.contingency.sqlDown();
      untracked(() => {
        if (started) void this.loadLists();
        started = true;
      });
    });
  }

  /** Primary lists first; a read-only or SQL-down answer switches to the read-only view instead. */
  protected async loadLists(): Promise<void> {
    this.listError.set(null);
    if (this.contingency.sqlDown()) return this.loadContingency();
    try {
      const [doctors, offices, laboratorists] = await Promise.all([
        this.listDoctors.execute(),
        this.listConsultorios.execute(),
        this.listLaboratorists.execute(),
      ]);
      this.contingency.primaryReadSucceeded();
      this.doctors.set(doctors);
      this.offices.set(offices);
      this.laboratorists.set(laboratorists);
    } catch (error) {
      if (this.contingency.primaryReadFailed(error)) return this.loadContingency();
      this.listError.set(describeError(error).message);
    }
  }

  private async loadContingency(): Promise<void> {
    this.listError.set(null);
    try {
      this.contingencyDoctors.set(await this.listContingency.execute());
    } catch (error) {
      this.listError.set(describeError(error).message);
    }
  }

  protected async chooseDoctor(id: string): Promise<void> {
    this.doctorId.set(id);
    this.resetProposal();
    this.hours.set(null);
    if (!id) return;
    try {
      this.hours.set(await this.getDoctorHours.execute(id));
    } catch (error) {
      this.previewError.set(describeError(error).message);
    }
  }

  protected chooseMode(mode: 'medico' | 'laboratorista'): void {
    this.mode.set(mode);
    this.resetProposal();
  }

  protected chooseLaboratorist(id: string): void {
    this.laboratoristId.set(id);
    this.resetProposal();
  }

  protected chooseWeek(value: string): void {
    this.week.set(value);
    this.resetProposal();
  }

  protected async preview(): Promise<void> {
    if (this.contingency.active()) return;
    this.previewing.set(true);
    this.previewError.set(null);
    this.result.set(null);
    this.confirming.set(false);
    try {
      const proposal =
        this.mode() === 'medico'
          ? await this.proposeWeek.execute(this.doctorId(), this.week())
          : await this.proposeLaboratoryWeek.execute(this.laboratoristId(), this.week());
      this.dayFilter.set('');
      this.proposal.set(proposal.slots);
      this.weekConfirmed.set(proposal.confirmed);
      this.selected.set(new Set(proposal.slots.map((slot) => slot.startUtc)));
      this.pager.page.set(0);
    } catch (error) {
      this.proposal.set(null);
      this.previewError.set(describeError(error).message);
    } finally {
      this.previewing.set(false);
    }
  }

  protected async generate(): Promise<void> {
    if (this.contingency.active()) return;
    this.generating.set(true);
    this.generateError.set(null);
    try {
      this.result.set(
        this.mode() === 'medico'
          ? await this.generateWeek.execute(
              this.doctorId(),
              this.consultorioId(),
              this.week(),
              this.selectedStarts(),
            )
          : await this.generateLaboratoryWeek.execute(
              this.laboratoristId(),
              this.consultorioId(),
              this.week(),
              this.selectedStarts(),
            ),
      );
      this.confirming.set(false);
      this.weekConfirmed.set(true);
    } catch (error) {
      this.generateError.set(describeError(error).message);
    } finally {
      this.generating.set(false);
    }
  }

  protected isSelected(slot: ProposedSlot): boolean {
    return this.selected().has(slot.startUtc);
  }

  /** A consultation hour is kept as its four 15-minute steps; a sample step is kept on its own. */
  protected toggle(slot: ProposedSlot): void {
    const steps = this.mode() === 'medico' ? this.stepsOfHour(slot) : [slot.startUtc];
    this.selected.update((set) => {
      const next = new Set(set);
      const keep = !next.has(slot.startUtc);
      for (const step of steps) {
        if (keep) next.add(step);
        else next.delete(step);
      }
      return next;
    });
  }

  private stepsOfHour(slot: ProposedSlot): string[] {
    const from = Date.parse(slot.startUtc);
    return (this.proposal() ?? [])
      .map((item) => item.startUtc)
      .filter((start) => Date.parse(start) >= from && Date.parse(start) < from + HOUR_MS);
  }

  protected chooseDay(day: string): void {
    this.dayFilter.set(day);
    this.pager.page.set(0);
  }

  /** Selects or clears the day on screen; the whole week when no day is filtered. */
  protected selectAll(on: boolean): void {
    const day = this.dayFilter();
    this.selected.update((set) => {
      const next = new Set(set);
      for (const { startUtc } of this.proposal() ?? []) {
        if (day && this.dayOf(startUtc) !== day) continue;
        if (on) next.add(startUtc);
        else next.delete(startUtc);
      }
      return next;
    });
  }

  /** The proposed starts the administrator kept, in proposal order. */
  private selectedStarts(): string[] {
    return (this.proposal() ?? [])
      .map((slot) => slot.startUtc)
      .filter((start) => this.selected().has(start));
  }

  protected countOf(window: ProposedSlot['window']): number {
    return (this.proposal() ?? []).filter((slot) => slot.window === window).length;
  }

  protected windowName(window: ProposedSlot['window']): string {
    // A doctor's morning slots are consultations; only the laboratory plans sample collection.
    if (window === 'MANANA' && this.mode() === 'medico') return 'Consultas (mañana)';
    return WINDOW_NAMES[window];
  }

  protected dayOf(startUtc: string): string {
    return formatBranchDate(startUtc);
  }

  protected timeOf(slot: ProposedSlot): string {
    const end = this.mode() === 'medico' ? Date.parse(slot.startUtc) + HOUR_MS : Date.parse(slot.endUtc);
    return formatBranchTimeRange(slot.startUtc, new Date(end).toISOString());
  }

  protected dateLabel(isoDate: string): string {
    return new Date(`${isoDate}T12:00:00`).toLocaleDateString('es-EC', { day: 'numeric', month: 'long' });
  }

  /** One row per weekday that has hours, in week order; a day's several ranges share its row. */
  protected dayRows(blocks: readonly WorkBlock[]): readonly { day: string; ranges: string }[] {
    const byDay = new Map<number, string[]>();
    for (const block of blocks) {
      const ranges = byDay.get(block.dayOfWeek) ?? [];
      ranges.push(`${block.start} a ${block.end}`);
      byDay.set(block.dayOfWeek, ranges);
    }
    return [...byDay.keys()]
      .sort((a, b) => a - b)
      .map((dayOfWeek) => ({
        day: DAY_NAMES[dayOfWeek],
        ranges: (byDay.get(dayOfWeek) ?? []).join(' · '),
      }));
  }

  private resetProposal(): void {
    this.proposal.set(null);
    this.weekConfirmed.set(false);
    this.previewError.set(null);
    this.result.set(null);
    this.confirming.set(false);
  }
}
