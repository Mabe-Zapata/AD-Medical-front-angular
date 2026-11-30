import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { APP_SETTINGS } from '../config/app-settings';

type Health = 'unknown' | 'ok' | 'degraded';

/** What the banner should say: nothing, the service is unavailable, or it is back. */
export type BackendNotice = 'none' | 'unavailable' | 'recovered';

interface HealthBody {
  status?: string;
  checks?: Record<string, unknown>;
}

/**
 * Polls `GET /health/dependencies` (outside `/api/v1`, public) and reports whether the backend is degraded
 * and when it recovers. Polls every 15 s while the last answer was not `ok` (or the backend was unreachable),
 * and every 60 s once it is `ok`.
 *
 * Polling runs for as long as the app is open. The probe is public and cheap, and nothing here pauses it in
 * the background or when signed out, so the schedule stays simple.
 */
@Injectable({ providedIn: 'root' })
export class BackendStatusService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly healthUrl = `${new URL(inject(APP_SETTINGS).apiBaseUrl, location.origin).origin}/health/dependencies`;

  private readonly health = signal<Health>('unknown');
  private readonly reachable = signal(true);
  private readonly recovered = signal(false);
  private readonly checksState = signal<Record<string, string>>({});
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  /** The dependency checks from the last answer: `sql`, `supabase` and `mongo`, each `up`, `down` or `not_configured`. */
  readonly checks = this.checksState.asReadonly();

  /** Writes need Azure SQL, the primary database. When it is down the backend answers in read-only mode. */
  readonly writesAvailable = computed(() => this.reachable() && this.checksState()['sql'] === 'up');

  /** Reads keep working in read-only mode, so only an unreachable backend stops them. */
  readonly readsAvailable = computed(() => this.reachable());

  /** How long to wait before the next poll. */
  readonly pollInterval = computed(() => (this.health() === 'ok' ? 60_000 : 15_000));

  readonly notice = computed<BackendNotice>(() => {
    if (this.health() === 'degraded') return 'unavailable';
    return this.recovered() ? 'recovered' : 'none';
  });

  /** Asks the backend once and updates the state. A failed request counts as degraded and unreachable. */
  async poll(): Promise<void> {
    const previous = this.health();
    let next: Health = 'degraded';
    let reachable = true;
    const checks: Record<string, string> = {};
    try {
      const body = await firstValueFrom(this.http.get<HealthBody>(this.healthUrl));
      next = body.status === 'ok' ? 'ok' : 'degraded';
      for (const [name, state] of Object.entries(body.checks ?? {})) {
        if (typeof state === 'string') checks[name] = state;
      }
    } catch {
      reachable = false;
    }
    this.recovered.set(previous === 'degraded' && next === 'ok');
    this.health.set(next);
    this.reachable.set(reachable);
    this.checksState.set(checks);
  }

  /** Polls now, then again after each interval, until the service is destroyed. */
  start(): void {
    this.stopped = false;
    this.clearTimer();
    void this.tick();
  }

  private async tick(): Promise<void> {
    await this.poll();
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), this.pollInterval());
  }

  private clearTimer(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  ngOnDestroy(): void {
    this.stopped = true;
    this.clearTimer();
  }
}
