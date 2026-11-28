import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { ErrorView, describeError } from '../../../../shared/presentation/error-message';
import { ChangePassword } from '../../domain/usecases/change-password';
import {
  MIN_PASSWORD_LENGTH,
  missingPasswordRequirements,
  passwordStrength,
} from '../../domain/policies/password-strength';

/** Container: the signed-in person replaces their own password, proving the current one first. */
@Component({
  selector: 'app-account-page',
  imports: [BannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stack">
      <div>
        <h2>Cambiar contraseña</h2>
        <p class="muted small">
          La nueva debe tener al menos {{ minLength }} caracteres, con una mayúscula, una minúscula,
          un número y un símbolo.
        </p>
      </div>

      @if (notice(); as text) {
        <app-banner tone="success">{{ text }}</app-banner>
      }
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
          <button class="btn btn--primary" type="submit" [disabled]="busy()">
            {{ busy() ? 'Guardando…' : 'Guardar contraseña' }}
          </button>
        </div>
      </form>
    </section>
  `,
  styles: `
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

  protected readonly minLength = MIN_PASSWORD_LENGTH;
  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly confirmation = signal('');
  protected readonly strength = computed(() => passwordStrength(this.next()));
  protected readonly missing = computed(() => missingPasswordRequirements(this.next()));
  protected readonly busy = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly error = signal<ErrorView | null>(null);

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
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
      this.current.set('');
      this.next.set('');
      this.confirmation.set('');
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
