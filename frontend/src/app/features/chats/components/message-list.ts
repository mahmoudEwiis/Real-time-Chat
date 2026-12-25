import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { EmptyState } from '../../../shared/components/empty-state';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { clockTime, dayName } from '../../../shared/utils/time';
import { Message, RepliedMessage } from '../models/chat.models';
import { ChatLiveService } from '../services/chat-live.service';
import { NoticeService } from '../services/notice.service';
import { MessageQuote } from './message-quote';
import { MessageStatusIcon } from './message-status-icon';
import { MessageText } from './message-text';
import { MessageStatus, PartnerReceiptStore } from '../stores/partner-receipt.store';
import { Thread } from '../stores/thread';

interface Row {
  readonly key: string;
  readonly clientId: string;
  readonly body: string;
  /** Set when nobody wrote it, but the system. */
  readonly notice: string | null;
  readonly sender: string;
  /** Set on the first of several messages in a row from another member of a group. */
  readonly showSender: boolean;
  readonly isOwn: boolean;
  readonly at: string;
  readonly time: string;
  /** Set on the first message of a day. */
  readonly day: string | null;
  readonly sending: boolean;
  /** Set on the user's own messages after they were sent. */
  readonly status: MessageStatus | null;
  readonly error: unknown;
  readonly replyTo: RepliedMessage | null;
  /** Set when the text has been sent, even if it was deleted afterwards. */
  readonly message: Message | null;
}

/** A little scrolling does not hide the newest message. */
const NEWEST_MARGIN = 50;

/**
 * The reversed column makes the browser start at the newest message, stay there when one is
 * added, and keep the position when older ones appear above. Its only child is in normal order.
 */
