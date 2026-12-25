import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ErrorMessage } from '../core/api/error-message';
import { I18nService } from '../core/i18n/i18n.service';
import { Avatar } from '../shared/avatar/avatar';
import { ChatApi } from './chat.api';

@Component({
  selector: 'app-conversation-page',
  imports: [Avatar, ErrorMessage, RouterLink],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="outline-none"
      [attr.aria-label]="t('conversation.label')"
    >
      <header class="flex min-h-16 items-center gap-3 border-b border-line bg-surface px-4">
        <a class="link flex min-h-10 items-center md:hidden" routerLink="/chats">{{
          t('chats.back')
        }}</a>
        @if (conversation.hasValue()) {
          @let partner = conversation.value().partner;
          <app-avatar class="size-10" [name]="partner.displayName" [url]="partner.avatarUrl" />
          <h2 class="min-w-0 truncate font-semibold">
            <bdi>{{ partner.displayName }}</bdi>
          </h2>
        }
      </header>
      <div class="p-4">
        <app-error-message [error]="conversation.error()" />
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationPage {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly api = inject(ChatApi);
  protected readonly t = inject(I18nService).t;
  protected readonly conversation = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.api.getConversation(id),
  });
}
