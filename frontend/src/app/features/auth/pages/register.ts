import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  FormRoot,
  email,
  form,
  maxLength,
  minLength,
  pattern,
  required,
  validate,
} from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { ApiError } from '../../../core/api/models/api-error';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { RegisterRequest } from '../../../core/auth/models/auth.models';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { TranslationKey } from '../../../core/i18n/models/translation.models';
import { focusFirstError } from '../../../shared/utils/focus-first-error';
import { TextField } from '../../../shared/components/text-field';
import { AuthLayout } from '../components/auth-layout';

@Component({
  selector: 'app-register',
  imports: [AuthLayout, ErrorMessage, FormRoot, RouterLink, TextField],
  template: `
    <app-auth-layout heading="register.title">
      <p class="mb-4 text-sm text-ink-muted">{{ t('register.all_required') }}</p>
      <form class="grid gap-3" [formRoot]="form">
        <app-text-field
          name="display-name"
          label="field.display_name"
          hint="field.display_name_hint"
          autocomplete="name"
          [prose]="true"
          [field]="form.displayName"
          [submitted]="submitted()"
        />
        <app-text-field
          name="user-name"
          label="field.user_name"
          hint="field.user_name_hint"
          autocomplete="username"
          [field]="form.userName"
          [submitted]="submitted()"
        />
        <app-text-field
          name="email"
          label="field.email"
          type="email"
          autocomplete="email"
          [field]="form.email"
          [submitted]="submitted()"
        />
        <app-text-field
          name="new-password"
          label="field.password"
          hint="field.password_hint"
          type="password"
          autocomplete="new-password"
          [field]="form.password"
          [submitted]="submitted()"
        />
        <app-error-message [error]="error()" />
        <button type="submit" class="button-primary" [disabled]="form().submitting()">
          {{ t(form().submitting() ? 'register.submitting' : 'register.submit') }}
        </button>
      </form>
      <p class="mt-6 text-sm text-ink-muted">
        {{ t('register.have_account') }}
        <a class="link" queryParamsHandling="preserve" routerLink="/login">{{
          t('login.title')
        }}</a>
      </p>
    </app-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Register {
  private readonly auth = inject(AuthStore);
  protected readonly t = inject(I18nService).t;

  protected readonly submitted = signal(false);
  protected readonly error = signal<unknown>(null);

  /** The rules match UserRules in the API, which has the final say. */
  protected readonly form = form(
    signal<RegisterRequest>({ userName: '', displayName: '', email: '', password: '' }),
    (path) => {
      required(path.displayName);
      validate(path.displayName, ({ value }) =>
        value() !== '' && value().trim() === '' ? { kind: 'required' } : undefined,
      );
      maxLength(path.displayName, 50);

      required(path.userName);
      minLength(path.userName, 3);
      maxLength(path.userName, 30);
      pattern(path.userName, /^[a-zA-Z0-9_.]+$/, {
        message: 'validation.user_name' satisfies TranslationKey,
      });

      required(path.email);
      email(path.email);
      maxLength(path.email, 254);

      required(path.password);
      minLength(path.password, 8);
      maxLength(path.password, 128);
    },
    {
      name: 'register',
      submission: {
        action: async (form) => {
          this.error.set(null);
          try {
            await this.auth.register(form().value());
          } catch (error) {
            const code = error instanceof ApiError ? error.code : '';
            if (code === 'auth.user_name_taken' || code === 'auth.email_taken') {
              const field = code === 'auth.email_taken' ? form.email : form.userName;
              field().focusBoundControl();
              return { kind: 'taken', message: `errors.${code}`, fieldTree: field };
            }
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
