import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { ChipComponent } from '../../../../shared/presentation/atoms/chip';
import { Proposal } from '../../domain/entities/orders';
import { ShadowFinding, ShadowReport } from '../../domain/entities/shadow';
import { FINDING_TYPE_LABELS, PROPOSAL_STATUS_LABELS, label } from '../labels';
import { categoryLabel, findingLabel } from '../shadow-labels';

/** Presentational: the preliminary proposal of the engine, its findings and the evidence behind them. */
@Component({
  selector: 'app-proposal-view',
  imports: [BannerComponent, ChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = proposal();
    <div class="stack">
      <div class="row">
        <app-chip [tone]="p.status === 'PENDIENTE' ? 'warning' : 'info'">
          {{ statusLabel(p.status) }}
        </app-chip>
        <span class="muted small">Motor {{ p.engineVersion }}</span>
      </div>
      <app-banner tone="warning">
        Propuesta preliminar generada por reglas validadas. No es un diagnóstico: la decisión es del
        médico.
      </app-banner>
      <p>{{ p.summary }}</p>

      @if (p.medicalConclusion) {
        <div class="conclusion">
          <strong>Conclusión médica</strong>
          <p>{{ p.medicalConclusion }}</p>
        </div>
      }

      @if (p.findings.length === 0) {
        <p class="empty">Ninguna regla se activó con estos resultados.</p>
      } @else {
        <ul class="findings">
          @for (finding of p.findings; track finding.id) {
            <li class="finding">
              <div class="row">
                <app-chip>{{ typeLabel(finding.type) }}</app-chip>
                <span class="mono small">{{ finding.ruleCode }} · v{{ finding.ruleVersion }}</span>
              </div>
              <p>{{ finding.explanation }}</p>
              @if (finding.evidence.length > 0) {
                <p class="muted small">
                  Evidencia:
                  @for (item of finding.evidence; track item.resultId; let last = $last) {
                    {{ item.observedValue ?? '—' }} {{ item.unit ?? '' }}{{ last ? '' : ' · ' }}
                  }
                </p>
              }
            </li>
          }
        </ul>
      }

      <h3>Diagnósticos orientativos</h3>
      @if (diagnosticsNotice(); as notice) {
        <p class="muted small">{{ notice }}</p>
      }
      @if (diagnostics(); as d) {
        @if (positives(d).length > 0) {
          <ul class="findings">
            @for (finding of positives(d); track finding.key) {
              <li class="finding">
                <div class="row">
                  <app-chip>{{ findingName(finding.key) }}: {{ categoryName(finding.category) }}</app-chip>
                </div>
                @if (finding.cutoff; as cut) {
                  <p class="muted small">Punto de corte: {{ cut.value }} {{ cut.unit }}</p>
                }
                @if (finding.reason) {
                  <p class="small">{{ finding.reason }}</p>
                }
                @if (finding.notice) {
                  <p class="small">{{ finding.notice }}</p>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="empty">Sin hallazgos con los resultados disponibles.</p>
        }
        @for (finding of notEvaluable(d); track finding.key) {
          <p class="muted small">
            <strong>{{ findingName(finding.key) }}: no evaluable.</strong>
            {{ finding.reason ?? 'Faltan datos para evaluarlo.' }}
          </p>
        }
        <p class="muted small">Sugerencias para revisión médica. No son un diagnóstico.</p>
      }
    </div>
  `,
  styles: `
    .findings {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .finding {
      border: 1px solid var(--line);
      border-radius: var(--radius-md);
      padding: 14px 16px;
    }
    .finding p {
      margin: 8px 0 0;
    }
    .conclusion {
      background: var(--orange-tint);
      border-radius: var(--radius-md);
      padding: 12px 16px;
    }
    .conclusion p {
      margin: 6px 0 0;
    }
  `,
})
export class ProposalViewComponent {
  readonly proposal = input.required<Proposal>();
  /** The condition readings of the order, read live from the shadow engine; null when not readable. */
  readonly diagnostics = input<ShadowReport | null>(null);
  /** Why the diagnoses could not be shown, in the person's words. */
  readonly diagnosticsNotice = input<string | null>(null);

  protected readonly statusLabel = (code: string) => label(PROPOSAL_STATUS_LABELS, code);
  protected readonly typeLabel = (code: string) => label(FINDING_TYPE_LABELS, code);
  protected readonly findingName = (code: string) => findingLabel(code);
  protected readonly categoryName = (code: string) => categoryLabel(code);

  /** Readings that say nothing is wrong, or that could not be evaluated, are not diagnoses. */
  protected positives(report: ShadowReport): ShadowFinding[] {
    return report.findings.filter((finding) => !NOT_A_DIAGNOSIS.has(finding.category));
  }

  protected notEvaluable(report: ShadowReport): ShadowFinding[] {
    return report.findings.filter((finding) => finding.category === 'NO_EVALUABLE');
  }
}

/** Categories that are not a condition: a normal reading, a discard, or a value that was not evaluable. */
const NOT_A_DIAGNOSIS = new Set([
  'NO_EVALUABLE',
  'DESCARTADO',
  'SIN_ANEMIA',
  'SIN_DEFICIENCIA',
  'SIN_DEFICIENCIA_CON_INFLAMACION',
  'SIN_EVIDENCIA_DIABETES',
  'SIN_SENAL',
]);
