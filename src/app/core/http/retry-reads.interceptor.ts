import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, InjectionToken } from '@angular/core';
import { retry, throwError, timer } from 'rxjs';

/** Waits before each automatic retry of a read: at most three retries, doubling the wait. */
export const READ_RETRY_DELAYS = new InjectionToken<number[]>('READ_RETRY_DELAYS', {
  factory: () => [500, 1_000, 2_000],
});

/** Network errors (status 0) and the gateway answers a dead replica or database produces. */
const RETRYABLE_STATUSES = new Set([0, 502, 503, 504]);

/**
 * Retries a GET after a network error or a 502, 503 or 504. Every other request is sent once: a POST,
 * PUT or DELETE may already have changed data when the answer is lost.
 */
export const retryReadsInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.method !== 'GET') return next(request);
  const delays = inject(READ_RETRY_DELAYS);

  return next(request).pipe(
    retry({
      count: delays.length,
      delay: (error, retryCount) => {
        const retryable = error instanceof HttpErrorResponse && RETRYABLE_STATUSES.has(error.status);
        if (!retryable) return throwError(() => error);
        return timer(delays[retryCount - 1]);
      },
    }),
  );
};
