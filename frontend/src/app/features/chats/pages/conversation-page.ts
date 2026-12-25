import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ErrorMessage } from '../../../core/api/error-message';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { ChatService } from '../services/chat.service';
import { Composer } from '../components/composer';
import { MessageList } from '../components/message-list';
import { ThreadStore } from '../stores/thread.store';

@Component({
  selector: 'app-conversation-page',
  imports: [Avatar, Composer, ErrorMessage, MessageList, RouterLink],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="flex h-full flex-col outline-none"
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

      @if (conversation.hasValue()) {
        <app-message-list
          class="min-h-0 flex-1"
          [thread]="thread()"
          [partnerName]="conversation.value().partner.displayName"
          #list
        />
        @if (thread().error()) {
          <div class="flex flex-wrap items-center gap-3 px-3 pb-3">
            <app-error-message class="flex-1" [error]="thread().error()" />
            <button type="button" class="button-secondary" (click)="thread().retryLoad()">
              {{ t('chats.retry') }}
            </button>
          </div>
        }
        @if (thread().messages()) {
          <app-composer [thread]="thread()" (sent)="list.scrollToNewest()" />
        }
      } @else {
        <app-error-message class="block p-4" [error]="conversation.error()" />
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationPage {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly chat = inject(ChatService);
  private readonly threads = inject(ThreadStore);
  protected readonly thread = computed(() => this.threads.get(this.id()));
  protected readonly t = inject(I18nService).t;
  protected readonly conversation = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.chat.getConversation(id),
  });
}
