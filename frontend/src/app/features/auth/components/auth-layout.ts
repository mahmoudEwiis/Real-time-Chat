import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { returnUrl } from '../../../core/auth/auth.guards';
import { AuthStore } from '../../../core/auth/auth.store';
import { I18nService } from '../../../core/i18n/i18n.service';
import { LanguagePicker } from '../../../core/i18n/language-picker';
import { TranslationKey } from '../../../core/i18n/translations/en';
import { ThemePicker } from '../../../core/theme/theme-picker';

@Component({
  selector: 'app-auth-layout',
  imports: [LanguagePicker, ThemePicker],
  template: `
    <main
      tabindex="-1"
      class="outline-none mx-auto grid min-h-dvh max-w-md content-center gap-8 p-4 sm:p-6"
    >
      <div class="rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <p class="text-sm font-medium text-brand">{{ t('app.name') }}</p>
        <h1 class="mt-1 mb-6 text-2xl font-semibold">{{ t(heading()) }}</h1>
        <ng-content />
      </div>
      <div class="flex flex-wrap justify-between gap-6 px-2">
        <app-language-picker />
        <app-theme-picker />
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayout {
  readonly heading = input.required<TranslationKey>();
  protected readonly t = inject(I18nService).t;

  constructor() {
    const auth = inject(AuthStore);
    const router = inject(Router);
    const route = inject(ActivatedRoute);

    // Continue where the user wanted to go, also when they signed in from another tab.
    effect(() => {
      if (auth.isSignedIn()) {
        const target = returnUrl(route.snapshot.queryParamMap.get('returnUrl'));
        void router.navigateByUrl(target, { replaceUrl: true });
      }
    });
  }
}
