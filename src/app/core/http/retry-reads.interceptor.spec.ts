import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { READ_RETRY_DELAYS, retryReadsInterceptor } from './retry-reads.interceptor';

/** Lets the retry timers (0 ms in these tests) fire. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('retryReadsInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([retryReadsInterceptor])),
        provideHttpClientTesting(),
        { provide: READ_RETRY_DELAYS, useValue: [0, 0, 0] },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('retries a GET answered 503 and then returns the answer', async () => {
    const answer = firstValueFrom(http.get<{ ok: boolean }>('/api/v1/me'));
    controller.expectOne('/api/v1/me').flush({ detail: 'busy' }, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    controller.expectOne('/api/v1/me').flush({ ok: true });
    await expect(answer).resolves.toEqual({ ok: true });
  });

  it('retries a GET answered 502 or 504 too', async () => {
    for (const status of [502, 504]) {
      const answer = firstValueFrom(http.get<{ ok: boolean }>('/api/v1/me'));
      controller.expectOne('/api/v1/me').flush({}, { status, statusText: 'Gateway' });
      await settle();
      controller.expectOne('/api/v1/me').flush({ ok: true });
      await expect(answer).resolves.toEqual({ ok: true });
    }
  });

  it('retries a GET that fails with a network error', async () => {
    const answer = firstValueFrom(http.get<{ ok: boolean }>('/api/v1/me'));
    controller.expectOne('/api/v1/me').error(new ProgressEvent('error'));
    await settle();
    controller.expectOne('/api/v1/me').flush({ ok: true });
    await expect(answer).resolves.toEqual({ ok: true });
  });

  it('gives up after three retries and keeps the original error', async () => {
    const answer = firstValueFrom(http.get('/api/v1/me')).then(
      () => 'resolved',
      (error: { status: number }) => error.status,
    );
    for (let attempt = 0; attempt < 4; attempt++) {
      controller.expectOne('/api/v1/me').flush({}, { status: 503, statusText: 'Service Unavailable' });
      await settle();
    }
    await expect(answer).resolves.toBe(503);
    controller.expectNone('/api/v1/me');
  });

  it('a GET answered 401 reaches the caller once, untouched (the session logic still sees it)', async () => {
    const answer = firstValueFrom(http.get('/api/v1/me')).then(
      () => 'resolved',
      (error: { status: number }) => error.status,
    );
    controller.expectOne('/api/v1/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    await settle();
    await expect(answer).resolves.toBe(401);
    controller.expectNone('/api/v1/me');
  });

  it('does not retry a GET answered with a client error', async () => {
    const answer = firstValueFrom(http.get('/api/v1/me')).then(
      () => 'resolved',
      (error: { status: number }) => error.status,
    );
    controller.expectOne('/api/v1/me').flush({}, { status: 404, statusText: 'Not Found' });
    await settle();
    await expect(answer).resolves.toBe(404);
    controller.expectNone('/api/v1/me');
  });

  it('never retries POST, PUT or DELETE', async () => {
    const outcomes = [
      firstValueFrom(http.post('/api/v1/appointments', {})).then(
        () => 'resolved',
        (error: { status: number }) => error.status,
      ),
      firstValueFrom(http.put('/api/v1/me', {})).then(
        () => 'resolved',
        (error: { status: number }) => error.status,
      ),
      firstValueFrom(http.delete('/api/v1/me')).then(
        () => 'resolved',
        (error: { status: number }) => error.status,
      ),
    ];
    controller.expectOne({ method: 'POST', url: '/api/v1/appointments' }).flush({}, { status: 503, statusText: 'x' });
    controller.expectOne({ method: 'PUT', url: '/api/v1/me' }).flush({}, { status: 503, statusText: 'x' });
    controller.expectOne({ method: 'DELETE', url: '/api/v1/me' }).flush({}, { status: 503, statusText: 'x' });
    await settle();

    await expect(Promise.all(outcomes)).resolves.toEqual([503, 503, 503]);
    controller.verify();
  });
});
