import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18nService, Language } from './i18n.service';

@Component({
  selector: 'app-language-picker',
  template: `
    <fieldset class="flex flex-wrap items-center gap-x-5 gap-y-2">
      <legend class="mb-2 text-sm font-medium">{{ i18n.t('language.label') }}</legend>
      @for (option of options; track option.value) {
        <label class="flex min-h-6 cursor-pointer items-center gap-2 text-sm">
          <input
            type="radio"
            name="language"
            class="size-4"
            [value]="option.value"
            [checked]="i18n.language() === option.value"
            (change)="i18n.select(option.value)"
          />
          <!-- Written in its own language, so people can find it without reading the current one. -->
          <span [lang]="option.value">{{ option.name }}</span>
        </label>
      }
    </fieldset>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguagePicker {
  protected readonly i18n = inject(I18nService);

  protected readonly options: readonly { value: Language; name: string }[] = [
    { value: 'en', name: 'English' },
    { value: 'ar', name: 'العربية' },
  ];
}
