import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { LanguagePicker } from '../../../core/i18n/components/language-picker';
import { ThemePicker } from '../../../core/theme/components/theme-picker';

@Component({
  selector: 'app-settings',
  imports: [ErrorMessage, LanguagePicker, ThemePicker],
  template: `
    <div class="mx-auto grid max-w-2xl gap-6 p-4 sm:p-8">
      <h1 class="text-2xl font-semibold">{{ t('settings.title') }}</h1>

      <section class="card grid gap-6" aria-labelledby="appearance">
        <h2 id="appearance" class="text-lg font-semibold">{{ t('settings.appearance') }}</h2>
        <app-language-picker />
        <app-theme-picker />
      </section>

      <section class="card grid justify-items-start gap-4" aria-labelledby="account">
        <h2 id="account" class="text-lg font-semibold">{{ t('settings.account') }}</h2>
        @if (user(); as user) {
          <p class="text-ink-muted">
            {{ t('settings.signed_in_as') }}
            <bdi class="font-medium text-ink">{{ user.displayName }}</bdi>
            (<bdi dir="ltr">&#64;{{ user.userName }}</bdi
            >)
          </p>
        }
        <app-error-message [error]="error()" />
        <button type="button" class="button-secondary" [disabled]="leaving()" (click)="signOut()">
          {{ t('settings.sign_out') }}
        </button>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly t = inject(I18nService).t;
  protected readonly user = this.auth.user;
  protected readonly leaving = signal(false);
  protected readonly error = signal<unknown>(null);

  protected async signOut(): Promise<void> {
    this.leaving.set(true);
    this.error.set(null);
    try {
      await this.auth.logout();
      // Without a way back to this page, since leaving was the user's own choice.
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.error.set(error);
    } finally {
      this.leaving.set(false);
    }
  }
}
