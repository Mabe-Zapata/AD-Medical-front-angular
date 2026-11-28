import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { AppError } from '../../../../core/domain/app-error';
import { ChangePassword } from '../../domain/usecases/change-password';
import { AccountPage } from './account.page';

const NEW = 'Nueva-Clave-2026';

/** Plain stub (not vi.fn): vitest flags the rejected promises of mocks as unhandled. */
class FakeChangePassword {
  calls: [string, string][] = [];
  failure: AppError | null = null;

  async execute(current: string, next: string): Promise<void> {
    this.calls.push([current, next]);
    if (this.failure) throw this.failure;
  }
}

describe('AccountPage', () => {
  let changePassword: FakeChangePassword;

  function setup() {
    TestBed.configureTestingModule({
      providers: [{ provide: ChangePassword, useValue: changePassword }],
    });
    const fixture = TestBed.createComponent(AccountPage);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function type(fixture: ComponentFixture<AccountPage>, selector: string, value: string) {
    const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  async function submit(fixture: ComponentFixture<AccountPage>) {
    fixture.debugElement.query(By.css('form')).triggerEventHandler('submit', new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    changePassword = new FakeChangePassword();
  });

  it('changes the password, confirms it and clears the form', async () => {
    const { fixture, el } = setup();

    type(fixture, '#current-password', 'actual-1');
    type(fixture, '#new-password', NEW);
    type(fixture, '#confirm-password', NEW);
    await submit(fixture);

    expect(changePassword.calls).toEqual([['actual-1', NEW]]);
    expect(el.textContent).toContain('Contraseña actualizada');
    expect(el.querySelector<HTMLInputElement>('#new-password')!.value).toBe('');
  });

  it('says the current password is wrong, in Spanish, when the backend refuses it', async () => {
    changePassword.failure = new AppError(
      'forbidden',
      'La contraseña actual no es correcta',
      'c-9',
    );
    const { fixture, el } = setup();

    type(fixture, '#current-password', 'mala');
    type(fixture, '#new-password', NEW);
    type(fixture, '#confirm-password', NEW);
    await submit(fixture);

    expect(el.textContent).toContain('La contraseña actual no es correcta.');
    expect(el.textContent).not.toContain('c-9');
  });

  it('refuses when the two new passwords differ, without calling the API', async () => {
    const { fixture, el } = setup();

    type(fixture, '#current-password', 'actual-1');
    type(fixture, '#new-password', NEW);
    type(fixture, '#confirm-password', 'otra');
    await submit(fixture);

    expect(changePassword.calls).toEqual([]);
    expect(el.textContent).toContain('no coinciden');
  });
});
