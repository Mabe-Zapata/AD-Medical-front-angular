import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { BackendStatusService } from '../../../core/http/backend-status.service';
import { READ_ONLY_NOTICE, ReadOnlyState, fallbackBaseName } from '../../../core/http/read-only.state';
import { BannerComponent } from '../atoms/banner';

/**
 * Shows one line while the backend is degraded, and a short "back" line once it recovers.
 *
 * While the API answers in read-only mode (503 READ_ONLY_MODE), the line says so and names the database the
 * reads come from. This is the single place the person sees read-only mode.
 */
@Component({
  selector: 'app-backend-status-banner',
  imports: [BannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (readOnly()) {
      <app-banner tone="warning">{{ readOnlyText() }}</app-banner>
    } @else {
      @switch (status.notice()) {
        @case ('unavailable') {
          <app-banner tone="warning">{{ unavailableText }}</app-banner>
        }
        @case ('recovered') {
          <app-banner tone="success">{{ recoveredText }}</app-banner>
        }
      }
    }
  `,
})
export class BackendStatusBannerComponent {
  readonly status = inject(BackendStatusService);
  private readonly readOnlyState = inject(ReadOnlyState);

  /** Read-only mode, as the API reported it with a 503 READ_ONLY_MODE. A down SQL check alone keeps the unavailable line. */
  readonly readOnly = computed(() => this.readOnlyState.active());

  readonly readOnlyText = computed(() => {
    const base = fallbackBaseName(this.status.checks());
    const source = base === null ? '' : ` Lecturas desde ${base}.`;
    return `${READ_ONLY_NOTICE.title}.${source} ${READ_ONLY_NOTICE.text}`;
  });

  readonly unavailableText = 'El servicio no está disponible. Reintentamos automáticamente.';
  readonly recoveredText = 'Servicio restablecido.';
}
