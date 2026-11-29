import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';

import { AppError } from '../../../../core/domain/app-error';
import { describeError } from '../../../../shared/presentation/error-message';
import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { Crumb } from '../../../../shared/presentation/molecules/breadcrumbs';
import { PageHeaderComponent } from '../../../../shared/presentation/organisms/page-header';
import { DAY_NAMES, DoctorHours, WorkBlock } from '../../domain/entities/work-hours';
import {
  CLINIC_CLOSES,
  CLINIC_OPENS,
  blockIssues,
  scheduleProblem,
  scheduleRefusalMessage,
  timeOptions,
  toMinutes,
} from '../../domain/policies/work-hours-policy';
import {
  GetMyWorkHours,
  SaveCurrentWeekHours,
  SaveMyWorkHours,
} from '../../domain/usecases/work-hours-usecases';

/** Long date for the first week the change applies to, in Spanish. */
function longDate(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

const BRAND = '#c2410c';
const BLUE = '#1d56a6';
const ALERT_COLORS = { confirmButtonColor: BRAND, cancelButtonColor: BLUE };

/** A stable text of the blocks, so two schedules compare equal when they hold the same hours. */
function blockKey(blocks: readonly WorkBlock[]): string {
  return blocks
    .map((block) => `${block.dayOfWeek}|${block.start}|${block.end}`)
    .sort()
    .join(';');
}

/** Hours of work in a day, as a short label such as "3 h 30 min". */
function durationLabel(blocks: readonly WorkBlock[]): string {
  const minutes = blocks.reduce((total, block) => total + toMinutes(block.end) - toMinutes(block.start), 0);
  if (minutes === 0) return 'Sin atención';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Container: the doctor sets the hours they work each week. A change applies from next week on. */
@Component({
  selector: 'app-my-work-hours-page',
  imports: [FormsModule, BannerComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .hours-layout {
      align-items: start;
      display: grid;
      gap: 24px;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    }
    @media (max-width: 900px) {
      .hours-layout {
        grid-template-columns: 1fr;
      }
      /* On small screens the week in progress comes first, the schedule to confirm below. */
      .hours-layout > aside {
        order: -1;
      }
    }
    .intro {
      margin: 0;
    }
    .day-list {
      display: grid;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .day-row {
      border-top: 1px solid var(--blue-soft);
      display: grid;
      gap: 12px 20px;
      grid-template-columns: 150px minmax(0, 1fr);
      padding: 18px 0;
    }
    .day-row:first-child {
      border-top: 0;
      padding-top: 4px;
    }
    .day-name {
      font-weight: 800;
      padding-top: 2px;
    }
    .day-name small {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
    }
    .day-blocks {
      display: grid;
      gap: 14px;
      justify-items: start;
    }
    .block-row {
      align-items: flex-end;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .block-row .field {
      min-width: 130px;
    }
    .block-row .btn {
      height: 40px;
    }
    .day-actions {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .empty-day {
      color: var(--muted);
      font-size: 14px;
      margin: 0;
    }
    .block-wrap {
      display: grid;
      gap: 4px;
    }
    .block-separator {
      align-self: center;
      color: var(--muted);
    }
    .summary {
      display: grid;
      gap: 14px;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .summary li {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      border-bottom: 1px dashed var(--blue-soft);
      padding-bottom: 10px;
    }
    .summary li:last-child {
      border-bottom: 0;
    }
    .summary-times {
      font-size: 13px;
      color: var(--muted);
      text-align: right;
    }
    @media (max-width: 600px) {
      .day-row {
        grid-template-columns: 1fr;
      }
      .day-name {
        padding-top: 0;
      }
    }
  `,
  template: `
    <div class="stack">
      <app-page-header area="Médico" title="Mi horario de atención" [crumbs]="crumbs">
        <p lede class="muted">
          Marca los días y las horas en que atiendes. El administrador usará este horario para crear tus citas.
        </p>
      </app-page-header>

      @if (loading()) {
        <section class="card">
          <p class="muted"><span class="spinner" aria-hidden="true"></span> Cargando tu horario…</p>
        </section>
      } @else if (loadError(); as message) {
        <section class="card stack">
          <app-banner tone="danger">{{ message }}</app-banner>
          <div class="row"><button type="button" class="btn" (click)="load()">Reintentar</button></div>
        </section>
      } @else {
        <div class="hours-layout">
          <section class="card stack">
            <div class="stack" style="gap: 6px">
              <h2>{{ heading() }}</h2>
              @if (scope() === 'current') {
                <p class="muted small intro">
                  Solo cambian las horas que empiezan después de las <strong>{{ cutoffLabel() }}</strong>. Las anteriores se mantienen.
                </p>
              } @else {
                <p class="muted small intro">
                  Aplica desde el <strong>{{ effectiveLabel() }}</strong>. La semana en curso y las ya planificadas no cambian.
                </p>
              }
              <p class="muted small intro">
                Toma de muestras de 08:00 a 12:00 · consultas de 12:00 a 22:00 · bloques de 15 minutos.
              </p>
            </div>

            <ul class="day-list">
              @for (day of days; track day.index) {
                <li class="day-row">
                  <div class="day-name">
                    {{ day.name }}
                    <small>{{ hoursOf(day.index) }}</small>
                  </div>

                  <div class="day-blocks">
                    @if (editing()) {
                    @for (item of blocksOf(day.index); track item.index) {
                      <div class="block-wrap">
                      <div class="block-row">
                        <div class="field">
                          <label [attr.for]="'start-' + item.index">Desde</label>
                          <select
                            class="input"
                            [attr.id]="'start-' + item.index"
                            [ngModel]="item.block.start"
                            (ngModelChange)="setTime(item.index, 'start', $event)"
                          >
                            @for (time of times; track time) {
                              <option [value]="time">{{ time }}</option>
                            }
                          </select>
                        </div>
                        <span class="block-separator" aria-hidden="true">a</span>
                        <div class="field">
                          <label [attr.for]="'end-' + item.index">Hasta</label>
                          <select
                            class="input"
                            [attr.id]="'end-' + item.index"
                            [ngModel]="item.block.end"
                            (ngModelChange)="setTime(item.index, 'end', $event)"
                          >
                            @for (time of endTimes; track time) {
                              <option [value]="time">{{ time }}</option>
                            }
                          </select>
                        </div>
                        <button type="button" class="btn btn--small btn--ghost" (click)="remove(item.index)">
                          Quitar
                        </button>
                      </div>
                      @if (issues()[item.index]; as text) {
                        <span class="field-error" role="alert">{{ text }}</span>
                      }
                      </div>
                    } @empty {
                      <span class="empty-day">No atiendes este día.</span>
                    }

                    <div class="day-actions">
                      <button type="button" class="btn btn--small" (click)="add(day.index)">
                        + Agregar bloque
                      </button>
                      @if (countOf(day.index) > 0) {
                        <button type="button" class="btn btn--small btn--ghost" (click)="copyTo(day.index, weekdays)">
                          Copiar a lunes a viernes
                        </button>
                        <button type="button" class="btn btn--small btn--ghost" (click)="copyTo(day.index, everyDay)">
                          Copiar a toda la semana
                        </button>
                      }
                    </div>
                    } @else {
                      @for (item of blocksOf(day.index); track item.index) {
                        <span>{{ item.block.start }} a {{ item.block.end }}</span>
                      } @empty {
                        <span class="empty-day">No atiendes este día.</span>
                      }
                      <div class="day-actions">
                        <button type="button" class="btn btn--small" (click)="modify()">Modificar bloque</button>
                      </div>
                    }
                  </div>
                </li>
              }
            </ul>

            @if (problem()) {
              <p class="field-error" role="status">Corrige los bloques marcados para poder guardar.</p>
            }
            @if (editing()) {
            <div class="row">
              <button type="button" class="btn btn--primary" (click)="save()" [disabled]="saving() || !canSave()">
                {{ saving() ? 'Guardando…' : 'Guardar horario' }}
              </button>
              <button type="button" class="btn btn--ghost" (click)="discard()" [disabled]="saving() || !hasChanges()">
                Descartar cambios
              </button>
            </div>
            @if (blocks().length === 0) {
              <p class="muted small">Agrega al menos un bloque para poder guardar.</p>
            } @else if (!hasChanges()) {
              <p class="muted small">No hay cambios que guardar.</p>
            }
            }
          </section>

          <aside class="card stack">
            <h2>Esta semana</h2>
            <p class="muted small">
              Tu horario vigente. Puedes cambiar las horas que empiezan a partir de dos horas desde ahora.
            </p>
            @if (current().length === 0) {
              <p class="muted small">No tienes horario para esta semana.</p>
            } @else {
              <ul class="summary">
                @for (day of days; track day.index) {
                  @if (currentOf(day.index).length > 0) {
                    <li>
                      <strong>{{ day.name }}</strong>
                      <span class="summary-times">
                        @for (block of currentOf(day.index); track $index) {
                          <span>{{ block.start }} a {{ block.end }}</span><br />
                        }
                      </span>
                    </li>
                  }
                }
              </ul>
            }
            @if (scope() !== 'current') {
              <div class="day-actions">
                <button type="button" class="btn btn--small" (click)="modifyCurrent()">Modificar esta semana</button>
              </div>
            }
          </aside>
        </div>
      }
    </div>
  `,
})
export class MyWorkHoursPage {
  protected readonly crumbs: readonly Crumb[] = [
    { label: 'Inicio', link: '/inicio' },
    { label: 'Mi horario de atención' },
  ];
  protected readonly days = DAY_NAMES.map((name, index) => ({ name, index }));
  protected readonly times = timeOptions();
  protected readonly endTimes = this.times.slice(1);

  private readonly getMyHours = inject(GetMyWorkHours);
  private readonly saveMyHours = inject(SaveMyWorkHours);
  private readonly saveCurrentWeek = inject(SaveCurrentWeekHours);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly effectiveFrom = signal('');
  protected readonly current = signal<readonly WorkBlock[]>([]);
  /** The schedule being edited (from next week on). */
  protected readonly blocks = signal<WorkBlock[]>([]);
  /** Next week's hours as the server has them; the form returns to them when the doctor discards. */
  private readonly nextSaved = signal<readonly WorkBlock[]>([]);
  /** Which hours the editor works on: next week's (default) or the week in progress. */
  protected readonly scope = signal<'next' | 'current'>('next');
  private readonly cutoff = signal('');
  protected readonly cutoffLabel = computed(() =>
    this.cutoff()
      ? new Date(this.cutoff()).toLocaleTimeString('es-EC', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'America/Guayaquil',
        })
      : '',
  );
  /** What the editor is compared against: the hours of the scope being edited. */
  protected readonly baseline = computed(() =>
    this.scope() === 'current' ? this.current() : this.nextSaved(),
  );
  /** Next week's hours are confirmed once the administrator generates its slots. */
  protected readonly nextConfirmed = signal(false);
  /** Confirmed hours are read-only until the doctor chooses to modify them. */
  protected readonly modifying = signal(false);
  protected readonly hasSavedNext = computed(() => this.nextSaved().length > 0);
  protected readonly editing = computed(
    () => this.scope() === 'current' || !this.nextConfirmed() || this.modifying(),
  );
  protected readonly heading = computed(() =>
    this.scope() === 'current'
      ? 'Esta semana'
      : !this.hasSavedNext()
      ? 'Horario que vas a tener'
      : this.nextConfirmed()
        ? 'Horario confirmado'
        : 'Horario por confirmar',
  );
  protected readonly problem = computed(() => scheduleProblem(this.blocks()));
  protected readonly hasChanges = computed(
    () => blockKey(this.blocks()) !== blockKey(this.baseline()),
  );
  /** Nothing to save until there is at least one block, something changed, and every block is valid. */
  protected readonly canSave = computed(
    () => this.blocks().length > 0 && this.hasChanges() && !this.problem(),
  );
  protected readonly weekdays = [0, 1, 2, 3, 4];
  protected readonly everyDay = [0, 1, 2, 3, 4, 5, 6];
  /** One message per block, shown next to the block that has it. */
  protected readonly issues = computed(() => blockIssues(this.blocks()));
  protected readonly effectiveLabel = computed(() => longDate(this.effectiveFrom()));

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.applyHours(await this.getMyHours.execute());
    } catch (error) {
      this.loadError.set(describeError(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  protected blocksOf(day: number): { block: WorkBlock; index: number }[] {
    return this.blocks()
      .map((block, index) => ({ block, index }))
      .filter((item) => item.block.dayOfWeek === day)
      .sort((a, b) => a.block.start.localeCompare(b.block.start));
  }

  protected hoursOf(day: number): string {
    return durationLabel(this.blocksOf(day).map((item) => item.block));
  }

  protected currentOf(day: number): WorkBlock[] {
    return this.current().filter((block) => block.dayOfWeek === day);
  }

  protected countOf(day: number): number {
    return this.blocksOf(day).length;
  }

  protected add(day: number): void {
    const existing = this.blocksOf(day).map((item) => item.block);
    // Start the new block after the last one of the day, inside the clinic hours.
    const lastEnd = existing.reduce((latest, block) => Math.max(latest, toMinutes(block.end)), toMinutes(CLINIC_OPENS));
    const start = Math.min(lastEnd, toMinutes(CLINIC_CLOSES) - 60);
    const hh = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    this.blocks.update((list) => [...list, { dayOfWeek: day, start: hh(start), end: hh(start + 60) }]);
  }

  /** Copies one day's blocks onto the given days, replacing what those days had. */
  protected copyTo(day: number, targets: readonly number[]): void {
    const source = this.blocksOf(day).map((item) => item.block);
    const others = targets.filter((target) => target !== day);
    this.blocks.update((list) => [
      ...list.filter((block) => block.dayOfWeek !== day && !others.includes(block.dayOfWeek)),
      ...source,
      ...others.flatMap((target) => source.map((block) => ({ ...block, dayOfWeek: target }))),
    ]);
  }

  protected remove(index: number): void {
    this.blocks.update((list) => list.filter((_, position) => position !== index));
  }

  protected setTime(index: number, field: 'start' | 'end', value: string): void {
    this.blocks.update((list) =>
      list.map((block, position) => (position === index ? { ...block, [field]: value } : block)),
    );
  }

  protected modify(): void {
    this.modifying.set(true);
  }

  /** Opens the editor on the week in progress, starting from the hours it has now. */
  protected modifyCurrent(): void {
    this.scope.set('current');
    this.blocks.set([...this.current()]);
  }

  protected async discard(): Promise<void> {
    const choice = await Swal.fire({
      icon: 'warning',
      title: '¿Descartar los cambios?',
      text: 'Volverás al horario guardado. Lo que editaste se pierde.',
      showCancelButton: true,
      confirmButtonText: 'Sí, descartar',
      cancelButtonText: 'Seguir editando',
      ...ALERT_COLORS,
    });
    if (!choice.isConfirmed) return;
    this.scope.set('next');
    this.blocks.set([...this.nextSaved()]);
    this.modifying.set(false);
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return;
    const current = this.scope() === 'current';
    const choice = await Swal.fire({
      icon: 'question',
      title: current ? '¿Cambiar el horario de esta semana?' : '¿Guardar tu horario?',
      text: current
        ? `Solo cambian las horas que empiezan después de las ${this.cutoffLabel()}.`
        : `Aplica desde el ${this.effectiveLabel()}. La semana en curso y las ya planificadas no cambian.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, guardar',
      cancelButtonText: 'Revisar',
      ...ALERT_COLORS,
    });
    if (!choice.isConfirmed) return;
    this.saving.set(true);
    try {
      const hours = current
        ? await this.saveCurrentWeek.execute(this.blocks())
        : await this.saveMyHours.execute(this.blocks());
      this.applyHours(hours);
      await Swal.fire({
        icon: 'success',
        title: 'Horario guardado',
        text: current ? 'El horario de esta semana quedó actualizado.' : `Aplica desde el ${this.effectiveLabel()}.`,
        confirmButtonText: 'Listo',
        ...ALERT_COLORS,
      });
    } catch (error) {
      const code = error instanceof AppError ? error.code : undefined;
      await Swal.fire({
        icon: 'error',
        title: 'No pudimos guardar tu horario',
        text: scheduleRefusalMessage(code) ?? describeError(error).message,
        confirmButtonText: 'Entendido',
        ...ALERT_COLORS,
      });
    } finally {
      this.saving.set(false);
    }
  }

  private applyHours(hours: DoctorHours): void {
    this.effectiveFrom.set(hours.effectiveFrom);
    this.current.set(hours.current);
    this.cutoff.set(hours.currentWeekCutoff);
    this.nextSaved.set([...hours.next]);
    this.blocks.set([...hours.next]);
    this.scope.set('next');
    this.nextConfirmed.set(hours.nextConfirmed);
    this.modifying.set(false);
  }
}
