import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormRoot, form, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { ErrorMessage } from '../core/api/error-message';
import { LoginRequest } from '../core/auth/auth.models';
import { AuthStore } from '../core/auth/auth.store';
import { I18nService } from '../core/i18n/i18n.service';
import { focusFirstError } from '../shared/forms/focus-first-error';
import { TextField } from '../shared/forms/text-field';
import { AuthLayout } from './auth-layout';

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
        <a class="link" routerLink="/register">{{ t('register.title') }}</a>
      </p>
    </app-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly t = inject(I18nService).t;

  protected readonly submitted = signal(false);
  protected readonly error = signal<unknown>(null);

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
            await this.router.navigateByUrl('/');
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
