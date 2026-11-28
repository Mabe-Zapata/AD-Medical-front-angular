import { AppError } from '../../../../core/domain/app-error';
import { AuthRepository } from '../ports/auth.ports';
import { missingPasswordRequirements } from '../policies/password-strength';

/** Replaces the signed-in account's password. The new one follows the same rules as activation. */
export class ChangePassword {
  constructor(private readonly repository: AuthRepository) {}

  execute(currentPassword: string, newPassword: string): Promise<void> {
    const missing = missingPasswordRequirements(newPassword);
    if (missing.length > 0) throw new AppError('validation', `Te falta: ${missing.join(', ')}`);
    return this.repository.changePassword(currentPassword, newPassword);
  }
}
