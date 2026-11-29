import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { APP_SETTINGS } from '../../../core/config/app-settings';
import { toAppError } from '../../../core/http/api-error';
import { OwnProfile, ProfileRepository } from '../domain/ports/profile.repository';

interface MeDto {
  id: string;
  nombre: string;
  apellido: string;
  correo: string;
  roles: string[];
}

@Injectable()
export class HttpProfileRepository extends ProfileRepository {
  private readonly http = inject(HttpClient);
  private readonly base = inject(APP_SETTINGS).apiBaseUrl;

  async me(): Promise<OwnProfile> {
    try {
      const body = await firstValueFrom(this.http.get<MeDto>(`${this.base}/me`));
      return {
        id: body.id,
        firstName: body.nombre,
        lastName: body.apellido,
        email: body.correo,
        roles: body.roles,
      };
    } catch (error) {
      throw toAppError(error);
    }
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.base}/me/password`, {
          current_password: currentPassword,
          new_password: newPassword,
        }),
      );
    } catch (error) {
      throw toAppError(error);
    }
  }
}
