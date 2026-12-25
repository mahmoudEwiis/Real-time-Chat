import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18nService, Language } from '../../services/i18n.service';

@Component({
  selector: 'app-language-picker',
  templateUrl: './language-picker.html',
  styleUrl: './language-picker.css',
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
