import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormRoot, form, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { LoginRequest } from '../../../core/auth/models/auth.models';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { focusFirstError } from '../../../shared/utils/focus-first-error';
import { TextField } from '../../../shared/components/text-field';
import { AuthLayout } from '../components/auth-layout';

@Component({
  selector: 'app-login',
  imports: [AuthLayout, ErrorMessage, FormRoot, RouterLink, TextField],
  template: `
    <app-auth-layout heading="login.title">
      <form class="grid gap-3" [formRoot]="form">
        <app-text-field
          name="login"
          label="login.login"
          autocomplete="username"
          [field]="form.login"
          [submitted]="submitted()"
        />
        <app-text-field
          name="current-password"
          label="field.password"
          type="password"
          autocomplete="current-password"
          [field]="form.password"
          [submitted]="submitted()"
        />
        <app-error-message [error]="error()" />
        <button type="submit" class="button-primary" [disabled]="form().submitting()">
          {{ t(form().submitting() ? 'login.submitting' : 'login.submit') }}
        </button>
      </form>
      <p class="mt-6 text-sm text-ink-muted">
        {{ t('login.no_account') }}
        <a class="link" queryParamsHandling="preserve" routerLink="/register">{{
          t('register.title')
        }}</a>
      </p>
    </app-auth-layout>
  `,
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
