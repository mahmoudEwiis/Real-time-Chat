import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormRoot, form, maxLength, required, validate } from '@angular/forms/signals';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { User } from '../../../../core/auth/models/auth.models';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { focusFirstError } from '../../../../shared/utils/focus-first-error';
import { TextField } from '../../../../shared/components/text-field/text-field';
import { AvatarEditor } from '../../components/avatar-editor/avatar-editor';
import { ProfileService, UpdateProfileRequest } from '../../services/profile.service';

@Component({
  selector: 'app-profile',
  imports: [AvatarEditor, ErrorMessage, FormRoot, TextField],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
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
