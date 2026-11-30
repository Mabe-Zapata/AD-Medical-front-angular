import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';

/** Copy shown while the API answers in read-only mode. Same text as the Flutter portal. */
export const READ_ONLY_NOTICE = {
  title: 'El sistema está en modo de solo lectura',
  text: 'La base principal no responde por ahora. Puedes consultar la información, pero no guardar cambios hasta que el servicio se restablezca.',
} as const;

/**
 * The database the reads are served from in read-only mode, from the dependency checks of
 * `GET /health/dependencies`: Supabase's read replica when it is up, otherwise MongoDB Atlas.
 * Null when neither answers, so the notice says nothing it cannot back up.
 */
export function fallbackBaseName(checks: Readonly<Record<string, string>>): string | null {
  if (checks['supabase'] === 'up') return 'Supabase (réplica de lectura)';
  if (checks['mongo'] === 'up') return 'MongoDB Atlas';
  return null;
}

/** True for the 503 the backend sends with `code: READ_ONLY_MODE` while its primary database is down. */
export function isReadOnlyFailure(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 503) return false;
  const body: unknown = error.error;
  return typeof body === 'object' && body !== null && (body as { code?: unknown }).code === 'READ_ONLY_MODE';
}

/** Whether the API answered 503 READ_ONLY_MODE last, until the next answer from the API. Fed by the interceptor. */
@Injectable({ providedIn: 'root' })
export class ReadOnlyState {
  private readonly on = signal(false);

  readonly active = this.on.asReadonly();

  enter(): void {
    this.on.set(true);
  }

  leave(): void {
    this.on.set(false);
  }
}
