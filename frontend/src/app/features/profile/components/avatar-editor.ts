import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ApiError } from '../../../core/api/models/api-error';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { User } from '../../../core/auth/models/auth.models';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { TranslationKey } from '../../../core/i18n/models/translation.models';
import { Avatar } from '../../../shared/components/avatar';
import { ProfileService } from '../services/profile.service';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

@Component({
  selector: 'app-avatar-editor',
  imports: [Avatar, ErrorMessage],
  template: `
    <div class="flex flex-wrap items-center gap-5">
      <app-avatar class="size-24 text-4xl" [name]="user().displayName" [url]="user().avatarUrl" />
      <div class="grid gap-2">
        <div class="flex flex-wrap gap-3">
          <!-- The input stays in the page for keyboards and screen readers; the label is its button. -->
          <label
            class="button-secondary relative inline-flex items-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
          >
            <input
              #file
              type="file"
              class="sr-only"
              aria-describedby="avatar-hint"
              [accept]="accept"
              (change)="choose(file)"
            />
            {{ t(user().avatarUrl ? 'avatar.change' : 'avatar.add') }}
          </label>
          @if (user().avatarUrl) {
            <button type="button" class="button-secondary" (click)="remove()">
              {{ t('avatar.remove') }}
            </button>
          }
        </div>
        <p id="avatar-hint" class="text-sm text-ink-muted">{{ t('avatar.hint') }}</p>
      </div>
    </div>
    <p role="status" class="mt-2 min-h-5 text-sm text-ink-muted">
      @if (status(); as key) {
        {{ t(key) }}
      }
    </p>
    <app-error-message [error]="error()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarEditor {
  readonly user = input.required<User>();

  private readonly profile = inject(ProfileService);
  private readonly file = viewChild.required<ElementRef<HTMLInputElement>>('file');
  private busy = false;

  protected readonly t = inject(I18nService).t;
  protected readonly accept = TYPES.join(',');
  protected readonly status = signal<TranslationKey | null>(null);
  protected readonly error = signal<unknown>(null);

  protected async choose(input: HTMLInputElement): Promise<void> {
    const image = input.files?.[0];
    // Without this, choosing the same file again would not raise another change event.
    input.value = '';
    if (image === undefined) {
      return;
    }

    if (!TYPES.includes(image.type) || image.size > MAX_BYTES) {
      this.status.set(null);
      this.error.set(new ApiError(400, 'users.invalid_avatar'));
      return;
    }

    await this.run('avatar.uploading', 'avatar.updated', () => this.profile.setAvatar(image));
  }

  protected async remove(): Promise<void> {
    if (await this.run('avatar.removing', 'avatar.removed', () => this.profile.removeAvatar())) {
      // The button that had the focus is gone.
      this.file().nativeElement.focus();
    }
  }

  private async run(
    during: TranslationKey,
    after: TranslationKey,
    action: () => Promise<User>,
  ): Promise<boolean> {
    if (this.busy) {
      return false;
    }

    this.busy = true;
    this.error.set(null);
    this.status.set(during);
    try {
      await action();
      this.status.set(after);
      return true;
    } catch (error) {
      this.status.set(null);
      this.error.set(error);
      return false;
    } finally {
      this.busy = false;
    }
  }
}
