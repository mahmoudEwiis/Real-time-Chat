import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormRoot, form, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { LoginRequest } from '../../../../core/auth/models/auth.models';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { focusFirstError } from '../../../../shared/utils/focus-first-error';
import { TextField } from '../../../../shared/components/text-field/text-field';
import { AuthLayout } from '../../components/auth-layout/auth-layout';

@Component({
  selector: 'app-login',
  imports: [AuthLayout, ErrorMessage, FormRoot, RouterLink, TextField],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly auth = inject(AuthStore);
  protected readonly t = inject(I18nService).t;

  protected readonly submitted = signal(false);
  /** Starts with the reason why the previous session could not be continued, if there is one. */
  protected readonly error = signal(this.auth.restoreError());

  protected readonly form = form(
    signal<LoginRequest>({ login: '', password: '' }),
    (path) => {
      required(path.login);
      required(path.password);
    },
    {
      name: 'login',
      submission: {
        action: async (form) => {
          this.error.set(null);
          try {
            await this.auth.login(form().value());
          } catch (error) {
            this.error.set(error);
          }
          return undefined;
        },
        onInvalid: (form) => {
          this.submitted.set(true);
          focusFirstError(form);
        },
      },
    },
  );
}
