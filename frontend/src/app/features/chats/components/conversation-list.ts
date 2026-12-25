import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { EmptyState } from '../../../shared/components/empty-state';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { shortTime } from '../../../shared/utils/time';
import { Message, titleOf } from '../models/chat.models';
import { ChatLiveService } from '../services/chat-live.service';
import { NoticeService } from '../services/notice.service';
import { ConversationStore } from '../stores/conversation.store';
import { PartnerReceiptStore } from '../stores/partner-receipt.store';
import { ThreadStore } from '../stores/thread.store';
import { PresenceStore } from '../stores/presence.store';
import { TypingStore } from '../stores/typing.store';
import { MessageSearch } from './message-search';
import { MessagePreview } from './message-preview';
import { MessageStatusIcon } from './message-status-icon';

@Component({
  selector: 'app-conversation-list',
  imports: [
    Avatar,
    EmptyState,
    ErrorMessage,
    Icon,
    MessagePreview,
    MessageSearch,
    MessageStatusIcon,
    RouterLink,
    RouterLinkActive,
    Tooltip,
  ],
  template: `
    <div class="flex items-center justify-between gap-3 p-4">
      <h1 class="text-2xl font-bold">{{ t('chats.title') }}</h1>
      <a
        class="button-icon -my-2 -me-2"
        routerLink="/chats/new"
        [appTooltip]="t('chats.new')"
        [attr.aria-label]="t('chats.new')"
        ><app-icon name="new-chat"
      /></a>
    </div>

    <app-message-search class="px-4 pb-3" (choose)="open($event)" #search />

    @if (!search.active()) {
      @if (rows(); as rows) {
        <ul>
          @for (row of rows; track row.id) {
            <li>
              <a
                class="mx-2 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-canvas aria-[current=page]:bg-line/60"
                routerLinkActive
                ariaCurrentWhenActive="page"
                [routerLink]="['/chats', row.id]"
              >
                <span class="relative">
                  <app-avatar
                    class="size-12 text-lg"
                    [name]="row.title"
                    [url]="row.partner?.avatarUrl ?? null"
                  />
                  @if (row.isOnline) {
                    <span
                      class="absolute end-0 bottom-0 size-3.5 rounded-full border-2 border-surface bg-success"
                      role="img"
                      [attr.aria-label]="t('presence.online')"
                    ></span>
                  }
                </span>
                <span class="min-w-0 flex-1">
                  <span class="flex items-baseline justify-between gap-2">
                    <span class="flex min-w-0 items-baseline gap-1.5">
                      <bdi class="truncate font-medium">{{ row.title }}</bdi>
                      @if (row.userName) {
                        <bdi dir="ltr" class="min-w-0 truncate text-xs text-ink-muted"
                          >&#64;{{ row.userName }}</bdi
                        >
                      }
                    </span>
                    <time
                      class="shrink-0 text-xs"
                      [class]="row.unreadCount ? 'font-semibold text-brand' : 'text-ink-muted'"
                      [attr.datetime]="row.time"
                      >{{ row.shortTime }}</time
                    >
                  </span>
                  <span class="flex items-center gap-2">
                    @if (row.isTyping) {
                      <span class="min-w-0 flex-1 truncate text-sm text-brand">{{
                        t(row.group ? 'chats.someone_typing' : 'chats.typing')
                      }}</span>
                    } @else if (row.notice) {
                      <span class="min-w-0 flex-1 truncate text-sm text-ink-muted">{{
                        row.notice
                      }}</span>
                    } @else if (row.lastMessage; as message) {
                      <span class="flex min-w-0 flex-1 gap-1 text-sm text-ink-muted">
                        @if (row.isOwn) {
                          @if (!message.deletedAt) {
                            <app-message-status-icon
                              [status]="
                                row.group ? 'sent' : receipts.statusOf(row.id, message.number)
                              "
                            />
                          }
                          <span class="shrink-0">{{ t('chats.you') }}</span>
                        } @else if (row.group) {
                          <span class="max-w-1/2 shrink-0 truncate"
                            ><bdi>{{ message.senderName }}</bdi
                            >:</span
                          >
                        }
                        @if (message.deletedAt) {
                          <span class="truncate italic">{{ t('messages.deleted') }}</span>
                        } @else {
                          <app-message-preview
                            [body]="message.body"
                            [attachment]="message.attachments[0]"
                          />
                        }
                      </span>
                    }
                    @if (row.unreadCount) {
                      <span
                        class="ms-auto min-w-5 shrink-0 rounded-full bg-brand px-1.5 text-center text-xs/5 font-semibold text-on-brand"
                      >
                        <span aria-hidden="true">{{
                          row.unreadCount > 99 ? '99+' : row.unreadCount
                        }}</span>
                        <span class="sr-only">{{
                          t('chats.unread', { count: row.unreadCount })
                        }}</span>
                      </span>
                    }
                  </span>
                </span>
              </a>
            </li>
          }
        </ul>
        @if (rows.length === 0) {
          <app-empty-state icon="chats" [text]="t('chats.empty_hint')">
            <!-- Larger screens have the same button next to the list. -->
            <a class="button-primary grid place-items-center md:hidden" routerLink="/chats/new">{{
              t('chats.new')
            }}</a>
          </app-empty-state>
        }
      }

      <p role="status" class="px-4 text-sm text-ink-muted">
        @if (store.loading() && !rows()) {
          {{ t('chats.loading') }}
        }
      </p>
      <div class="px-4 pb-4">
        <app-error-message [error]="store.error()" />
        @if (store.error()) {
          <button type="button" class="button-secondary mt-3" (click)="store.refresh()">
            {{ t('chats.retry') }}
          </button>
        } @else if (store.hasMore()) {
          <button
            type="button"
            class="button-secondary mt-3 w-full"
            [disabled]="store.loading()"
            (click)="store.loadMore()"
          >
            {{ t('chats.more') }}
          </button>
        }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationList {
  private readonly i18n = inject(I18nService);
  private readonly user = inject(AuthStore).user;
  private readonly presence = inject(PresenceStore);
  protected readonly receipts = inject(PartnerReceiptStore);
  private readonly typing = inject(TypingStore);
  private readonly notices = inject(NoticeService);
  private readonly live = inject(ChatLiveService);
  private readonly router = inject(Router);
  private readonly threads = inject(ThreadStore);
  protected readonly store = inject(ConversationStore);
  protected readonly t = this.i18n.t;

  protected readonly rows = computed(() => {
    const conversations = this.store.conversations();
    const names = conversations?.map((conversation) => comparable(titleOf(conversation))) ?? [];
    const repeated = new Set(names.filter((name, index) => names.indexOf(name) !== index));

    return conversations?.map((conversation) => ({
      ...conversation,
      isOwn: conversation.lastMessage?.senderId === this.user()?.id,
      title: titleOf(conversation),
      /** Only set when the title is not enough to tell people apart. */
      userName: repeated.has(comparable(titleOf(conversation)))
        ? conversation.partner?.userName
        : undefined,
      notice: conversation.lastMessage && this.notices.describe(conversation.lastMessage),
      isTyping: this.typing.isAnyoneTyping(conversation.id),
      isOnline:
        conversation.partner !== null &&
        !this.live.interrupted() &&
        this.presence.of(conversation.partner.id)?.isOnline === true,
      time: conversation.lastActivityAt,
      shortTime: shortTime(conversation.lastActivityAt, this.i18n.language()),
    }));
  });

  /** Leads to a message that was found. */
  protected open({ conversationId, number }: Message): void {
    void this.threads.get(conversationId).goTo(number);
    void this.router.navigate(['/chats', conversationId]);
  }
}

/** Names that look alike are the same to people. */
function comparable(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase();
}
