import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18nService } from '../core/i18n/i18n.service';
import { LanguagePicker } from '../core/i18n/language-picker';
import { TranslationKey } from '../core/i18n/translations/en';
import { ThemePicker } from '../core/theme/theme-picker';

@Component({
  selector: 'app-auth-layout',
  imports: [LanguagePicker, ThemePicker],
  template: `
    <main class="mx-auto grid min-h-dvh max-w-md content-center gap-8 p-4 sm:p-6">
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
}
