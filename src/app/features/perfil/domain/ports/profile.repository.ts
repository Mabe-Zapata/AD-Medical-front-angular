/** The signed-in account, as the identity API returns it. */
export interface OwnProfile {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly roles: readonly string[];
}

/** Port to the identity API for the signed-in account. Implemented in the data layer. */
export abstract class ProfileRepository {
  abstract me(): Promise<OwnProfile>;
  /** Wrong current password is refused as forbidden; the new one must differ and be long enough. */
  abstract changePassword(currentPassword: string, newPassword: string): Promise<void>;
}
