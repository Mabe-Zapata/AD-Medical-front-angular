import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { formatDate, formatRange } from '../../../../shared/presentation/format';
import { ReferenceDetail } from '../../domain/entities/knowledge';

const DAYS_PER_YEAR = 365.25;

/** Human age band from the backend's day counts: "18 años o más", "hasta 2 años", "Todas las edades". */
export function ageBand(minDays: number | null, maxDays: number | null): string {
  if (minDays === null && maxDays === null) return 'Todas las edades';
  const years = (days: number) =>
    days < DAYS_PER_YEAR ? `${days} días` : `${Math.round(days / DAYS_PER_YEAR)} años`;
  if (maxDays === null) return `${years(minDays ?? 0)} o más`;
  if (minDays === null) return `hasta ${years(maxDays)}`;
  return `${years(minDays)} – ${years(maxDays)}`;
}

/**
 * Presentational: shows every field of one draft range so the doctor can check it before validating.
 * The parent owns the request and the modal; this widget only reports the decision.
 */
@Component({
  selector: 'app-reference-review',
  imports: [BannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack">
      <div>
        <h3>{{ detail().analyteName }}</h3>
        <p class="muted small">Versión {{ detail().version }} · Unidad {{ detail().unit }}</p>
      </div>

      <dl class="facts">
        <dt>Rango</dt>
        <dd>{{ range() }}</dd>
        <dt>Sexo</dt>
        <dd>{{ detail().sex ?? 'Ambos' }}</dd>
        <dt>Edad</dt>
        <dd>{{ age() }}</dd>
        <dt>Muestra</dt>
        <dd>{{ detail().sampleType ?? '—' }}</dd>
        <dt>Método</dt>
        <dd>{{ detail().method ?? '—' }}</dd>
        <dt>Contexto</dt>
        <dd>{{ detail().context ?? '—' }}</dd>
        <dt>Rige desde</dt>
        <dd>{{ startText() }}</dd>
        <dt>Hasta</dt>
        <dd>{{ endText() }}</dd>
        <dt>Fuente</dt>
        <dd>
          {{ detail().sourceName }} ({{ detail().sourceCode }})
          @if (detail().sourceOrganization; as org) {
            <span class="muted small">· {{ org }}</span>
          }
          @if (detail().sourceUrl; as url) {
            <span class="muted small">· {{ url }}</span>
          }
        </dd>
      </dl>

      <app-banner tone="warning">
        Al confirmar, este rango entra a la base de conocimientos y queda registrado con tu usuario
        y la fecha y hora de validación. Una vez validado no se edita: para cambiarlo se crea una
        versión nueva.
      </app-banner>

      <div class="row" style="justify-content: flex-end; gap: 12px">
        <button class="btn" type="button" [disabled]="busy()" (click)="cancelled.emit()">
          Cancelar
        </button>
        <button
          class="btn btn--primary"
          type="button"
          [disabled]="busy()"
          (click)="confirmed.emit()"
        >
          {{ busy() ? 'Registrando…' : 'Confirmar y registrar en la base de conocimientos' }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 16px;
      margin: 0;
    }
    dt {
      font-weight: 700;
    }
    dd {
      margin: 0;
    }
  `,
})
export class ReferenceReviewComponent {
  readonly detail = input.required<ReferenceDetail>();
  readonly busy = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected readonly range = computed(() => {
    const d = this.detail();
    return formatRange(d.min, d.max, d.unit);
  });
  protected readonly age = computed(() => {
    const d = this.detail();
    return ageBand(d.minAgeDays, d.maxAgeDays);
  });
  protected readonly startText = computed(() => formatDate(this.detail().startDate));
  protected readonly endText = computed(() => {
    const end = this.detail().endDate;
    return end === null ? 'Sin fecha de fin' : formatDate(end);
  });
}
