import { Injectable, computed, inject, signal } from '@angular/core';

import { AppError } from '../domain/app-error';
import { BackendStatusService } from './backend-status.service';

/**
 * Contingency mode: the backend serves the read-only fallbacks from the replicas while Azure SQL is down.
 *
 * It is on when the status service reports the SQL check as `down`, or when a primary read answers
 * `read_only` (503 READ_ONLY_MODE). It is off only when the status is back and a primary read succeeds,
 * so a stale `read_only` answer keeps the mode on until the primary proves it answers again.
 */
@Injectable({ providedIn: 'root' })
export class ContingencyModeService {
  private readonly status = inject(BackendStatusService);
  private readonly primaryReadOnly = signal(false);

  /** The status service says Azure SQL is down. */
  readonly sqlDown = computed(() => this.status.checks()['sql'] === 'down');

  /** Whether screens should use the contingency reads and block writes. */
  readonly active = computed(() => this.sqlDown() || this.primaryReadOnly());

  /** Call with the error of a primary read. Returns true when the failure switches contingency mode on. */
  primaryReadFailed(error: unknown): boolean {
    const readOnly = error instanceof AppError && error.kind === 'read_only';
    if (readOnly) this.primaryReadOnly.set(true);
    return readOnly;
  }

  /** Call after a primary read succeeds. Clears the read-only flag, so the mode turns off once the status is back. */
  primaryReadSucceeded(): void {
    this.primaryReadOnly.set(false);
  }
}
