import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18nService } from '../../i18n/services/i18n.service';
import { TranslationKey } from '../../i18n/models/translation.models';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { Theme, ThemeService } from '../services/theme.service';

@Component({
  selector: 'app-theme-picker',
  imports: [Icon, Tooltip],
  template: `
    <fieldset>
      <legend class="mb-2 text-sm font-medium" [class.sr-only]="compact()">
        {{ t('theme.label') }}
      </legend>
      <div class="segments">
        @for (option of options; track option.value) {
          <label>
            <input
              type="radio"
              name="theme"
              [value]="option.value"
              [checked]="themes.theme() === option.value"
              [appTooltip]="compact() ? t(option.label) : ''"
              (change)="themes.select(option.value)"
            />
            <app-icon [name]="option.value" />
            <span [class.sr-only]="compact()">{{ t(option.label) }}</span>
          </label>
        }
      </div>
    </fieldset>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemePicker {
  /** For places outside the settings, where the control explains itself. */
  readonly compact = input(false);

  protected readonly themes = inject(ThemeService);
  protected readonly t = inject(I18nService).t;

  protected readonly options: readonly { value: Theme; label: TranslationKey }[] = [
    { value: 'system', label: 'theme.system' },
    { value: 'light', label: 'theme.light' },
    { value: 'dark', label: 'theme.dark' },
  ];
}
