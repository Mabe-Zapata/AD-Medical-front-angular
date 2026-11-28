import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { normalizeSearch, sanitizeSearch } from '../../../../core/domain/text';
import { sanitizeInputEvent } from '../../../../shared/presentation/forms/sanitize-on-type';
import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { ChipComponent } from '../../../../shared/presentation/atoms/chip';
import { ErrorView, describeError } from '../../../../shared/presentation/error-message';
import { PERMISSIONS } from '../../../auth/domain/policies/staff-access';
import { SessionState } from '../../../auth/presentation/session.state';
import { Draft, ReferenceDetail } from '../../domain/entities/knowledge';
import {
  GetReference,
  ListDrafts,
  ValidateReference,
  ValidateRule,
} from '../../domain/usecases/knowledge-usecases';
import { DraftsState } from '../drafts.state';
import { ReferenceReviewComponent } from '../widgets/reference-review';
import { PaginatorComponent } from '../../../../shared/presentation/molecules/paginator';
import { PageState } from '../../../../shared/presentation/pagination';
import { ModalComponent } from '../../../../shared/presentation/organisms/modal';

type Kind = Draft['kind'];

const KIND_LABELS: Readonly<Record<Kind, string>> = { reference: 'Referencia', rule: 'Regla' };

const CONFLICT_MESSAGES: Readonly<Record<Kind, string>> = {
  reference: 'No es un borrador, o se solapa con una referencia ya validada.',
  rule: 'La regla no es un borrador (quizá ya fue validada).',
};

