import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Tooltip } from '../../../shared/directives/tooltip';
import { Message, ReactionChoice } from '../models/chat.models';

/** More names than this would not fit into a tooltip. */
const MAX_NAMES = 10;

/** How people reacted to a message. Each reaction is a button to join in, or to take it back. */
@Component({
  selector: 'app-message-reactions',
  imports: [Tooltip],
  template: `
    @for (group of groups(); track group.emoji) {
      <button
        type="button"
        class="flex min-h-7 cursor-pointer items-center gap-1 rounded-full border border-line bg-surface px-2 text-sm hover:border-brand aria-pressed:border-brand aria-pressed:bg-bubble"
        [attr.aria-pressed]="group.isOwn"
        [attr.aria-label]="group.emoji + ' ' + group.count + ': ' + group.names"
        [appTooltip]="group.names"
        (click)="react.emit({ message: message(), emoji: group.isOwn ? null : group.emoji })"
      >
        <span aria-hidden="true">{{ group.emoji }}</span>
        @if (group.count > 1) {
          <span aria-hidden="true">{{ group.count }}</span>
        }
      </button>
    }
  `,
  host: { class: 'flex flex-wrap gap-1' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageReactions {
  readonly message = input.required<Message>();
  readonly react = output<ReactionChoice>();

  private readonly user = inject(AuthStore).user;
  private readonly i18n = inject(I18nService);

  protected readonly groups = computed(() => {
    const userId = this.user()?.id;
    const reactions = this.message().reactions;
    const list = new Intl.ListFormat(this.i18n.language());

    return [...new Set(reactions.map((reaction) => reaction.emoji))].map((emoji) => {
      const people = reactions.filter((reaction) => reaction.emoji === emoji);
      const names = people.map((person) =>
        person.userId === userId ? this.i18n.t('replies.you') : person.displayName,
      );
      const more = names.length - MAX_NAMES;
      return {
        emoji,
        count: people.length,
        isOwn: people.some((person) => person.userId === userId),
        names: list.format(more > 0 ? [...names.slice(0, MAX_NAMES), `+${more}`] : names),
      };
    });
  });
}
