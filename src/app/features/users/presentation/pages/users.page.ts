import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import {
  isValidEmail,
  isValidPersonName,
  sanitizeEmail,
  sanitizePersonName,
} from '../../../../core/domain/text';
import { BannerComponent } from '../../../../shared/presentation/atoms/banner';
import { ChipComponent } from '../../../../shared/presentation/atoms/chip';
import { ErrorView, describeError } from '../../../../shared/presentation/error-message';
import { Crumb } from '../../../../shared/presentation/molecules/breadcrumbs';
import { PageHeaderComponent } from '../../../../shared/presentation/organisms/page-header';
import { ROLE_LABELS } from '../../../auth/domain/policies/staff-access';
import { ASSIGNABLE_ROLES, UserSummary } from '../../domain/entities/users';
import { userProblems } from '../../domain/policies/user-policies';
import { CreateUser, ListUsers, UpdateUser, SetUserActive } from '../../domain/usecases/users-usecases';
import { ModalComponent } from '../../../../shared/presentation/organisms/modal';
import { PaginatorComponent } from '../../../../shared/presentation/molecules/paginator';
import { PageState } from '../../../../shared/presentation/pagination';

import { DialogAction, DialogComponent } from '../../../../shared/presentation/organisms/dialog';

/** Container: lists the accounts and lets an administrator create one. */
@Component({
  selector: 'app-users-page',
  imports: [DialogComponent, FormsModule, BannerComponent, ChipComponent, ModalComponent, PaginatorComponent, PageHeaderComponent],
  styles: `
    .back {
      font-weight: 700;
    }
    .required {
      color: var(--danger, #dc2626);
      font-weight: 700;
      margin-left: 2px;
    }
    .password-wrapper {
      display: flex;
      gap: 6px;
      align-items: center;
    }
    .password-wrapper input {
      flex: 1;
    }
    .password-toggle {
      flex-shrink: 0;
      white-space: nowrap;
    }
    .roles-section {
      display: grid;
      gap: 6px;
      margin-top: 4px;
    }
    .roles-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(135px, 1fr));
      gap: 8px;
      margin-top: 2px;
    }
    .role-pill {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border: 1px solid var(--border, #dbe3f0);
      border-radius: 10px;
      background: var(--surface-subtle, #f8fafc);
      cursor: pointer;
      transition: all 0.15s ease-in-out;
      font-size: 14px;
      font-weight: 500;
      user-select: none;
    }
    .role-pill:hover {
      border-color: var(--primary, #ea580c);
      background: #fff;
    }
    .role-pill--selected {
      border-color: var(--primary, #ea580c);
      background: #fff7ed;
      color: var(--primary-deep, #9a3412);
      font-weight: 600;
      box-shadow: 0 0 0 1px var(--primary, #ea580c);
    }
    .role-pill input[type="radio"] {
      cursor: pointer;
      accent-color: var(--primary, #ea580c);
      width: 16px;
      height: 16px;
      margin: 0;
    }
    .modal-actions {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-top: 12px;
    }
    .field-error {
      color: var(--danger, #dc2626);
      font-size: 13px;
      font-weight: 500;
      margin-top: 3px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack">
      <app-page-header area="Usuarios y roles" title="Usuarios y roles" [crumbs]="crumbs">
        <p lede class="muted">Las cuentas del personal y de pacientes, y quién puede hacer qué.</p>
      </app-page-header>

      @if (notice(); as text) {
        <app-banner tone="success">{{ text }}</app-banner>
      }

      <section class="card stack">
        <div class="row spread">
          <div>
            <h2>Cuentas</h2>
            <p class="muted small">Ordenadas por correo. Nunca se muestran contraseñas.</p>
          </div>
          <button class="btn btn--primary" type="button" (click)="openForm()">Nueva cuenta</button>
        </div>
        @if (listing() === 'loading') {
          <p class="muted"><span class="spinner" aria-hidden="true"></span> Cargando…</p>
        } @else if (listing() === 'failed') {
          <app-banner tone="danger">No pudimos cargar las cuentas.</app-banner>
          <div><button class="btn btn--small" type="button" (click)="reload()">Reintentar</button></div>
        } @else if (users().length === 0) {
          <p class="empty">Todavía no hay cuentas.</p>
        } @else {
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Roles</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                @for (user of pager.slice(users()); track user.id) {
                  <tr>
                    <td>{{ user.firstName }} {{ user.lastName }}</td>
                    <td>{{ user.email }}</td>
                    <td>
                      @for (role of user.roles; track role) {
                        <app-chip>{{ roleLabels[role] ?? role }}</app-chip>
                      }
                    </td>
                    <td>
                      <app-chip [tone]="user.active ? 'success' : 'warning'">
                        {{ user.active ? 'Activa' : 'Inactiva' }}
                      </app-chip>
                    </td>
                    <td>
                      <div class="row">
                        <button class="btn btn--small" type="button" [disabled]="saving() || changingStatus() !== null"
                          [attr.aria-label]="'Editar ' + user.email" (click)="editUser(user)">
                          <i class="bx bx-edit-alt" aria-hidden="true"></i> Editar
                        </button>
                        <button class="btn btn--small" type="button" [disabled]="saving() || changingStatus() !== null"
                          [attr.aria-label]="(user.active ? 'Desactivar ' : 'Activar ') + user.email"
                          (click)="statusTarget.set(user)">
                          <i class="bx" [class.bx-user-x]="user.active" [class.bx-user-check]="!user.active" aria-hidden="true"></i>
                          {{ changingStatus() === user.id ? 'Guardando…' : (user.active ? 'Desactivar' : 'Activar') }}
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-paginator [total]="users().length" [state]="pager" />
        }
      </section>

      @if (actionError(); as text) {
        <app-banner tone="danger">{{ text }}</app-banner>
      }
      @if (statusTarget(); as target) {
        <app-dialog [title]="target.active ? 'Desactivar cuenta' : 'Activar cuenta'"
          [message]="(target.active ? 'Se impedirá el acceso de ' : 'Se permitirá el acceso de ') + target.email + '. Sus datos e historial se conservarán.'"
          [actions]="statusActions(target)" dismissValue="cancel" (chosen)="changeStatus($event, target)" />
      }
      @if (creating()) {
        <app-modal
          [tag]="editing() ? 'Editar cuenta' : 'Nueva cuenta'"
          [headline]="editing() ? 'Edita los datos de la cuenta' : 'Crea una cuenta del personal'"
          [bullets]="editing() ? editBullets : bullets"
          (closed)="closeForm()"
        >
          @if (error(); as e) {
            <app-banner tone="danger">
              {{ e.message }}
            </app-banner>
          }
          <form class="stack" (ngSubmit)="create()" novalidate>
            <div class="grid-2">
              <div class="field">
                <label for="first-name">
                  <strong>Nombres</strong> <span class="required" aria-hidden="true">*</span>
                </label>
                <input
                  id="first-name"
                  class="input"
                  name="firstName"
                  data-policy="letters"
                  maxlength="100"
                  placeholder="ej. María Carmen"
                  autocomplete="given-name"
                  [value]="firstName()"
                  (input)="onFirstNameInput($event)"
                />
                <span class="hint counter">{{ firstName().length }} / 100</span>
                @if (firstNameError(); as err) {
                  <span class="field-error">{{ err }}</span>
                }
              </div>
              <div class="field">
                <label for="last-name">
                  <strong>Apellidos</strong> <span class="required" aria-hidden="true">*</span>
                </label>
                <input
                  id="last-name"
                  class="input"
                  name="lastName"
                  data-policy="letters"
                  maxlength="100"
                  placeholder="ej. Pérez Gómez"
                  autocomplete="family-name"
                  [value]="lastName()"
                  (input)="onLastNameInput($event)"
                />
                <span class="hint counter">{{ lastName().length }} / 100</span>
                @if (lastNameError(); as err) {
                  <span class="field-error">{{ err }}</span>
                }
              </div>
            </div>
            <div class="field">
              <label for="email">
                <strong>Correo electrónico</strong> <span class="required" aria-hidden="true">*</span>
              </label>
              <input
                id="email"
                class="input"
                name="email"
                type="email"
                maxlength="255"
                placeholder="ej. usuario@medilo.lab"
                autocomplete="email"
                [value]="email()"
                (input)="onEmailInput($event)"
                (keydown.space)="$event.preventDefault()"
              />
              <span class="hint counter">{{ email().length }} / 255</span>
              @if (emailError(); as err) {
                <span class="field-error">{{ err }}</span>
              }
            </div>
            <div class="field roles-section">
              <span class="roles-label">
                <strong>Rol de la cuenta</strong> <span class="required" aria-hidden="true">*</span>
              </span>
              <p class="muted small" style="margin: 0;">Selecciona el rol asignado a este usuario.</p>
              <div class="roles-grid" role="radiogroup" aria-label="Rol de la cuenta">
                @for (role of assignable; track role) {
                  <label class="role-pill" [class.role-pill--selected]="selectedRole() === role">
                    <input
                      type="radio"
                      name="userRole"
                      [value]="role"
                      [checked]="selectedRole() === role"
                      (change)="selectRole(role)"
                    />
                    <span>{{ roleLabels[role] }}</span>
                  </label>
                }
              </div>
              @if (rolesError(); as err) {
                <span class="field-error">{{ err }}</span>
              }
            </div>

            @if (needsRegistration()) {
              <div class="field">
                <label for="professional-registration">
                  <strong>Registro profesional</strong> <span class="required" aria-hidden="true">*</span>
                </label>
                <input
                  id="professional-registration"
                  class="input"
                  name="professionalRegistration"
                  maxlength="80"
                  placeholder="ej. número de registro del médico"
                  [value]="professionalRegistration()"
                  (input)="onProfessionalRegistrationInput($event)"
                />
                <span class="hint counter">{{ professionalRegistration().length }} / 80</span>
                @if (professionalRegistrationError(); as err) {
                  <span class="field-error">{{ err }}</span>
                }
              </div>
            }

            <div class="modal-actions">
              <button class="btn btn--primary" type="submit" [disabled]="saving()">
                @if (saving()) {
                  <span class="spinner" aria-hidden="true"></span> Guardando…
                } @else {
                  {{ editing() ? 'Guardar cambios' : 'Crear cuenta' }}
                }
              </button>
              <button class="btn btn--ghost" type="button" (click)="closeForm()" [disabled]="saving()">
                Cancelar
              </button>
            </div>
          </form>
        </app-modal>
      }
    </div>
  `,
})
export class UsersPage {
  protected readonly crumbs: readonly Crumb[] = [
    { label: 'Inicio', link: '/inicio' },
    { label: 'Usuarios y roles' },
  ];
  protected readonly pager = new PageState();
  private readonly listUsers = inject(ListUsers);
  private readonly createUser = inject(CreateUser);
  private readonly updateUser = inject(UpdateUser);
  private readonly setUserActive = inject(SetUserActive);
  protected readonly editing = signal<UserSummary | null>(null);
  protected readonly statusTarget = signal<UserSummary | null>(null);
  protected readonly changingStatus = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly editBullets = ['Actualiza los nombres, correo y rol de la cuenta.',
    'El historial y la contraseña se conservan.'];

