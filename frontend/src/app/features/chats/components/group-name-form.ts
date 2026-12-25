import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { FormRoot, form } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { TextField } from '../../../shared/components/text-field';
import { focusFirstError } from '../../../shared/utils/focus-first-error';
import { Conversation } from '../models/chat.models';
import { GroupService } from '../services/group.service';
import { ConversationStore } from '../stores/conversation.store';
import { groupNameRules } from '../utils/group-name-rules';

@Component({
  selector: 'app-group-name-form',
  imports: [ErrorMessage, FormRoot, TextField],
  template: `
    <form class="grid gap-2" [formRoot]="form">
      <app-text-field
        name="group-name"
        label="new_group.name"
        autocomplete="off"
        [prose]="true"
        [field]="form.name"
        [submitted]="submitted()"
      />
      <app-error-message [error]="error()" />
      <div class="flex flex-wrap items-center gap-4">
        <button type="submit" class="button-secondary" [disabled]="form().submitting()">
          {{ t(form().submitting() ? 'group.renaming' : 'group.rename') }}
        </button>
        <p role="status" class="text-sm text-success">
          @if (saved() && !form().dirty()) {
            {{ t('group.renamed') }}
          }
        </p>
      </div>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupNameForm {
  readonly conversation = input.required<Conversation>();

  private readonly groups = inject(GroupService);
  private readonly conversations = inject(ConversationStore);
  protected readonly t = inject(I18nService).t;
  protected readonly submitted = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<unknown>(null);

  // What the user is typing survives every update of the group that keeps its name.
  private readonly name = computed(() => this.conversation().group?.name ?? '');
  protected readonly form = form(
    linkedSignal(() => ({ name: this.name() })),
    groupNameRules,
    {
      name: 'group-name',
      submission: {
        action: async (form) => {
          this.error.set(null);
          this.saved.set(false);
          try {
            const renamed = await firstValueFrom(
              this.groups.rename(this.conversation().id, form().value().name),
            );
            this.conversations.add(renamed);
            // The server may have trimmed the name, so show what it stored.
            form().reset({ name: renamed.group?.name ?? '' });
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
