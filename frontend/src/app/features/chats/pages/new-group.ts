import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { FormRoot, form } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { TextField } from '../../../shared/components/text-field';
import { Tooltip } from '../../../shared/directives/tooltip';
import { focusFirstError } from '../../../shared/utils/focus-first-error';
import { MemberPicker } from '../components/member-picker';
import { GROUP_MAX_MEMBERS, UserProfile } from '../models/chat.models';
import { GroupService } from '../services/group.service';
import { ConversationStore } from '../stores/conversation.store';
import { groupNameRules } from '../utils/group-name-rules';

@Component({
  selector: 'app-new-group',
  imports: [ErrorMessage, FormRoot, Icon, MemberPicker, RouterLink, TextField, Tooltip],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="mx-auto max-w-xl p-4 outline-none sm:p-6"
      aria-labelledby="new-group"
    >
      <a
        class="button-icon -ms-2"
        routerLink="/chats/new"
        [replaceUrl]="true"
        [appTooltip]="t('new_group.back')"
        [attr.aria-label]="t('new_group.back')"
        ><app-icon name="back"
      /></a>
      <h2 id="new-group" class="mb-4 text-xl font-semibold">{{ t('new_group.title') }}</h2>

      <form class="grid gap-4" aria-labelledby="new-group" [formRoot]="form">
        <app-text-field
          name="group-name"
          label="new_group.name"
          autocomplete="off"
          [prose]="true"
          [field]="form.name"
          [submitted]="submitted()"
        />
        <app-member-picker [max]="maxOthers" [submitted]="submitted()" [(members)]="members" />
        <app-error-message [error]="error()" />
        <button type="submit" class="button-primary" [disabled]="form().submitting()">
          {{ t(form().submitting() ? 'new_group.submitting' : 'new_group.submit') }}
        </button>
      </form>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewGroup {
  private readonly groups = inject(GroupService);
  private readonly conversations = inject(ConversationStore);
  private readonly router = inject(Router);
  private readonly picker = viewChild.required(MemberPicker);
  protected readonly t = inject(I18nService).t;

  /** The user is a member too. */
  protected readonly maxOthers = GROUP_MAX_MEMBERS - 1;
  protected readonly members = signal<readonly UserProfile[]>([]);
  protected readonly submitted = signal(false);
  protected readonly error = signal<unknown>(null);

  protected readonly form = form(signal({ name: '' }), groupNameRules, {
    name: 'new-group',
    submission: {
      action: async (form) => {
        this.submitted.set(true);
        this.error.set(null);
        if (!this.picker().valid()) {
          this.picker().focus();
          return undefined;
        }

        try {
          const memberIds = this.members().map(({ id }) => id);
          const group = await firstValueFrom(this.groups.create(form().value().name, memberIds));
          this.conversations.add(group);
          // Going back should not lead to a form that has been submitted.
          await this.router.navigate(['/chats', group.id], { replaceUrl: true });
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
  });
}
