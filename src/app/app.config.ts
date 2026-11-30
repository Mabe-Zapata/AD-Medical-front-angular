import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { authInterceptor } from './app.interceptor';
import { appProviders } from './app.providers';
import { routes } from './app.routes';
import { retryReadsInterceptor } from './core/http/retry-reads.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, retryReadsInterceptor])),
    ...appProviders,
  ],
};