@Component({
  selector: 'app-message-list',
  imports: [EmptyState, ErrorMessage, Icon, MessageQuote, MessageStatusIcon, MessageText, Tooltip],
  template: `
    <div class="p-4" [class.my-auto]="empty()">
      @if (thread().hasOlder()) {
        <div class="mb-4 text-center">
          <button
            type="button"
            class="button-secondary"
            [disabled]="thread().loading()"
            (click)="thread().loadOlder()"
          >
            {{ t('messages.older') }}
          </button>
        </div>
      }

      <ol class="grid gap-1">
        @for (row of rows(); track row.key) {
          <li
            class="message grid rounded-2xl outline-none focus:bg-bubble/60"
            [attr.tabindex]="row.message ? -1 : null"
            [attr.data-number]="row.message?.number"
          >
            @if (row.day) {
              <h3
                class="my-3 justify-self-center text-xs font-medium text-ink-muted first-letter:uppercase"
              >
                {{ row.day }}
              </h3>
            }
            @if (row.notice) {
              <p class="my-2 justify-self-center px-4 text-center text-sm text-ink-muted">
                {{ row.notice }}
              </p>
            } @else {
              <div class="flex items-center gap-1" [class.flex-row-reverse]="row.isOwn">
                <div
                  class="max-w-[min(85%,36rem)] min-w-0 rounded-2xl px-3 py-2"
                  [class]="
                    row.isOwn
                      ? 'rounded-ee-sm bg-bubble'
                      : 'rounded-es-sm border border-line bg-surface'
                  "
                >
                  <span
                    [class]="
                      row.showSender ? 'block truncate text-sm font-semibold text-brand' : 'sr-only'
                    "
                  >
                    @if (row.isOwn) {
                      {{ t('chats.you') }}
                    } @else {
                      <bdi>{{ row.sender }}</bdi><span class="sr-only">:</span>
                    }
                  </span>
                  @if (row.replyTo; as original) {
                    @if (loadedNumbers().has(original.number)) {
                      <button
                        type="button"
                        class="my-1 block w-full cursor-pointer rounded-sm hover:underline"
                        (click)="show(original.number)"
                      >
                        <span class="sr-only">{{ t('replies.label') }}</span>
                        <app-message-quote [message]="original" />
                      </button>
                    } @else {
                      <span class="sr-only">{{ t('replies.label') }}</span>
                      <app-message-quote class="my-1" [message]="original" />
                    }
                  }
                  @if (row.message?.deletedAt) {
                    <p class="text-ink-muted italic">{{ t('messages.deleted') }}</p>
                  } @else {
                    <app-message-text [text]="row.body" />
                  }
                  @if (row.sending) {
                    <p class="text-end text-xs text-ink-muted">
                      {{ t(thread().waiting() ? 'messages.waiting' : 'messages.sending') }}
                    </p>
                  } @else if (!row.error) {
                    <p class="flex items-center justify-end gap-1 text-xs text-ink-muted">
                      @if (row.message?.editedAt) {
                        <span>{{ t('messages.edited') }}</span>
                      }
                      <time [attr.datetime]="row.at">{{ row.time }}</time>
                      @if (row.status) {
                        <app-message-status-icon [status]="row.status" />
                      }
                    </p>
                  }
                </div>
                @if (row.message; as message) {
                  @if (!message.deletedAt) {
                    <button
                      type="button"
                      class="message-action button-icon size-10 text-ink-muted hover:text-brand"
                      appTooltipSide="top"
                      [appTooltip]="t('replies.reply')"
                      [attr.aria-label]="
                        t('replies.reply_to', { name: row.isOwn ? t('replies.you') : row.sender })
                      "
                      (click)="reply.emit(message)"
                    >
                      <app-icon name="reply" />
                    </button>
                    @if (row.isOwn) {
                      <button
                        type="button"
                        class="message-action button-icon size-10 text-ink-muted hover:text-brand"
                        appTooltipSide="top"
                        [appTooltip]="t('edits.edit')"
                        [attr.aria-label]="t('edits.edit')"
                        (click)="edit.emit(message)"
                      >
                        <app-icon name="edit" />
                      </button>
                      <button
                        type="button"
                        class="message-action button-icon size-10 text-ink-muted hover:text-danger"
                        appTooltipSide="top"
                        [appTooltip]="t('deletion.delete')"
                        [attr.aria-label]="t('deletion.delete')"
                        (click)="remove.emit(message)"
                      >
                        <app-icon name="delete" />
                      </button>
                    }
                  }
                }
              </div>
              @if (row.isOwn) {
                <div class="justify-self-end">
                  <app-error-message class="mt-1 block" [error]="row.error" />
                  @if (row.error) {
                    <button
                      type="button"
                      class="link min-h-10 cursor-pointer px-2"
                      (click)="thread().retrySend(row.clientId)"
                    >
                      {{ t('messages.retry') }}
                    </button>
                    <button
                      type="button"
                      class="link min-h-10 cursor-pointer px-2"
                      (click)="thread().discard(row.clientId)"
                    >
                      {{ t('messages.discard') }}
                    </button>
                  }
                </div>
              }
            }
          </li>
        }
      </ol>

      <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
      <div role="status" class="text-center text-sm text-ink-muted">
        @if (thread().messages() === null && thread().loading()) {
          {{ t('messages.loading') }}
        } @else if (empty()) {
          <app-empty-state icon="chats" [text]="t('messages.empty')" />
        }
      </div>
    </div>
  `,
  host: {
    class: 'flex flex-col-reverse overflow-y-auto',
    role: 'region',
    tabindex: '0',
    '(scroll)': 'onScroll()',
    '[attr.aria-label]': "t('messages.label')",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageList implements OnInit {
  readonly thread = input.required<Thread>();
  readonly isGroup = input.required<boolean>();
  /** The user wants to answer this message. */
  readonly reply = output<Message>();
  /** The user wants to change this message. */
  readonly edit = output<Message>();
  /** The user wants to delete this message. */
  readonly remove = output<Message>();

  private readonly i18n = inject(I18nService);
  private readonly user = inject(AuthStore).user;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly notices = inject(NoticeService);
  private readonly partnerReceipts = inject(PartnerReceiptStore);
  private readonly newestVisible = signal(true);
  protected readonly t = this.i18n.t;

  /** Whether the user sees the newest message, and has not scrolled up to older ones. */
  readonly atNewest = this.newestVisible.asReadonly();

  protected readonly rows = computed(() => {
    const language = this.i18n.language();
    const userId = this.user()?.id;
    let previousDay = '';
    let previousSender: string | undefined;

    const toRow = (
      message: { clientId: string; body: string; replyTo: RepliedMessage | null },
      senderId: string | undefined,
      at: string,
      state: Pick<Row, 'notice' | 'sender' | 'sending' | 'error' | 'status' | 'message'>,
    ): Row => {
      const day = new Date(at).toDateString();
      const isNewDay = day !== previousDay;
      previousDay = day;
      const isNewSender = isNewDay || senderId !== previousSender;
      // After a message of the system, everybody is introduced again.
      previousSender = state.notice === null ? senderId : undefined;
      return {
        // A message keeps its element when it is confirmed.
        key: `${senderId}/${message.clientId}`,
        clientId: message.clientId,
        body: message.body,
        replyTo: message.replyTo,
        isOwn: senderId === userId,
        showSender: this.isGroup() && isNewSender && senderId !== userId,
        at,
        time: clockTime(at, language),
        day: isNewDay ? dayName(at, language) : null,
        ...state,
      };
    };

    return [
      ...(this.thread().messages() ?? []).map((message) =>
        toRow(message, message.senderId, message.sentAt, {
          notice: this.notices.describe(message),
          sender: message.senderName,
          sending: false,
          error: null,
          message: message.kind === 'text' ? message : null,
          status:
            message.senderId === userId && message.deletedAt === null
              ? this.statusOf(message)
              : null,
        }),
      ),
      ...this.thread()
        .outgoing()
        .map((message) =>
          toRow(message, userId, message.createdAt, {
            notice: null,
            sender: '',
            sending: message.error === null,
            error: message.error,
            message: null,
            status: null,
          }),
        ),
    ];
  });

  /** Messages that a reply can lead to. */
  protected readonly loadedNumbers = computed(
    () =>
      new Set(
        this.thread()
          .messages()
          ?.map((message) => message.number),
      ),
  );

  protected readonly empty = computed(
    () => this.thread().messages() !== null && this.rows().length === 0,
  );

  /** Screen readers do not notice new list items by themselves. */
  protected readonly announcement = computed(() => {
    const message = this.thread().latestReceived();
    return message === null || message.deletedAt || message.senderId === this.user()?.id
      ? ''
      : (this.notices.describe(message) ?? `${message.senderName}: ${message.body}`);
  });

  constructor() {
    inject(ChatLiveService).onConnected(() => void this.thread().sync());
  }

  ngOnInit(): void {
    void this.thread().refresh();
  }

  /** In a group, one receipt does not tell whether everybody has the message. */
  private statusOf(message: Message): MessageStatus {
    return this.isGroup()
      ? 'sent'
      : this.partnerReceipts.statusOf(message.conversationId, message.number);
  }

  protected onScroll(): void {
    // Positions in a reversed column are negative.
    this.newestVisible.set(Math.abs(this.element.scrollTop) < NEWEST_MARGIN);
  }

  /** Moves to a message. */
  protected show(number: number): void {
    this.focusMessage(number)?.scrollIntoView({ block: 'center' });
  }

  /** The focus highlights the message, and lets screen readers continue there. */
  focusMessage(number: number): HTMLElement | null {
    const message = this.element.querySelector<HTMLElement>(`[data-number="${number}"]`);
    message?.focus({ preventScroll: true });
    return message;
  }

  scrollToNewest(): void {
    this.element.scrollTop = 0;
  }
}
