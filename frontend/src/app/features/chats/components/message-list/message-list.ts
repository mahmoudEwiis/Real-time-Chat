import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { clockTime, dayName } from '../../../../shared/utils/time';
import { Attachment, Message, RepliedMessage, previewText } from '../../models/chat.models';
import { ChatLiveService } from '../../services/chat-live.service';
import { NoticeService } from '../../services/notice.service';
import { MessageAttachments } from '../message-attachments/message-attachments';
import { MessageMenu } from '../message-menu/message-menu';
import { MessageReactions } from '../message-reactions/message-reactions';
import { ReactionPicker } from '../reaction-picker/reaction-picker';
import { MessageQuote } from '../message-quote/message-quote';
import { MessageStatusIcon } from '../message-status-icon/message-status-icon';
import { MessageText } from '../message-text/message-text';
import { PhotoViewer } from '../photo-viewer/photo-viewer';
import { MessageStatus, PartnerReceiptStore } from '../../stores/partner-receipt.store';
import { Thread } from '../../stores/thread';

interface Row {
  readonly key: string;
  readonly clientId: string;
  readonly body: string;
  /** Set when nobody wrote it, but the system. */
  readonly notice: string | null;
  readonly sender: string;
  /** Set on the first of several messages in a row from the same person. */
  readonly isFirst: boolean;
  /** Set when it is not clear who wrote it. */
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
  readonly attachments: readonly Attachment[];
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
  imports: [
    EmptyState,
    ErrorMessage,
    Icon,
    MessageAttachments,
    MessageMenu,
    MessageQuote,
    MessageReactions,
    ReactionPicker,
    MessageStatusIcon,
    MessageText,
    PhotoViewer,
    Tooltip,
  ],
  templateUrl: './message-list.html',
  styleUrl: './message-list.css',
  host: {
    class: 'flex flex-col-reverse overflow-y-auto',
    role: 'region',
    tabindex: '0',
    '(scroll)': 'onScroll()',
    '[attr.aria-label]': "t('messages.label')",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageList implements OnInit, OnDestroy {
  readonly thread = input.required<Thread>();
  readonly isGroup = input.required<boolean>();
  /** Without this, the user can only read, and take back what they have written. */
  readonly canWrite = input(true);
  /** The user wants to answer this message. */
  readonly reply = output<Message>();
  /** The user wants to change this message. */
  readonly edit = output<Message>();
  /** The user wants to delete this message. */
  readonly remove = output<Message>();

  private readonly i18n = inject(I18nService);
  private readonly user = inject(AuthStore).user;
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly notices = inject(NoticeService);
  private readonly partnerReceipts = inject(PartnerReceiptStore);
  private readonly menu = viewChild.required(MessageMenu);
  private readonly picker = viewChild.required(ReactionPicker);
  private readonly newestVisible = signal(true);
  protected readonly t = this.i18n.t;

  /** Whether the user sees the newest message, and has not scrolled up to older ones. */
  readonly atNewest = computed(() => this.newestVisible() && !this.thread().inHistory());

  protected readonly rows = computed(() => {
    const language = this.i18n.language();
    const userId = this.user()?.id;
    let previousDay = '';
    let previousSender: string | undefined;

    const toRow = (
      message: Pick<Message, 'clientId' | 'body' | 'replyTo' | 'attachments'>,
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
        attachments: message.attachments,
        isOwn: senderId === userId,
        isFirst: isNewSender,
        showSender: this.isGroup() && isNewSender && senderId !== userId,
        at,
        time: clockTime(at, language),
        day: isNewDay ? dayName(at, language) : null,
        ...state,
      };
    };

    return [
      ...(this.thread().shown() ?? []).map((message) =>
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
      // These come after the newest message.
      ...(this.thread().inHistory() ? [] : this.thread().outgoing()).map((message) =>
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

  /** Whether there is anything in the menu. */
  protected hasActions(message: Message): boolean {
    return this.canWrite() || message.body !== '' || message.senderId === this.user()?.id;
  }

  /** A reply can lead to these, even if they were deleted. */
  protected readonly loadedNumbers = computed(
    () =>
      new Set(
        this.thread()
          .shown()
          ?.map((message) => message.number),
      ),
  );

  protected readonly empty = computed(
    () => this.thread().shown() !== null && this.rows().length === 0,
  );

  /** Screen readers do not notice new list items by themselves. */
  protected readonly announcement = computed(() => {
    const message = this.thread().latestReceived();
    return message === null || message.deletedAt || message.senderId === this.user()?.id
      ? ''
      : (this.notices.describe(message) ??
          `${message.senderName}: ${previewText(message.body, message.attachments[0], this.t)}`);
  });

  constructor() {
    inject(ChatLiveService).onConnected(() => void this.thread().sync());

    afterRenderEffect(() => {
      const target = this.thread().target();
      if (target !== null) {
        untracked(() => {
          this.thread().target.set(null);
          this.show(target.number);
        });
      }
    });
  }

  ngOnInit(): void {
    void this.thread().refresh();
  }

  ngOnDestroy(): void {
    // The next visit starts at the newest message again.
    this.thread().showNewest();
  }

  /** In a group, one receipt does not tell whether everybody has the message. */
  private statusOf(message: Message): MessageStatus {
    return this.isGroup()
      ? 'sent'
      : this.partnerReceipts.statusOf(message.conversationId, message.number);
  }

  /** For a right click, or a long press where the browser reports it. */
  protected openMenu(event: MouseEvent, message: Message | null | undefined): void {
    // Links keep the menu of the browser, which can open and copy them.
    if (message && !(event.target as Element).closest('a')) {
      event.preventDefault();
      this.menu().openAt(message, event);
    }
  }

  protected onScroll(): void {
    this.menu().close();
    this.picker().close();
    // Positions in a reversed column are negative.
    this.newestVisible.set(Math.abs(this.element.scrollTop) < NEWEST_MARGIN);
  }

  /** Moves to a message. */
  protected show(number: number): void {
    this.focusMessage(number)?.scrollIntoView({ block: 'center' });
  }

  /** Moves to the original of a reply, which may be too old to be here. */
  protected showOriginal(number: number): void {
    if (this.loadedNumbers().has(number)) {
      this.show(number);
    } else {
      void this.thread().goTo(number);
    }
  }

  /** Adds newer messages below, while the user stays where they are. */
  protected async loadNewer(): Promise<void> {
    const last = this.element.querySelector<HTMLElement>('ol > li:last-child');
    const position = () => last?.getBoundingClientRect().top ?? 0;
    const before = position();
    await this.thread().loadNewer();
    afterNextRender(
      () => {
        // The reversed column would stay at its end.
        this.element.scrollTop += position() - before;
        last?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** The focus highlights the message, and lets screen readers continue there. */
  focusMessage(number: number): HTMLElement | null {
    const message = this.element.querySelector<HTMLElement>(`[data-number="${number}"]`);
    message?.focus({ preventScroll: true });
    return message;
  }

  /** Like scrolling there, for a button that disappears afterwards. */
  returnToNewest(): void {
    this.scrollToNewest();
    this.element.focus({ preventScroll: true });
  }

  scrollToNewest(): void {
    this.thread().showNewest();
    afterNextRender(() => (this.element.scrollTop = 0), { injector: this.injector });
  }
}
