import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import { TranslationKey } from '../i18n/translations/en';
import { Theme, ThemeService } from './theme.service';

@Component({
  selector: 'app-theme-picker',
  template: `
    <fieldset class="flex flex-wrap items-center gap-x-5 gap-y-2">
      <legend class="mb-2 text-sm font-medium">{{ t('theme.label') }}</legend>
      @for (option of options; track option.value) {
        <label class="flex min-h-6 cursor-pointer items-center gap-2 text-sm">
          <input
            type="radio"
            name="theme"
            class="size-4"
            [value]="option.value"
            [checked]="themes.theme() === option.value"
            (change)="themes.select(option.value)"
          />
          {{ t(option.label) }}
        </label>
      }
    </fieldset>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemePicker {
  protected readonly themes = inject(ThemeService);
  protected readonly t = inject(I18nService).t;

  protected readonly options: readonly { value: Theme; label: TranslationKey }[] = [
    { value: 'system', label: 'theme.system' },
    { value: 'light', label: 'theme.light' },
    { value: 'dark', label: 'theme.dark' },
  ];
}
