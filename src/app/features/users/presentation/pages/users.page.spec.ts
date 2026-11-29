import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AppError } from '../../../../core/domain/app-error';
import { NewUser, UserSummary } from '../../domain/entities/users';
import { CreateUser, ListUsers, UpdateUser, SetUserActive } from '../../domain/usecases/users-usecases';
import { UsersPage } from './users.page';

const existing: UserSummary = {
  id: 'u1',
  email: 'ana@lab.test',
  firstName: 'Ana',
  lastName: 'Pérez',
  active: true,
  roles: ['MEDICO'],
};

/** Plain stubs (not vi.fn): vitest flags the rejected promises of mocks as unhandled. */
interface Stubs {
  users: UserSummary[];
  listFails: boolean;
  createFails: AppError | null;
  created: NewUser[];
  updated: NewUser[];
  statuses: boolean[];
}

function setup(stubs: Partial<Stubs> = {}) {
  const state: Stubs = { users: [existing], listFails: false, createFails: null, created: [], updated: [], statuses: [], ...stubs };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: UpdateUser, useValue: { execute: async (id: string, user: NewUser) => {
        state.updated.push(user);
        state.users = state.users.map((u) => u.id === id ? { ...u, ...user } : u);
        return state.users.find((u) => u.id === id)!;
      } } },
      { provide: SetUserActive, useValue: { execute: async (id: string, active: boolean) => {
        state.statuses.push(active);
        state.users = state.users.map((u) => u.id === id ? { ...u, active } : u);
        return state.users.find((u) => u.id === id)!;
      } } },
      {
        provide: ListUsers,
        useValue: {
          execute: async () => {
            if (state.listFails) throw new AppError('unavailable', 'down');
            return state.users;
          },
        },
      },
      {
        provide: CreateUser,
        useValue: {
          execute: async (user: NewUser) => {
            if (state.createFails) throw state.createFails;
            state.created.push(user);
            return 'new-id';
          },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(UsersPage);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, state };
}

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  await fixture.whenStable();
  fixture.detectChanges();
}

