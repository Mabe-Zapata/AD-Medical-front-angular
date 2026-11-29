import { AppError } from '../../../../core/domain/app-error';
import { AuthRepository } from '../ports/auth.ports';
import { ChangePassword } from './change-password';

describe('ChangePassword', () => {
  const repository = { changePassword: vi.fn() };

  beforeEach(() => repository.changePassword.mockReset());

  it('sends the change when the new password meets the rules', async () => {
    repository.changePassword.mockResolvedValue(undefined);
    await new ChangePassword(repository as unknown as AuthRepository).execute(
      'actual-1',
      'Nueva-Clave-2026',
    );
    expect(repository.changePassword).toHaveBeenCalledWith('actual-1', 'Nueva-Clave-2026');
  });

  it('refuses a weak new password in Spanish without calling the API', () => {
    expect(() =>
      new ChangePassword(repository as unknown as AuthRepository).execute('actual-1', 'corta'),
    ).toThrow(AppError);
    expect(repository.changePassword).not.toHaveBeenCalled();
  });
});
