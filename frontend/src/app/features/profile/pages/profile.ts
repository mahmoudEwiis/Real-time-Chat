import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormRoot, form, maxLength, required, validate } from '@angular/forms/signals';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { User } from '../../../core/auth/models/auth.models';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { focusFirstError } from '../../../shared/utils/focus-first-error';
import { TextField } from '../../../shared/components/text-field';
import { AvatarEditor } from '../components/avatar-editor';
import { ProfileService, UpdateProfileRequest } from '../services/profile.service';

@Component({
  selector: 'app-profile',
  imports: [AvatarEditor, ErrorMessage, FormRoot, TextField],
  template: `
    <div class="mx-auto grid max-w-2xl gap-6 p-4 sm:p-8">
      <h1 class="text-2xl font-semibold">{{ t('profile.title') }}</h1>

      @if (user(); as user) {
        <section class="card" aria-labelledby="photo">
          <h2 id="photo" class="mb-4 text-lg font-semibold">{{ t('avatar.title') }}</h2>
          <app-avatar-editor [user]="user" />
        </section>

        <section class="card" aria-labelledby="about">
          <h2 id="about" class="text-lg font-semibold">{{ t('profile.about') }}</h2>
          <p class="mt-1 mb-5 text-sm text-ink-muted">
            <bdi dir="ltr">&#64;{{ user.userName }}</bdi> · <bdi dir="ltr">{{ user.email }}</bdi>
          </p>
          <form class="grid gap-3" [formRoot]="form">
            <app-text-field
              name="display-name"
              label="field.display_name"
              autocomplete="name"
              [prose]="true"
              [field]="form.displayName"
              [submitted]="submitted()"
            />
            <app-text-field
              name="bio"
              label="field.bio"
              hint="field.bio_hint"
              autocomplete="off"
              [prose]="true"
              [multiline]="true"
              [field]="form.bio"
              [submitted]="submitted()"
            />
            <app-error-message [error]="error()" />
            <div class="flex flex-wrap items-center gap-4">
              <button type="submit" class="button-primary" [disabled]="form().submitting()">
                {{ t(form().submitting() ? 'profile.saving' : 'profile.save') }}
              </button>
              <p role="status" class="text-sm text-success">
                @if (saved() && !form().dirty()) {
                  {{ t('profile.saved') }}
                }
              </p>
            </div>
          </form>
        </section>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Profile {
  private readonly profile = inject(ProfileService);
  protected readonly t = inject(I18nService).t;
  protected readonly user = inject(AuthStore).user;

  protected readonly submitted = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<unknown>(null);

  /** The rules match UserRules in the API, which has the final say. */
  protected readonly form = form(
    signal(editable(this.user())),
    (path) => {
      required(path.displayName);
      validate(path.displayName, ({ value }) =>
        value() !== '' && value().trim() === '' ? { kind: 'required' } : undefined,
      );
      maxLength(path.displayName, 50);
      maxLength(path.bio, 300);
    },
    {
      name: 'profile',
      submission: {
        action: async (form) => {
          this.error.set(null);
          this.saved.set(false);
          try {
            // The server may have trimmed the values, so show what it stored.
            form().reset(editable(await this.profile.update(form().value())));
            this.submitted.set(false);
            this.saved.set(true);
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

function editable(user: User | null): UpdateProfileRequest {
  return { displayName: user?.displayName ?? '', bio: user?.bio ?? '' };
}
