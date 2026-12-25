import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { LanguagePicker } from '../../../../core/i18n/components/language-picker/language-picker';
import { BlockedList } from '../../../blocks/components/blocked-list/blocked-list';
import { ThemePicker } from '../../../../core/theme/components/theme-picker/theme-picker';

@Component({
  selector: 'app-settings',
  imports: [BlockedList, ErrorMessage, LanguagePicker, ThemePicker],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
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