/** Container: lists the drafts for whoever validates or administers, and validates them. */
@Component({
  selector: 'app-drafts-page',
  imports: [
    FormsModule,
    BannerComponent,
    ChipComponent,
    PaginatorComponent,
    ModalComponent,
    ReferenceReviewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack">
      @if (!canValidate) {
        <app-banner tone="warning">
          Solo los médicos pueden validar borradores. Aquí ves los que creaste en esta sesión
          @if (canList) {
            y los demás borradores
          }
          .
        </app-banner>
      }
      @if (notice(); as text) {
        <app-banner tone="success">{{ text }}</app-banner>
      }
      @if (error(); as e) {
        <app-banner tone="danger">
          {{ e.message }}
        </app-banner>
      }

      <section class="card stack">
        <div class="row spread">
          <div>
            <h2>Borradores clínicos</h2>
            <p class="muted small">
              @if (canList) {
                Las referencias y reglas que esperan validación médica.
              } @else {
                Tu rol no ve el listado completo: solo los borradores que creaste en esta sesión.
              }
            </p>
          </div>
          <div class="row filter-bar" style="gap: 12px; align-items: center;">
            <div class="filter-field">
              <label for="drafts-type-filter" class="muted small">Tipo:</label>
              <select
                id="drafts-type-filter"
                class="input input--small"
                [ngModel]="typeFilter()"
                (ngModelChange)="onTypeFilterChange($event)"
              >
                <option value="ALL">Todos los tipos</option>
                <option value="reference">Solo referencias</option>
                <option value="rule">Solo reglas</option>
              </select>
            </div>
            <div class="filter-field">
              <label for="drafts-search-input" class="muted small">Buscar:</label>
              <input
                id="drafts-search-input"
                class="input input--small"
                placeholder="Filtrar por analito o regla..."
                [ngModel]="searchQuery()"
                (ngModelChange)="onSearchQueryChange($event)"
                (input)="cleanSearchInput($event)"
              />
            </div>
          </div>
        </div>

        @if (loading()) {
          <p class="muted"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
        } @else if (loadFailed()) {
          <app-banner tone="danger">No pudimos cargar los borradores.</app-banner>
          <div><button class="btn btn--small" type="button" (click)="load()">Reintentar</button></div>
        }
        @if (!loading() && filteredItems().length === 0) {
          <p class="empty">
            @if (searchQuery() || typeFilter() !== 'ALL') {
              No se encontraron borradores con los filtros aplicados.
            } @else {
              No hay borradores.
            }
          </p>
        } @else if (filteredItems().length > 0) {
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Descripción</th>
                  <th>ID</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                @for (draft of pager.slice(filteredItems()); track draft.id) {
                  <tr>
                    <td>{{ kindLabel(draft.kind) }}</td>
                    <td>{{ draft.label }}</td>
                    <td class="mono small muted">{{ draft.id }}</td>
                    <td>
                      <app-chip [tone]="draft.state === 'VALIDADA' ? 'success' : 'warning'">
                        {{ draft.state === 'VALIDADA' ? 'Validada' : 'Borrador' }}
                      </app-chip>
                    </td>
                    <td>
                      @if (canValidate && draft.state === 'BORRADOR') {
                        @if (draft.kind === 'reference') {
                          <button
                            class="btn btn--small btn--primary"
                            type="button"
                            [disabled]="opening() === draft.id"
                            (click)="openReview(draft.id)"
                          >
                            {{ opening() === draft.id ? 'Abriendo…' : 'Revisar' }}
                          </button>
                        } @else {
                          <button
                            class="btn btn--small btn--primary"
                            type="button"
                            [disabled]="busyId() === draft.id"
                            (click)="validate(draft.kind, draft.id)"
                          >
                            {{ busyId() === draft.id ? 'Validando…' : 'Validar' }}
                          </button>
                        }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginator [total]="filteredItems().length" [state]="pager" />
        }
      </section>

      @if (canValidate) {
        <section class="card stack">
          <div>
            <h2>Validación rápida por selección</h2>
            <p class="muted small">Selecciona directamente cualquier borrador pendiente de la lista sin memorizar identificadores técnicos.</p>
          </div>
          <div class="row" style="gap: 12px; align-items: flex-end;">
            <div class="field" style="flex: 3; min-width: 240px;">
              <label for="draft-select-picker">Elegir borrador para validar</label>
              <select
                id="draft-select-picker"
                class="input"
                [ngModel]="selectedDraftId()"
                (ngModelChange)="selectedDraftId.set($event)"
              >
                <option value="">-- Selecciona un borrador pendiente ({{ pendingDrafts().length }}) --</option>
                @for (d of pendingDrafts(); track d.id) {
                  <option [value]="d.id">
                    [{{ kindLabel(d.kind) }}] {{ d.label }}
                  </option>
                }
              </select>
            </div>
            @if (selectedDraft(); as selected) {
              @if (selected.kind === 'reference') {
                <button
                  class="btn btn--primary"
                  type="button"
                  [disabled]="opening() === selected.id"
                  (click)="openReview(selected.id)"
                >
                  {{ opening() === selected.id ? 'Abriendo…' : 'Revisar seleccionado' }}
                </button>
              } @else {
                <button
                  class="btn btn--primary"
                  type="button"
                  [disabled]="busyId() === selected.id"
                  (click)="validate(selected.kind, selected.id)"
                >
                  {{ busyId() === selected.id ? 'Validando…' : 'Validar seleccionado' }}
                </button>
              }
            }
          </div>
        </section>
      }

      @if (reviewing(); as detail) {
        <app-modal
          tag="Revisión clínica"
          headline="Revisar rango de referencia"
          [bullets]="reviewBullets"
          (closed)="closeReview()"
        >
          @if (reviewError(); as e) {
            <app-banner tone="danger">{{ e.message }}</app-banner>
          }
          <app-reference-review
            [detail]="detail"
            [busy]="reviewBusy()"
            (confirmed)="confirmReview()"
            (cancelled)="closeReview()"
          />
        </app-modal>
      }
    </div>
  `,
  styles: `
    .filter-bar {
      display: flex;
      flex-wrap: wrap;
    }
    .filter-field {
      display: flex;
      align-items: center;
      gap: 6px;
    }
  `,
})
export class DraftsPage {
  protected readonly pager = new PageState();
  private readonly validateReference = inject(ValidateReference);
  private readonly validateRule = inject(ValidateRule);
  private readonly getReference = inject(GetReference);
  private readonly listDrafts = inject(ListDrafts);

  protected readonly drafts = inject(DraftsState);
  private readonly session = inject(SessionState);
  protected readonly canValidate = this.session.can(PERMISSIONS.knowledgeValidate);
  /** Only who validates or administers may list drafts; the rest see what they created this session. */
  protected readonly canList =
    this.canValidate || this.session.can(PERMISSIONS.knowledgeAdmin);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  private readonly listed = signal<readonly Draft[]>([]);
  /** The listing wins; drafts created in this session fill in until it knows them. */
  protected readonly items = computed(() => {
    const ids = new Set(this.listed().map((d) => d.id));
    return [...this.listed(), ...this.drafts.drafts().filter((d) => !ids.has(d.id))];
  });

  protected readonly typeFilter = signal<'ALL' | Kind>('ALL');
  protected readonly searchQuery = signal('');
  protected readonly selectedDraftId = signal('');

  protected readonly filteredItems = computed(() => {
    const type = this.typeFilter();
    const query = normalizeSearch(this.searchQuery());
    return this.items().filter((d) => {
      if (type !== 'ALL' && d.kind !== type) return false;
      if (!query) return true;
      const haystack = normalizeSearch(`${d.label} ${d.id} ${KIND_LABELS[d.kind]}`);
      return haystack.includes(query);
    });
  });

  protected readonly pendingDrafts = computed(() => {
    return this.items().filter((d) => d.state === 'BORRADOR');
  });

  protected readonly selectedDraft = computed(() => {
    const id = this.selectedDraftId();
    if (!id) return null;
    return this.items().find((d) => d.id === id) ?? null;
  });

  protected readonly busyId = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly error = signal<ErrorView | null>(null);

  /** Reference under review in the modal, and the state of the request that opens it. */
  protected readonly reviewing = signal<ReferenceDetail | null>(null);
  protected readonly opening = signal<string | null>(null);
  protected readonly reviewBusy = signal(false);
  protected readonly reviewError = signal<ErrorView | null>(null);
  protected readonly reviewBullets = [
    'Revisa el rango, la fuente y la vigencia antes de confirmar.',
    'Validar es definitivo: un rango validado no se edita.',
  ];

  protected readonly kindLabel = (kind: Kind) => KIND_LABELS[kind];

  constructor() {
    if (this.canList) void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadFailed.set(false);
    try {
      this.listed.set(await this.listDrafts.execute());
    } catch {
      this.loadFailed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected onTypeFilterChange(type: 'ALL' | Kind): void {
    this.typeFilter.set(type);
    this.pager.page.set(0);
  }

  protected cleanSearchInput(event: Event): void {
    sanitizeInputEvent(event, sanitizeSearch);
  }

  protected onSearchQueryChange(query: string): void {
    const cleaned = sanitizeSearch(query);
    this.searchQuery.set(cleaned);
    this.pager.page.set(0);
  }

  /** Opens the review of a reference draft with all its data; nothing is validated yet. */
  protected async openReview(id: string): Promise<void> {
    this.opening.set(id);
    this.notice.set(null);
    this.error.set(null);
    try {
      this.reviewError.set(null);
      this.reviewing.set(await this.getReference.execute(id));
    } catch (error) {
      this.error.set(
        describeError(error, { not_found: 'No se encontró la referencia.' }),
      );
    } finally {
      this.opening.set(null);
    }
  }

  protected closeReview(): void {
    if (this.reviewBusy()) return;
    this.reviewing.set(null);
    this.reviewError.set(null);
  }

  /** Validates the reviewed reference: it enters the knowledge base and its validation is recorded. */
  protected async confirmReview(): Promise<void> {
    const detail = this.reviewing();
    if (!detail) return;
    this.reviewBusy.set(true);
    this.reviewError.set(null);
    try {
      await this.validateReference.execute(detail.id);
      this.drafts.markValidated(detail.id.trim());
      this.listed.update((list) =>
        list.map((d) => (d.id === detail.id ? { ...d, state: 'VALIDADA' as const } : d)),
      );
      this.reviewing.set(null);
      if (this.selectedDraftId() === detail.id) this.selectedDraftId.set('');
      this.notice.set('Referencia validada: ya está en la base de conocimientos y queda registrada.');
    } catch (error) {
      this.reviewError.set(
        describeError(error, {
          conflict: CONFLICT_MESSAGES.reference,
          not_found: 'No se encontró la referencia.',
          validation: 'El ID debe ser un UUID válido.',
        }),
      );
    } finally {
      this.reviewBusy.set(false);
    }
  }

  protected async validate(kind: Kind, id: string): Promise<void> {
    this.busyId.set(id);
    this.notice.set(null);
    this.error.set(null);
    try {
      if (kind === 'reference') await this.validateReference.execute(id);
      else await this.validateRule.execute(id);
      this.drafts.markValidated(id.trim());
      this.listed.update((list) => list.map((d) => (d.id === id.trim() ? { ...d, state: 'VALIDADA' as const } : d)));
      this.notice.set(`${KIND_LABELS[kind]} validada: ya puede usarse.`);
      if (this.selectedDraftId() === id) {
        this.selectedDraftId.set('');
      }
    } catch (error) {
      this.error.set(
        describeError(error, {
          conflict: CONFLICT_MESSAGES[kind],
          not_found: `No se encontró ${kind === 'rule' ? 'la regla' : 'la referencia'}.`,
          validation: 'El ID debe ser un UUID válido.',
        }),
      );
    } finally {
      this.busyId.set(null);
    }
  }
}