  protected readonly roleLabels = ROLE_LABELS;
  protected readonly assignable = ASSIGNABLE_ROLES;

  protected readonly users = signal<readonly UserSummary[]>([]);
  protected readonly listing = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly email = signal('');
  protected readonly firstName = signal('');
  protected readonly lastName = signal('');
  protected readonly professionalRegistration = signal('');
  protected readonly selectedRole = signal<string>('');
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly error = signal<ErrorView | null>(null);
  protected readonly creating = signal(false);

  protected readonly bullets = [
    'Para una cuenta de médico, escribe su registro profesional; sin ese dato la cuenta no se crea.',
    'Las contraseñas nunca se muestran después de crearlas.',
  ];

  constructor() {
    void this.load();
    // The home page's "Crear usuario" lands here with the form already open.
    if (inject(ActivatedRoute).snapshot.queryParamMap.has('nuevo')) this.openForm();
  }

  protected onFirstNameChange(val: string): void {
    const sanitized = sanitizePersonName(val);
    this.firstName.set(sanitized);
  }

  protected onFirstNameInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = sanitizePersonName(input.value);
    if (sanitized !== input.value) {
      input.value = sanitized;
    }
    this.firstName.set(sanitized);
  }

  protected onLastNameChange(val: string): void {
    const sanitized = sanitizePersonName(val);
    this.lastName.set(sanitized);
  }

  protected onLastNameInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = sanitizePersonName(input.value);
    if (sanitized !== input.value) {
      input.value = sanitized;
    }
    this.lastName.set(sanitized);
  }

  protected onEmailChange(val: string): void {
    const sanitized = sanitizeEmail(val);
    this.email.set(sanitized);
  }

  protected onEmailInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = sanitizeEmail(input.value);
    if (sanitized !== input.value) {
      input.value = sanitized;
    }
    this.email.set(sanitized);
  }

  protected onProfessionalRegistrationInput(event: Event): void {
    this.professionalRegistration.set((event.target as HTMLInputElement).value);
  }

  protected firstNameError(): string | null {
    if (!this.submitted()) return null;
    const val = this.firstName().trim();
    if (val.length === 0) return 'Escribe los nombres.';
    if (!isValidPersonName(val)) return 'Escribe los nombres (solo letras, sin números, símbolos ni emojis).';
    return null;
  }

  protected lastNameError(): string | null {
    if (!this.submitted()) return null;
    const val = this.lastName().trim();
    if (val.length === 0) return 'Escribe los apellidos.';
    if (!isValidPersonName(val)) return 'Escribe los apellidos (solo letras, sin números, símbolos ni emojis).';
    return null;
  }

  protected emailError(): string | null {
    const val = this.email().trim();
    // Format feedback appears as soon as the person types, not only after submitting.
    if (val.length === 0) return this.submitted() ? 'Escribe un correo válido.' : null;
    if (this.users().some((u) => u.id !== this.editing()?.id && u.email.toLowerCase() === val.toLowerCase())) {
      return 'Ya existe una cuenta con ese correo.';
    }
    if (!isValidEmail(val)) return 'Escribe un correo válido (ej. usuario@dominio.com, sin espacios ni emojis).';
    return null;
  }

  protected rolesError(): string | null {
    if (!this.submitted()) return null;
    if (!this.selectedRole()) return 'Elige un rol para el usuario.';
    return null;
  }

  protected professionalRegistrationError(): string | null {
    if (!this.submitted() || !this.needsRegistration()) return null;
    if (this.professionalRegistration().trim().length === 0) return 'Escribe el registro profesional del médico.';
    return null;
  }

  /** A field is flagged only after the first attempt to save. */
  protected problem(field: string): boolean {
    return this.submitted() && this.problems().includes(field);
  }

  protected selectRole(role: string): void {
    this.selectedRole.set(role);
  }

  protected needsRegistration(): boolean {
    return this.selectedRole() === 'MEDICO' && !this.editing()?.roles.includes('MEDICO');
  }

  protected editUser(user: UserSummary): void {
    this.openForm();
    this.editing.set(user);
    this.firstName.set(user.firstName);
    this.lastName.set(user.lastName);
    this.email.set(user.email);
    this.selectedRole.set(user.roles[0] ?? '');
  }

  protected statusActions(user: UserSummary): readonly DialogAction[] {
    return [{ label: 'Cancelar', value: 'cancel', tone: 'ghost' },
      { label: user.active ? 'Desactivar' : 'Activar', value: 'confirm', tone: user.active ? 'danger' : 'primary' }];
  }

  protected async changeStatus(choice: string, user: UserSummary): Promise<void> {
    this.statusTarget.set(null);
    if (choice !== 'confirm' || this.changingStatus()) return;
    this.changingStatus.set(user.id);
    this.actionError.set(null);
    this.notice.set(null);
    try {
      const updated = await this.setUserActive.execute(user.id, !user.active);
      this.users.update((users) => users.map((u) => u.id === updated.id ? updated : u));
      this.notice.set(`Cuenta ${updated.active ? 'activada' : 'desactivada'}: ${updated.email}.`);
    } catch (error) {
      const e = error as { code?: string };
      this.actionError.set(e.code === 'SELF_ADMIN' ? 'No puedes desactivar tu propia cuenta.' :
        describeError(error, { forbidden: 'Solo un administrador puede cambiar el estado.' }).message);
    } finally {
      this.changingStatus.set(null);
    }
  }

  protected openForm(): void {
    this.editing.set(null);
    this.firstName.set('');
    this.lastName.set('');
    this.email.set('');
    this.submitted.set(false);
    this.actionError.set(null);
    this.error.set(null);
    this.notice.set(null);
    this.selectedRole.set('');
    this.professionalRegistration.set('');
    this.creating.set(true);
  }

  protected closeForm(): void {
    if (!this.saving()) this.creating.set(false);
  }

  protected async create(): Promise<void> {
    this.submitted.set(true);
    this.notice.set(null);
    this.error.set(null);
    if (this.saving() || this.problems().length > 0 || this.emailError()) return;
    this.saving.set(true);
    try {
      const editing = this.editing();
      if (editing) {
        await this.updateUser.execute(editing.id, this.draft(), this.needsRegistration());
      } else {
        await this.createUser.execute(this.draft());
      }
      this.notice.set(`Cuenta ${editing ? 'actualizada' : 'creada'} para ${this.email().toLowerCase()}.`);
      this.email.set('');
      this.firstName.set('');
      this.lastName.set('');
      this.selectedRole.set('');
      this.professionalRegistration.set('');
      this.submitted.set(false);
      this.creating.set(false);
      await this.load();
    } catch (error) {
      const code = (error as { code?: string }).code;
      const conflict = code === 'SELF_ADMIN' ? 'No puedes quitarte el rol de administrador.' :
        code === 'USER_DUPLICATE' ? 'El correo o registro profesional ya está registrado.' :
        'Ya existe una cuenta con ese correo.';
      this.error.set(describeError(error, {
        conflict, forbidden: 'Solo un administrador puede administrar cuentas.',
      }));
    } finally {
      this.saving.set(false);
    }
  }

  private problems(): string[] {
    return userProblems(this.draft(), this.needsRegistration());
  }

  private draft() {
    return {
      email: this.email().trim(),
      firstName: this.firstName().trim(),
      lastName: this.lastName().trim(),
      roles: this.selectedRole() ? [this.selectedRole()] : [],
      professionalRegistration: this.professionalRegistration(),
    };
  }

  protected reload(): void {
    this.listing.set('loading');
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.users.set(await this.listUsers.execute());
      this.listing.set('ready');
    } catch {
      this.listing.set('failed');
    }
  }
}
