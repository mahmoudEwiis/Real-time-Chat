import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { ErrorMessage } from '../../../core/api/error-message';
import { AuthStore } from '../../../core/auth/auth.store';
import { I18nService } from '../../../core/i18n/i18n.service';
import { clockTime, dayName } from '../../../shared/utils/time';
import { ChatLiveService } from '../services/chat-live.service';
import { MessageStatusIcon } from './message-status-icon';
import { MessageStatus, PartnerReceiptStore } from '../stores/partner-receipt.store';
import { Thread } from '../stores/thread';

interface Row {
  readonly key: string;
  readonly clientId: string;
  readonly body: string;
  readonly isOwn: boolean;
  readonly at: string;
  readonly time: string;
  /** Set on the first message of a day. */
  readonly day: string | null;
  readonly sending: boolean;
  /** Set on the user's own messages after they were sent. */
  readonly status: MessageStatus | null;
  readonly error: unknown;
}

/** A little scrolling does not hide the newest message. */
const NEWEST_MARGIN = 50;

/**
 * The reversed column makes the browser start at the newest message, stay there when one is
 * added, and keep the position when older ones appear above. Its only child is in normal order.
 */
@Component({
  selector: 'app-message-list',
  imports: [ErrorMessage, MessageStatusIcon],
  template: `
    <div class="p-4">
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
          <li class="grid">
            @if (row.day) {
              <h3
                class="my-3 justify-self-center text-xs font-medium text-ink-muted first-letter:uppercase"
              >
                {{ row.day }}
              </h3>
            }
            <div
              class="max-w-[min(85%,36rem)] rounded-2xl px-3 py-2"
              [class]="
                row.isOwn
                  ? 'justify-self-end rounded-ee-sm bg-bubble'
                  : 'justify-self-start rounded-es-sm border border-line bg-surface'
              "
            >
              <span class="sr-only">{{ row.isOwn ? t('chats.you') : partnerName() + ':' }}</span>
              <p dir="auto" class="whitespace-pre-wrap wrap-anywhere">{{ row.body }}</p>
              @if (row.sending) {
                <p class="text-end text-xs text-ink-muted">
                  {{ t(thread().waiting() ? 'messages.waiting' : 'messages.sending') }}
                </p>
              } @else if (!row.error) {
                <p class="flex items-center justify-end gap-1 text-xs text-ink-muted">
                  <time [attr.datetime]="row.at">{{ row.time }}</time>
                  @if (row.status) {
                    <app-message-status-icon [status]="row.status" />
                  }
                </p>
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
          </li>
        }
      </ol>

      <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
      <p role="status" class="text-center text-sm text-ink-muted">
        @if (thread().messages() === null && thread().loading()) {
          {{ t('messages.loading') }}
        } @else if (thread().messages() !== null && rows().length === 0) {
          {{ t('messages.empty') }}
        }
      </p>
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
  readonly partnerName = input.required<string>();

  private readonly i18n = inject(I18nService);
  private readonly user = inject(AuthStore).user;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly partnerReceipts = inject(PartnerReceiptStore);
  private readonly newestVisible = signal(true);
  protected readonly t = this.i18n.t;

  /** Whether the user sees the newest message, and has not scrolled up to older ones. */
  readonly atNewest = this.newestVisible.asReadonly();

  protected readonly rows = computed(() => {
    const language = this.i18n.language();
    const userId = this.user()?.id;
    let previousDay = '';

    const toRow = (
      message: { clientId: string; body: string },
      senderId: string | undefined,
      at: string,
      state: Pick<Row, 'sending' | 'error' | 'status'>,
    ): Row => {
      const day = new Date(at).toDateString();
      const isNewDay = day !== previousDay;
      previousDay = day;
      return {
        // A message keeps its element when it is confirmed.
        key: `${senderId}/${message.clientId}`,
        clientId: message.clientId,
        body: message.body,
        isOwn: senderId === userId,
        at,
        time: clockTime(at, language),
        day: isNewDay ? dayName(at, language) : null,
        ...state,
      };
    };

    return [
      ...(this.thread().messages() ?? []).map((message) =>
        toRow(message, message.senderId, message.sentAt, {
          sending: false,
          error: null,
          status:
            message.senderId === userId
              ? this.partnerReceipts.statusOf(message.conversationId, message.number)
              : null,
        }),
      ),
      ...this.thread()
        .outgoing()
        .map((message) =>
          toRow(message, userId, message.createdAt, {
            sending: message.error === null,
            error: message.error,
            status: null,
          }),
        ),
    ];
  });

  /** Screen readers do not notice new list items by themselves. */
  protected readonly announcement = computed(() => {
    const message = this.thread().latestReceived();
    return message === null || message.senderId === this.user()?.id
      ? ''
      : `${this.partnerName()}: ${message.body}`;
  });

  constructor() {
    inject(ChatLiveService).onConnected(() => void this.thread().sync());
  }

  ngOnInit(): void {
    void this.thread().refresh();
  }

  protected onScroll(): void {
    // Positions in a reversed column are negative.
    this.newestVisible.set(Math.abs(this.element.scrollTop) < NEWEST_MARGIN);
  }

  scrollToNewest(): void {
    this.element.scrollTop = 0;
  }
}
