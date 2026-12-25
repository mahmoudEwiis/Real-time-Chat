import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  Injector,
  afterNextRender,
  inject,
  input,
  untracked,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterOutlet } from '@angular/router';
import { EMPTY, catchError, filter } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { PageTitleService } from '../../../../core/browser/services/page-title.service';
import { WindowFocusService } from '../../../../core/browser/services/window-focus.service';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { ReportDialog } from '../../../reports/components/report-dialog/report-dialog';
import { BlockedNotice } from '../../../blocks/components/blocked-notice/blocked-notice';
import { Composer } from '../../components/composer/composer';
import { DeleteMessageDialog } from '../../components/delete-message-dialog/delete-message-dialog';
import { MessageList } from '../../components/message-list/message-list';
import { PresenceText } from '../../components/presence-text/presence-text';
import { Conversation, Message, quote, titleOf } from '../../models/chat.models';
import { ChatLiveService } from '../../services/chat-live.service';
import { ReceiptService } from '../../services/receipt.service';
import { ConversationStore } from '../../stores/conversation.store';
import { ThreadStore } from '../../stores/thread.store';
import { TypingStore } from '../../stores/typing.store';

@Component({
  selector: 'app-conversation-page',
  imports: [
    Avatar,
    BlockedNotice,
    Composer,
    DeleteMessageDialog,
    ErrorMessage,
    Icon,
    MessageList,
    PresenceText,
    ReportDialog,
    RouterLink,
    RouterOutlet,
    Tooltip,
  ],
  templateUrl: './conversation-page.html',
  styleUrl: './conversation-page.css',
  host: { class: 'group/page relative flex h-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationPage {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly conversations = inject(ConversationStore);
  private readonly injector = inject(Injector);
  private readonly destroyed = takeUntilDestroyed<Conversation>();
  private readonly threads = inject(ThreadStore);
  private readonly list = viewChild(MessageList);
  private readonly composer = viewChild(Composer);
  private readonly reporting = viewChild(ReportDialog);
  protected readonly dragging = signal(false);
  protected readonly typing = inject(TypingStore);
  protected readonly removed = computed(() => this.conversations.isRemoved(this.id()));
  protected readonly thread = computed(() => {
    // Somebody who is added again starts with a new thread.
    this.removed();
    return this.threads.get(this.id());
  });
  protected readonly t = inject(I18nService).t;
  protected readonly conversation = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.conversations.loadOne(id),
  });

  /** The list is told about changes to groups, so what it knows comes first. */
  protected readonly current = computed(() => {
    if (!this.conversation.hasValue()) {
      return null;
    }
    const loaded = this.conversation.value();
    return this.conversations.find(loaded.id) ?? loaded;
  });
  protected readonly canWrite = computed(() => this.current()?.canWrite ?? true);
  protected readonly title = computed(() => {
    const current = this.current();
    return current === null ? '' : titleOf(current);
  });

  constructor() {
    const window = inject(WindowFocusService);
    const receipts = inject(ReceiptService);

    const pageTitle = inject(PageTitleService);
    effect((onCleanup) => {
      pageTitle.name.set(this.title() || null);
      onCleanup(() => pageTitle.name.set(null));
    });

    // The conversation may be too old to be in the list, which is refreshed at the same time.
    const live = inject(ChatLiveService);
    live.onConnected(() => this.refresh());
    live.conversationChanges
      .pipe(
        filter((id) => id === this.id() && this.current()?.group === null),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.refresh());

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

  protected onUnblocked(): void {
    // The button that was pressed disappears. Now it is possible to write.
    this.refresh(() =>
      afterNextRender(() => this.composer()?.focus(), { injector: this.injector }),
    );
  }

  protected replyTo(message: Message): void {
    this.thread().cancelEdit();
    this.thread().replyingTo.set(quote(message));
    this.composer()?.focus();
  }

  protected edit(message: Message): void {
    this.thread().startEdit(message);
    this.composer()?.focus();
  }

  protected reportMessage({ id, senderName }: Message): void {
    this.reporting()?.ask({ kind: 'message', id, name: senderName });
  }

  /** Only files can be dropped here, and not while a message is edited. */
  protected onDrag(event: DragEvent): void {
    if (this.composer()?.canAttach() && event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
      this.dragging.set(true);
    }
  }

  protected onDragLeave(event: DragEvent): void {
    // Also happens when the pointer moves between elements of the page.
    if (!(event.currentTarget as Element).contains(event.relatedTarget as Node | null)) {
      this.dragging.set(false);
    }
  }

  protected onDrop(event: DragEvent): void {
    if (this.dragging()) {
      event.preventDefault();
      this.dragging.set(false);
      this.composer()?.attach(event.dataTransfer?.files);
    }
  }

  /** What is there stays visible, also when this fails. */
  private refresh(done?: () => void): void {
    const id = this.id();
    this.conversations
      .loadOne(id)
      .pipe(
        catchError(() => EMPTY),
        this.destroyed,
      )
      .subscribe((conversation) => {
        if (id === this.id() && this.conversation.hasValue()) {
          this.conversation.set(conversation);
          done?.();
        }
      });
  }
}
