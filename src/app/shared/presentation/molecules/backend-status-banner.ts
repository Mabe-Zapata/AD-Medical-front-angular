import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { BackendStatusService } from '../../../core/http/backend-status.service';
import { BannerComponent } from '../atoms/banner';

/** Shows a line while the backend is degraded, and a short "back" line once it recovers. */
@Component({
  selector: 'app-backend-status-banner',
  imports: [BannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (status.notice()) {
      @case ('unavailable') {
        <app-banner tone="warning">{{ unavailableText }}</app-banner>
      }
      @case ('recovered') {
        <app-banner tone="success">{{ recoveredText }}</app-banner>
      }
    }
  `,
})
export class BackendStatusBannerComponent {
  readonly status = inject(BackendStatusService);
  readonly unavailableText = 'El servicio no está disponible. Reintentamos automáticamente.';
  readonly recoveredText = 'Servicio restablecido.';
}
