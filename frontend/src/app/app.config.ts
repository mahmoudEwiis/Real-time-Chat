import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { apiErrorInterceptor } from './core/api/interceptors/api-error.interceptor';
import { authInterceptor } from './core/auth/interceptors/auth.interceptor';
import { AuthStore } from './core/auth/stores/auth.store';
import { I18nService } from './core/i18n/services/i18n.service';
import { TranslatedTitleStrategy } from './core/i18n/services/translated-title-strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // Unlike fetch, this can tell how far an upload is.
    provideHttpClient(withXhr(), withInterceptors([apiErrorInterceptor, authInterceptor])),
    provideAppInitializer(() => inject(I18nService).initialize()),
    provideAppInitializer(() => inject(AuthStore).restore()),
    { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
  ],
};