function type(el: HTMLElement, id: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

/** The form lives in a modal: it only exists after pressing "Nueva cuenta". */
async function openForm(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }, el: HTMLElement) {
  [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Nueva cuenta'))!.click();
  fixture.detectChanges();
  // NgModel wires its controls in a microtask: wait until the freshly rendered form listens.
  await fixture.whenStable();
  fixture.detectChanges();
}

function fill(el: HTMLElement, fixture: ComponentFixture<UsersPage>, over: { email?: string } = {}) {
  type(el, 'first-name', 'Luis');
  type(el, 'last-name', 'Mora');
  type(el, 'email', over.email ?? 'luis@lab.test');
  // Choosing Médico shows the registration field, so it is typed only after that change.
  el.querySelector<HTMLInputElement>('input[type="radio"]')!.click();
  fixture.detectChanges();
  type(el, 'professional-registration', 'QA-REG-0001');
}

describe('UsersPage', () => {
  it('lists the accounts with their roles and state', async () => {
    const { fixture, el } = setup();
    await settle(fixture);

    expect(el.textContent).toContain('Ana Pérez');
    expect(el.textContent).toContain('ana@lab.test');
    expect(el.textContent).toContain('Médico');
    expect(el.textContent).toContain('Activa');
  });

  it('says so when the accounts cannot be loaded', async () => {
    const { fixture, el } = setup({ listFails: true });
    await settle(fixture);

    expect(el.textContent).toContain('No pudimos cargar las cuentas');
  });

  it('flags what is missing before calling the backend', async () => {
    const { fixture, el, state } = setup();
    await settle(fixture);
    await openForm(fixture, el);

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle(fixture);

    expect(el.textContent).toContain('Escribe los nombres.');
    expect(el.textContent).toContain('Escribe un correo válido.');
    expect(el.textContent).toContain('Elige un rol para el usuario.');
    expect(state.created).toEqual([]);
  });

  it('creates an account and clears the form afterwards', async () => {
    const { fixture, el, state } = setup();
    await settle(fixture);
    await openForm(fixture, el);
    fill(el, fixture);
    // A person types over several change-detection runs; here the typing is instant.
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle(fixture);

    expect(state.created).toHaveLength(1);
    expect(state.created[0]).toMatchObject({ email: 'luis@lab.test', firstName: 'Luis', roles: ['MEDICO'] });
    expect(el.textContent).toContain('Cuenta creada para luis@lab.test');
    // The modal closes on success; reopening it shows a clean form.
    await openForm(fixture, el);
    expect(el.querySelector<HTMLInputElement>('#email')!.value).toBe('');
  });

  it('explains a duplicated email in Spanish', async () => {
    const { fixture, el } = setup({ createFails: new AppError('conflict', 'dup', 'c-3') });
    await settle(fixture);
    await openForm(fixture, el);
    fill(el, fixture, { email: 'ana@lab.test' });

    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await settle(fixture);

    expect(el.textContent).toContain('Ya existe una cuenta con ese correo.');
    expect(el.textContent).not.toContain('c-3');
    expect(el.textContent).not.toContain('Cuenta creada');
  });

  it('closes the modal when Cancelar button is clicked', async () => {
    const { fixture, el } = setup();
    await settle(fixture);
    await openForm(fixture, el);

    const cancelBtn = [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes('Cancelar'),
    );
    expect(cancelBtn).not.toBeNull();
    cancelBtn!.click();
    fixture.detectChanges();

    expect(el.querySelector('#email')).toBeNull();
  });

  it('strips emojis and special characters on input', async () => {
    const { fixture, el } = setup();
    await settle(fixture);
    await openForm(fixture, el);

    type(el, 'first-name', 'Carlos 👨‍⚕️ 123');
    type(el, 'last-name', 'Gómez 😃');
    type(el, 'email', 'carlos😃@lab.test');
    fixture.detectChanges();

    expect(el.querySelector<HTMLInputElement>('#first-name')!.value).toBe('Carlos ');
    expect(el.querySelector<HTMLInputElement>('#last-name')!.value).toBe('Gómez ');
    expect(el.querySelector<HTMLInputElement>('#email')!.value).toBe('carlos@lab.test');
  });
});

describe('User administration changes', () => {
  it('removes all whitespace from a typed or pasted email', async () => {
    const {fixture, el} = setup();
    await settle(fixture);
    await openForm(fixture, el);
    type(el, 'email', ' ana@lab.test \t');
    await settle(fixture);
    expect(el.querySelector<HTMLInputElement>('#email')!.value).toBe('ana@lab.test');
  });

  it('reuses the creation modal to edit an existing doctor without requesting another registration', async () => {
    const {fixture, el, state} = setup();
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[aria-label="Editar ana@lab.test"]')!.click();
    await settle(fixture);
    expect(el.querySelector<HTMLInputElement>('#email')!.value).toBe(existing.email);
    expect(el.querySelector('#professional-registration')).toBeNull();
    type(el, 'first-name', 'Ana Maria');
    type(el, 'email', 'ana.nueva@lab.test');
    el.querySelector('form')!.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    await settle(fixture);
    expect(state.updated[0].firstName).toBe('Ana Maria');
    expect(state.updated[0].email).toBe('ana.nueva@lab.test');
    expect(state.created).toHaveLength(0);
  });

  it('deactivates logically and offers activation afterwards', async () => {
    const {fixture, el, state} = setup();
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[aria-label="Desactivar ana@lab.test"]')!.click();
    await settle(fixture);
    [...el.querySelectorAll<HTMLButtonElement>('app-dialog button')].find((b) => b.textContent?.trim() === 'Desactivar')!.click();
    await settle(fixture);
    expect(state.statuses).toEqual([false]);
    expect(el.querySelector('[aria-label="Activar ana@lab.test"]')).not.toBeNull();
    expect(state.users).toHaveLength(1);
  });

  it('does not submit a duplicate email belonging to another account', async () => {
    const {fixture, el, state} = setup();
    await settle(fixture);
    await openForm(fixture, el);
    fill(el, fixture, {email: existing.email});
    el.querySelector('form')!.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
    await settle(fixture);
    expect(el.textContent).toContain('Ya existe una cuenta con ese correo.');
    expect(state.created).toHaveLength(0);
  });
});
