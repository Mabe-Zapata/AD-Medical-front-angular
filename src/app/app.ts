import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { BackendStatusBannerComponent } from './shared/presentation/molecules/backend-status-banner';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BackendStatusBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-backend-status-banner /><router-outlet />`,
})
export class App {}
