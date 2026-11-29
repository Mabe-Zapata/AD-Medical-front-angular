import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ROLE_LABELS } from '../../../auth/domain/policies/staff-access';
import { SessionState } from '../../../auth/presentation/session.state';
import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { ChipComponent } from '../../../../shared/presentation/atoms/chip';
import { Crumb } from '../../../../shared/presentation/molecules/breadcrumbs';
import { PageHeaderComponent } from '../../../../shared/presentation/organisms/page-header';
import { ErrorView, describeError } from '../../../../shared/presentation/error-message';
import { notify } from '../../../../shared/presentation/feedback/notify';
import { OwnProfile } from '../../domain/ports/profile.repository';
import { ChangeOwnPassword, GetOwnProfile, PASSWORD_MIN_LENGTH } from '../../domain/usecases/profile-usecases';

const PASSWORD_ERRORS = {
  forbidden: 'La contraseña actual no es correcta.',
  validation: `La nueva contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres y ser distinta de la actual.`,
  unauthenticated: 'Tu sesión expiró. Inicia sesión de nuevo.',
};

/** Container: the signed-in account's own details, its password change and the session. */
@Component({
  selector: 'app-perfil-page',
  imports: [FormsModule, BannerComponent, ChipComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack">
      <app-page-header area="Mi cuenta" title="Mi perfil" [crumbs]="crumbs">
        <p lede class="muted">Tus datos de acceso y el cambio de contraseña.</p>
      </app-page-header>

      <div class="profile-grid">
        <div class="profile-main">
          <section class="card stack" id="datos">
            <div>
              <h2>Mis datos</h2>
              <p class="muted small">Solo un administrador puede cambiar estos datos.</p>
            </div>
            @if (profile(); as p) {
              <dl class="facts">
                <dt>Nombre</dt>
                <dd>{{ p.firstName }} {{ p.lastName }}</dd>
                <dt>Correo</dt>
                <dd>{{ p.email }}</dd>
                <dt>Roles</dt>
                <dd>
                  <div class="row">
                    @for (role of p.roles; track role) {
                      <app-chip>{{ roleLabel(role) }}</app-chip>
                    }
                  </div>
                </dd>
              </dl>
            } @else if (loadFailed()) {
              <app-banner tone="danger">No pudimos cargar tus datos.</app-banner>
            } @else {
              <p class="muted"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
            }
          </section>

          <section class="card stack" id="seguridad">
            <div>
              <h2>Cambiar contraseña</h2>
              <p class="muted small">Usa al menos {{ minLength }} caracteres. No puede ser igual a la actual.</p>
            </div>
            @if (error(); as e) {
              <app-banner tone="danger">{{ e.message }}</app-banner>
            }
            <form class="stack password-form" (ngSubmit)="changePassword()" novalidate>
              <div class="field">
                <label for="current-password">Contraseña actual</label>
                <input
                  id="current-password"
                  class="input"
                  name="currentPassword"
                  type="password"
                  autocomplete="current-password"
                  [ngModel]="current()"
                  (ngModelChange)="current.set($event)"
                />
                @if (touched() && !current()) {
                  <span class="field-error">Escribe tu contraseña actual.</span>
                }
              </div>
              <div class="field">
                <label for="new-password">Contraseña nueva</label>
                <input
                  id="new-password"
                  class="input"
                  name="newPassword"
                  type="password"
                  autocomplete="new-password"
                  [ngModel]="next()"
                  (ngModelChange)="next.set($event)"
                />
                @if (touched() && next().length < minLength) {
                  <span class="field-error">Debe tener al menos {{ minLength }} caracteres.</span>
                }
              </div>
              <div class="field">
                <label for="repeat-password">Repite la contraseña nueva</label>
                <input
                  id="repeat-password"
                  class="input"
                  name="repeatPassword"
                  type="password"
                  autocomplete="new-password"
                  [ngModel]="repeat()"
                  (ngModelChange)="repeat.set($event)"
                />
                @if (touched() && repeat() !== next()) {
                  <span class="field-error">Las contraseñas no coinciden.</span>
                }
              </div>
              <div>
                <button class="btn btn--primary" type="submit" [disabled]="busy()">
                  @if (busy()) {
                    <span class="spinner" aria-hidden="true"></span> Guardando…
                  } @else {
                    Cambiar contraseña
                  }
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside class="profile-side">
          <section class="card stack" id="sesion">
            <h2>Sesión</h2>
            <p class="muted small">La sesión se cierra sola tras 15 minutos de inactividad.</p>
            <div>
              <button class="btn" type="button" (click)="signOut()">Cerrar sesión</button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  `,
  styles: `
    .profile-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      align-items: flex-start;
    }
    .profile-main {
      flex: 999 1 560px;
      min-width: 0;
      display: grid;
      gap: 20px;
    }
    .profile-side {
      flex: 1 1 280px;
      max-width: 360px;
      min-width: 240px;
      display: grid;
      gap: 20px;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 12px 20px;
      margin: 0;
    }
    .facts dt {
      color: var(--muted, #475569);
      font-weight: 600;
    }
    .facts dd {
      margin: 0;
    }
    .password-form {
      max-width: 460px;
    }
  `,
})
export class PerfilPage {
  private readonly getProfile = inject(GetOwnProfile);
  private readonly changeOwnPassword = inject(ChangeOwnPassword);
  private readonly session = inject(SessionState);

  protected readonly crumbs: readonly Crumb[] = [{ label: 'Inicio', link: '/inicio' }, { label: 'Mi perfil' }];
  protected readonly minLength = PASSWORD_MIN_LENGTH;
  protected readonly profile = signal<OwnProfile | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly repeat = signal('');
  protected readonly touched = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<ErrorView | null>(null);

  constructor() {
    void this.load();
  }

  protected roleLabel(role: string): string {
    return ROLE_LABELS[role] ?? role;
  }

  protected signOut(): void {
    this.session.signOut('cerrada');
  }

  protected async changePassword(): Promise<void> {
    this.touched.set(true);
    if (!this.current() || this.next().length < PASSWORD_MIN_LENGTH || this.repeat() !== this.next()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.changeOwnPassword.execute(this.current(), this.next());
      this.current.set('');
      this.next.set('');
      this.repeat.set('');
      this.touched.set(false);
      void notify('success', 'Tu contraseña se cambió.');
    } catch (error) {
      this.error.set(describeError(error, PASSWORD_ERRORS));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      this.profile.set(await this.getProfile.execute());
    } catch {
      this.loadFailed.set(true);
    }
  }
}
