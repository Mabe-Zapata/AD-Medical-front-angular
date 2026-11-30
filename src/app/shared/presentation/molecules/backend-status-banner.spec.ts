import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { APP_SETTINGS } from '../../../core/config/app-settings';
import { BackendStatusService } from '../../../core/http/backend-status.service';
import { ReadOnlyState } from '../../../core/http/read-only.state';
import { BackendStatusBannerComponent } from './backend-status-banner';

const healthUrl = new URL('/health/dependencies', location.origin).href;
const unavailableText = 'El servicio no está disponible. Reintentamos automáticamente.';
const recoveredText = 'Servicio restablecido.';

function health(status: 'ok' | 'degraded') {
  return { status, checks: { sql: status === 'ok' ? 'up' : 'down', supabase: 'up', mongo: 'up' } };
}

describe('BackendStatusBannerComponent', () => {
  let service: BackendStatusService;
  let controller: HttpTestingController;

  beforeEach(() => {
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

  afterEach(() => controller.verify());

  it('shows the unavailable notice while degraded and clears it once the service is back', async () => {
    const fixture = TestBed.createComponent(BackendStatusBannerComponent);
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text()).not.toContain(unavailableText);

    const degraded = service.poll();
    controller.expectOne(healthUrl).flush(health('degraded'));
    await degraded;
    fixture.detectChanges();
    expect(text()).toContain(unavailableText);

    const back = service.poll();
    controller.expectOne(healthUrl).flush(health('ok'));
    await back;
    fixture.detectChanges();
    expect(text()).not.toContain(unavailableText);
    expect(text()).toContain(recoveredText);

    const steady = service.poll();
    controller.expectOne(healthUrl).flush(health('ok'));
    await steady;
    fixture.detectChanges();
    expect(text()).not.toContain(recoveredText);
  });

  it('names Supabase as the read source while in read-only mode', async () => {
    const fixture = TestBed.createComponent(BackendStatusBannerComponent);
    const degraded = service.poll();
    controller.expectOne(healthUrl).flush({ status: 'degraded', checks: { sql: 'up', supabase: 'up', mongo: 'up' } });
    await degraded;
    TestBed.inject(ReadOnlyState).enter();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Lecturas desde Supabase (réplica de lectura).');
  });

  it('names MongoDB Atlas as the read source when Supabase is down', async () => {
    const fixture = TestBed.createComponent(BackendStatusBannerComponent);
    const degraded = service.poll();
    controller.expectOne(healthUrl).flush({ status: 'degraded', checks: { sql: 'up', supabase: 'down', mongo: 'up' } });
    await degraded;
    TestBed.inject(ReadOnlyState).enter();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Lecturas desde MongoDB Atlas.');
  });
});
