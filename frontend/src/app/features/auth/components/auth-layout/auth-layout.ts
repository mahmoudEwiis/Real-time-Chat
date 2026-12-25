import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { returnUrl } from '../../../../core/auth/guards/auth.guards';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { LanguagePicker } from '../../../../core/i18n/components/language-picker/language-picker';
import { TranslationKey } from '../../../../core/i18n/models/translation.models';
import { ThemePicker } from '../../../../core/theme/components/theme-picker/theme-picker';

@Component({
  selector: 'app-auth-layout',
  imports: [LanguagePicker, ThemePicker],
  templateUrl: './auth-layout.html',
  styleUrl: './auth-layout.css',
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
