import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18nService, Language } from '../services/i18n.service';

@Component({
  selector: 'app-language-picker',
  template: `
    <fieldset>
      <legend class="mb-2 text-sm font-medium" [class.sr-only]="compact()">
        {{ i18n.t('language.label') }}
      </legend>
      <div class="segments">
        @for (option of options; track option.value) {
          <label>
            <input
              type="radio"
              name="language"
              [value]="option.value"
              [checked]="i18n.language() === option.value"
              (change)="i18n.select(option.value)"
            />
            <!-- Written in its own language, so people can find it without reading the current one. -->
            <span [lang]="option.value">{{ option.name }}</span>
          </label>
        }
      </div>
    </fieldset>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguagePicker {
  /** For places outside the settings, where the control explains itself. */
  readonly compact = input(false);

  protected readonly i18n = inject(I18nService);

  protected readonly options: readonly { value: Language; name: string }[] = [
    { value: 'en', name: 'English' },
    { value: 'ar', name: 'العربية' },
  ];
}
