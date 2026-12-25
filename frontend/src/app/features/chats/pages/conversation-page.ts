import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Observable, catchError, tap } from 'rxjs';
import { ErrorMessage } from '../../../core/api/error-message';
import { WindowFocusService } from '../../../core/browser/window-focus.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { ChatService } from '../services/chat.service';
import { Composer } from '../components/composer';
import { MessageList } from '../components/message-list';
import { PresenceText } from '../components/presence-text';
import { Conversation } from '../models/chat.models';
import { ChatLiveService } from '../services/chat-live.service';
import { ReceiptService } from '../services/receipt.service';
import { PartnerReceiptStore } from '../stores/partner-receipt.store';
import { PresenceStore } from '../stores/presence.store';
import { ThreadStore } from '../stores/thread.store';
import { TypingStore } from '../stores/typing.store';

@Component({
  selector: 'app-conversation-page',
  imports: [Avatar, Composer, ErrorMessage, Icon, MessageList, PresenceText, RouterLink, Tooltip],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="flex h-full flex-col outline-none"
      [attr.aria-label]="t('conversation.label')"
    >
      <header class="flex min-h-16 items-center gap-3 border-b border-line bg-surface px-4">
        <a
          class="button-icon -ms-2 md:hidden"
          routerLink="/chats"
          [appTooltip]="t('chats.back')"
          [attr.aria-label]="t('chats.back')"
          ><app-icon name="back"
        /></a>
        @if (conversation.hasValue()) {
          @let partner = conversation.value().partner;
          <app-avatar class="size-10" [name]="partner.displayName" [url]="partner.avatarUrl" />
          <div class="min-w-0">
            <h2 class="truncate font-semibold">
              <bdi>{{ partner.displayName }}</bdi>
            </h2>
            @if (typing.isTyping(id(), partner.id)) {
              <p class="truncate text-sm text-brand">{{ t('chats.typing') }}</p>
            } @else {
              <app-presence-text class="block truncate" [userId]="partner.id" />
            }
          </div>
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
  private readonly partnerReceipts = inject(PartnerReceiptStore);
  private readonly presence = inject(PresenceStore);
  private readonly threads = inject(ThreadStore);
  private readonly list = viewChild(MessageList);
  protected readonly typing = inject(TypingStore);
  protected readonly thread = computed(() => this.threads.get(this.id()));
  protected readonly t = inject(I18nService).t;
  protected readonly conversation = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.load(id),
  });

  constructor() {
    const window = inject(WindowFocusService);
    const receipts = inject(ReceiptService);
    const destroyed = takeUntilDestroyed<Conversation>();

    // The conversation may be too old to be in the list, which is refreshed at the same time.
    inject(ChatLiveService).onConnected(() => {
      this.load(this.id())
        .pipe(
          catchError(() => EMPTY),
          destroyed,
        )
        .subscribe();
    });

    effect(() => {
      const messages = this.thread().messages();
      if (
        messages !== null &&
        this.conversation.hasValue() &&
        this.list()?.atNewest() &&
        window.focused()
      ) {
        const conversation = this.conversation.value();
        untracked(() => receipts.markRead(conversation, messages));
      }
    });
  }

  private load(id: string): Observable<Conversation> {
    const requestedAt = this.presence.beforeRequest();
    return this.chat.getConversation(id).pipe(
      tap((conversation) => {
        this.presence.learn([conversation], requestedAt);
        this.partnerReceipts.learn([conversation]);
      }),
    );
  }
}
