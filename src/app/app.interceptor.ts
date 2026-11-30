import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';

import { APP_SETTINGS } from './core/config/app-settings';
import { ReadOnlyState, isReadOnlyFailure } from './core/http/read-only.state';
import { SessionState } from './features/auth/presentation/session.state';

/**
 * Adds the bearer token to API calls and ends the session when the API says it is no longer valid.
 * Requests that already carry an Authorization header (the profile call while signing in) are left alone.
 * It also tracks read-only mode: a READ_ONLY_MODE 503 turns the notice on, and any answer from the API turns it off.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const state = inject(SessionState);
  const readOnly = inject(ReadOnlyState);
  const isApi = request.url.startsWith(inject(APP_SETTINGS).apiBaseUrl);
  const session = state.session();

  const outgoing =
    isApi && session && !request.headers.has('Authorization')
      ? request.clone({ setHeaders: { Authorization: `Bearer ${session.token}` } })
      : request;

  return next(outgoing).pipe(
    tap((event) => {
      if (isApi && event instanceof HttpResponse) readOnly.leave();
    }),
    catchError((error: unknown) => {
      const rejectedSession =
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApi &&
        session !== null &&
        !request.url.endsWith('/auth/login');
      if (rejectedSession) state.signOut('expirada');
      if (isApi && isReadOnlyFailure(error)) readOnly.enter();
      return throwError(() => error);
    }),
  );
};
