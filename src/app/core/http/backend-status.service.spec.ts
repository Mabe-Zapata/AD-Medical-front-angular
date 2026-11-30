import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { APP_SETTINGS } from '../config/app-settings';
import { BackendStatusService } from './backend-status.service';

const healthUrl = new URL('/health/dependencies', location.origin).href;

function health(status: 'ok' | 'degraded', sql = 'up', supabase = 'up', mongo = 'up') {
  return { status, checks: { sql, supabase, mongo } };
}

/** Advances the fake clock, letting pending promises and timers run. */
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('BackendStatusService', () => {
  let service: BackendStatusService;
  let controller: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_SETTINGS, useValue: { apiBaseUrl: '/api/v1', defaultSourceId: null } },
      ],
    });
    service = TestBed.inject(BackendStatusService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.ngOnDestroy();
    controller.verify();
    vi.useRealTimers();
  });

  it('calls the health probe at the origin, outside /api/v1', async () => {
    service.start();
    await tick(0);
    const request = controller.expectOne(healthUrl);
    expect(request.request.url).not.toContain('/api/v1');
    request.flush(health('ok'));
    await tick(0);
  });

  it('polls every 15 s while not ok and every 60 s once ok', async () => {
    service.start();
    await tick(0);
    controller.expectOne(healthUrl).flush(health('degraded', 'down'));
    await tick(0);
    expect(service.pollInterval()).toBe(15_000);

    await tick(14_999);
    controller.expectNone(healthUrl);
    await tick(1);
    controller.expectOne(healthUrl).flush(health('ok'));
    await tick(0);
    expect(service.pollInterval()).toBe(60_000);

    await tick(59_999);
    controller.expectNone(healthUrl);
    await tick(1);
    controller.expectOne(healthUrl).flush(health('ok'));
    await tick(0);
  });

  it('exposes the checks, and writes need SQL up while reads survive read-only mode', async () => {
    const poll = service.poll();
    controller.expectOne(healthUrl).flush(health('degraded', 'down', 'up', 'not_configured'));
    await poll;

    expect(service.checks()).toEqual({ sql: 'down', supabase: 'up', mongo: 'not_configured' });
    expect(service.writesAvailable()).toBe(false);
    expect(service.readsAvailable()).toBe(true);
  });

  it('a network failure counts as degraded and stops reads', async () => {
    const poll = service.poll();
    controller.expectOne(healthUrl).error(new ProgressEvent('error'));
    await poll;

    expect(service.notice()).toBe('unavailable');
    expect(service.readsAvailable()).toBe(false);
    expect(service.writesAvailable()).toBe(false);
  });

  it('shows recovery only on the first ok answer after a degraded one', async () => {
    const first = service.poll();
    controller.expectOne(healthUrl).flush(health('degraded', 'down'));
    await first;
    expect(service.notice()).toBe('unavailable');

    const second = service.poll();
    controller.expectOne(healthUrl).flush(health('ok'));
    await second;
    expect(service.notice()).toBe('recovered');

    const third = service.poll();
    controller.expectOne(healthUrl).flush(health('ok'));
    await third;
    expect(service.notice()).toBe('none');
  });
});
