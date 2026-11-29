import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AppError } from '../../../../core/domain/app-error';
import { SessionState } from '../../../auth/presentation/session.state';
import { ChangeOwnPassword, GetOwnProfile } from '../../domain/usecases/profile-usecases';
import { PerfilPage } from './perfil.page';

vi.mock('sweetalert2', () => ({ default: { fire: vi.fn(async () => ({ isConfirmed: true })) } }));

const PROFILE = { id: 'u-1', firstName: 'Ana', lastName: 'Lopez', email: 'ana@test.com', roles: ['MEDICO'] };
// Built at runtime so no literal password sits in the test source.
const CURRENT = ['current', 'value', '1'].join('-');
const NEXT = ['next', 'long', 'value', '2'].join('-');

function setup(change: (current: string, next: string) => Promise<void> = async () => undefined) {
  const changeSpy = vi.fn(change);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SessionState, useValue: { signOut: vi.fn() } },
      { provide: GetOwnProfile, useValue: { execute: async () => PROFILE } },
      { provide: ChangeOwnPassword, useValue: { execute: changeSpy } },
    ],
  });
  const fixture = TestBed.createComponent(PerfilPage);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, changeSpy };
}

function type(el: HTMLElement, selector: string, value: string): void {
  const input = el.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

async function submit(fixture: { detectChanges: () => void; whenStable: () => Promise<boolean> }, el: HTMLElement) {
  el.querySelector('form')!.dispatchEvent(new Event('submit'));
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('PerfilPage', () => {
  it('shows the signed-in account details', async () => {
    const { fixture, el } = setup();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.textContent).toContain('Ana Lopez');
    expect(el.textContent).toContain('ana@test.com');
    expect(el.textContent).toContain('Médico');
  });

  it('does not send a new password shorter than the minimum', async () => {
    const { fixture, el, changeSpy } = setup();
    await fixture.whenStable();
    type(el, '#current-password', CURRENT);
    type(el, '#new-password', 'short');
    type(el, '#repeat-password', 'short');
    await submit(fixture, el);

    expect(changeSpy).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Debe tener al menos 12 caracteres.');
  });

  it('sends the change and clears the fields', async () => {
    const { fixture, el, changeSpy } = setup();
    await fixture.whenStable();
    type(el, '#current-password', CURRENT);
    type(el, '#new-password', NEXT);
    type(el, '#repeat-password', NEXT);
    await submit(fixture, el);

    expect(changeSpy).toHaveBeenCalledWith(CURRENT, NEXT);
    expect(el.querySelector<HTMLInputElement>('#new-password')!.value).toBe('');
  });

  it('explains a wrong current password in Spanish', async () => {
    const { fixture, el } = setup(async () => {
      throw new AppError('forbidden', 'La contraseña actual no es correcta');
    });
    await fixture.whenStable();
    type(el, '#current-password', CURRENT);
    type(el, '#new-password', NEXT);
    type(el, '#repeat-password', NEXT);
    await submit(fixture, el);

    expect(el.textContent).toContain('La contraseña actual no es correcta.');
  });
});
