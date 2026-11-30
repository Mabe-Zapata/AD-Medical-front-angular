import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AppError } from '../domain/app-error';
import { BackendStatusService } from './backend-status.service';
import { ContingencyModeService } from './contingency-mode.service';

describe('ContingencyModeService', () => {
  const checks = signal<Record<string, string>>({ sql: 'up' });
  let service: ContingencyModeService;

  beforeEach(() => {
    checks.set({ sql: 'up' });
    TestBed.configureTestingModule({
      providers: [{ provide: BackendStatusService, useValue: { checks: checks.asReadonly() } }],
    });
    service = TestBed.inject(ContingencyModeService);
  });

  it('is on while the status service reports SQL down, and off once SQL is up again', () => {
    checks.set({ sql: 'down' });
    expect(service.sqlDown()).toBe(true);
    expect(service.active()).toBe(true);

    checks.set({ sql: 'up' });
    expect(service.sqlDown()).toBe(false);
    expect(service.active()).toBe(false);
  });

  it('turns on when a primary read answers read_only, even while the status still says up', () => {
    expect(service.primaryReadFailed(new AppError('read_only', 'read only'))).toBe(true);

    expect(service.sqlDown()).toBe(false);
    expect(service.active()).toBe(true);
  });

  it('does not turn on for other failures', () => {
    expect(service.primaryReadFailed(new AppError('unavailable', 'down'))).toBe(false);
    expect(service.primaryReadFailed(new Error('boom'))).toBe(false);

    expect(service.active()).toBe(false);
  });

  it('turns off only when the status is back and a primary read succeeds', () => {
    service.primaryReadFailed(new AppError('read_only', 'read only'));
    checks.set({ sql: 'up' });
    expect(service.active()).toBe(true);

    service.primaryReadSucceeded();
    expect(service.active()).toBe(false);
  });
});
