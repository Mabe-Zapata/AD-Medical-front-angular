import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { ErrorView, describeError } from '../../../../shared/presentation/error-message';
import { ListUsers } from '../../../users/domain/usecases/users-usecases';
import { PERMISSIONS, ROLE_LABELS } from '../../domain/policies/staff-access';
import { ChangePassword } from '../../domain/usecases/change-password';
import {
  MIN_PASSWORD_LENGTH,
  missingPasswordRequirements,
  passwordStrength,
} from '../../domain/policies/password-strength';
import { SessionState } from '../session.state';

/**
 * Container: the signed-in person's profile. The password change sits behind its own button, and
 * the person proves the current password first.
 */
@Component({
  selector: 'app-account-page',
  imports: [BannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stack">
      <h2>Mi perfil</h2>
      <dl class="facts">
        @if (name(); as fullName) {
          <dt>Nombre</dt>
          <dd>{{ fullName }}</dd>
        }
        <dt>Correo</dt>
        <dd>{{ email() }}</dd>
        <dt>Roles</dt>
        <dd>{{ roles() }}</dd>
      </dl>
    </section>

    <section class="card stack">
      <div class="row spread">
        <div>
          <h2>Contraseña</h2>
          <p class="muted small">
            La nueva debe tener al menos {{ minLength }} caracteres, con una mayúscula, una
            minúscula, un número y un símbolo.
          </p>
        </div>
        @if (!changing()) {
          <button class="btn btn--primary" type="button" (click)="startChange()">
            Cambiar contraseña
          </button>
        }
      </div>

      @if (notice(); as text) {
        <app-banner tone="success">{{ text }}</app-banner>
      }

      @if (changing()) {
        @if (error(); as e) {
          <app-banner tone="danger">{{ e.message }}</app-banner>
        }
        <form class="stack form" (submit)="submit($event)" novalidate>
          <label class="field">
            <span>Contraseña actual</span>
            <input
              id="current-password"
              class="input"
              type="password"
              autocomplete="current-password"
              [value]="current()"
              (input)="current.set(value($event))"
            />
          </label>

          <label class="field">
            <span>Contraseña nueva</span>
            <input
              id="new-password"
              class="input"
              type="password"
              autocomplete="new-password"
              [value]="next()"
              (input)="next.set(value($event))"
            />
          </label>
          @if (next()) {
            <p class="muted small" aria-live="polite">
              Nivel de seguridad: <strong>{{ strength().label }}</strong>
              @if (missing().length > 0) {
                · Te falta: {{ missing().join(', ') }}
              }
            </p>
          }

          <label class="field">
            <span>Repite la contraseña nueva</span>
            <input
              id="confirm-password"
              class="input"
              type="password"
              autocomplete="new-password"
              [value]="confirmation()"
              (input)="confirmation.set(value($event))"
            />
          </label>

          <div class="row" style="justify-content: flex-end">
            <button class="btn" type="button" [disabled]="busy()" (click)="cancelChange()">
              Cancelar
            </button>
            <button class="btn btn--primary" type="submit" [disabled]="busy()">
              {{ busy() ? 'Guardando…' : 'Guardar contraseña' }}
            </button>
          </div>
        </form>
      }
    </section>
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
    .form {
      max-width: 420px;
    }
    .field {
      display: grid;
      gap: 6px;
    }
  `,
})
export class AccountPage {
  private readonly changePassword = inject(ChangePassword);
  private readonly session = inject(SessionState);

  protected readonly email = computed(() => this.session.user()?.email ?? '—');
  protected readonly roles = computed(
    () =>
      (this.session.user()?.roles ?? []).map((role) => ROLE_LABELS[role] ?? role).join(' · ') ||
      '—',
  );
  /** `/me` carries no name: it is read from the accounts list, for whoever can see it. */
  protected readonly name = signal<string | null>(null);

  protected readonly minLength = MIN_PASSWORD_LENGTH;
  protected readonly changing = signal(false);
  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly confirmation = signal('');
  protected readonly strength = computed(() => passwordStrength(this.next()));
  protected readonly missing = computed(() => missingPasswordRequirements(this.next()));
  protected readonly busy = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly error = signal<ErrorView | null>(null);

  constructor() {
    const id = this.session.user()?.id;
    if (id && this.session.can(PERMISSIONS.usersAdmin)) {
      inject(ListUsers)
        .execute()
        .then((users) => {
          const me = users.find((user) => user.id === id);
          if (me) this.name.set(`${me.firstName} ${me.lastName}`.trim());
        })
        .catch(() => undefined);
    }
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected startChange(): void {
    this.notice.set(null);
    this.error.set(null);
    this.changing.set(true);
  }

  protected cancelChange(): void {
    this.current.set('');
    this.next.set('');
    this.confirmation.set('');
    this.error.set(null);
    this.changing.set(false);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.notice.set(null);
    if (this.next() !== this.confirmation()) {
      this.error.set({ message: 'Las contraseñas nuevas no coinciden.' });
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.changePassword.execute(this.current(), this.next());
      this.cancelChange();
      this.notice.set('Contraseña actualizada. La próxima vez que inicies sesión, usa la nueva.');
    } catch (error) {
      // The backend answers 403 for a wrong current password (not 401, which would end the session).
      this.error.set(
        describeError(error, {
          validation: 'La nueva contraseña no cumple los requisitos o es igual a la actual.',
          forbidden: 'La contraseña actual no es correcta.',
        }),
      );
    } finally {
      this.busy.set(false);
    }
  }
}
