import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../core/auth/auth.store';
import { I18nService } from '../core/i18n/i18n.service';
import { LanguagePicker } from '../core/i18n/language-picker';
import { ThemePicker } from '../core/theme/theme-picker';

@Component({
  selector: 'app-home',
  imports: [LanguagePicker, RouterLink, ThemePicker],
  template: `
    <main class="grid min-h-dvh place-items-center p-6">
      <div class="w-full max-w-md rounded-2xl border border-line bg-surface p-8">
        <h1 class="text-3xl font-semibold ltr:tracking-tight">{{ t('app.name') }}</h1>
        <p class="mt-2 text-ink-muted">{{ t('home.tagline') }}</p>
        <p class="mt-6 flex gap-5">
          @if (user(); as user) {
            {{ t('home.signed_in', { name: user.displayName }) }}
          } @else {
            <a class="link" routerLink="/login">{{ t('login.title') }}</a>
            <a class="link" routerLink="/register">{{ t('register.title') }}</a>
          }
        </p>
        <app-theme-picker class="mt-8 block" />
        <app-language-picker class="mt-6 block" />
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  protected readonly t = inject(I18nService).t;
  protected readonly user = inject(AuthStore).user;
}
