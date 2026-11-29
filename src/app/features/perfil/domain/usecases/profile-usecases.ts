import { OwnProfile, ProfileRepository } from '../ports/profile.repository';

/** The backend's minimum; the form checks it before sending, the API checks it again. */
export const PASSWORD_MIN_LENGTH = 12;

export class GetOwnProfile {
  constructor(private readonly repository: ProfileRepository) {}

  execute(): Promise<OwnProfile> {
    return this.repository.me();
  }
}

export class ChangeOwnPassword {
  constructor(private readonly repository: ProfileRepository) {}

  execute(currentPassword: string, newPassword: string): Promise<void> {
    return this.repository.changePassword(currentPassword, newPassword);
  }
}
