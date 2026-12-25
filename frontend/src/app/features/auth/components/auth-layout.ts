import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { returnUrl } from '../../../core/auth/guards/auth.guards';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { LanguagePicker } from '../../../core/i18n/components/language-picker';
import { TranslationKey } from '../../../core/i18n/models/translation.models';
import { ThemePicker } from '../../../core/theme/components/theme-picker';

@Component({
  selector: 'app-auth-layout',
  imports: [LanguagePicker, ThemePicker],
  template: `
    <div class="flex min-h-dvh flex-col">
      <header class="flex flex-wrap justify-end gap-2 p-4">
        <app-language-picker [compact]="true" />
        <app-theme-picker [compact]="true" />
      </header>
      <main
        tabindex="-1"
        class="mx-auto grid w-full max-w-md flex-1 content-center p-4 outline-none sm:p-6"
      >
        <div class="rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <p class="text-sm font-medium text-brand">{{ t('app.name') }}</p>
          <h1 class="mt-1 mb-6 text-2xl font-semibold">{{ t(heading()) }}</h1>
          <ng-content />
        </div>
      </main>
    </div>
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
