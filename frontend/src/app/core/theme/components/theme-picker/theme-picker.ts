import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18nService } from '../../../i18n/services/i18n.service';
import { TranslationKey } from '../../../i18n/models/translation.models';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { Theme, ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-theme-picker',
  imports: [Icon, Tooltip],
  templateUrl: './theme-picker.html',
  styleUrl: './theme-picker.css',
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
