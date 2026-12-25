import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { FormRoot, form } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { TextField } from '../../../../shared/components/text-field/text-field';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { focusFirstError } from '../../../../shared/utils/focus-first-error';
import { MemberPicker } from '../../components/member-picker/member-picker';
import { GROUP_MAX_MEMBERS, UserProfile } from '../../models/chat.models';
import { GroupService } from '../../services/group.service';
import { ConversationStore } from '../../stores/conversation.store';
import { groupNameRules } from '../../utils/group-name-rules';

@Component({
  selector: 'app-new-group',
  imports: [ErrorMessage, FormRoot, Icon, MemberPicker, RouterLink, TextField, Tooltip],
  templateUrl: './new-group.html',
  styleUrl: './new-group.css',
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
