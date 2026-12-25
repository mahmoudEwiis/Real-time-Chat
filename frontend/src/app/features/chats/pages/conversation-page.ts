import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterOutlet } from '@angular/router';
import { EMPTY, Observable, catchError, tap } from 'rxjs';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { PageTitleService } from '../../../core/browser/services/page-title.service';
import { WindowFocusService } from '../../../core/browser/services/window-focus.service';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { ChatService } from '../services/chat.service';
import { Composer } from '../components/composer';
import { DeleteMessageDialog } from '../components/delete-message-dialog';
import { MessageList } from '../components/message-list';
import { PresenceText } from '../components/presence-text';
import { Conversation, Message, quote, titleOf } from '../models/chat.models';
import { ChatLiveService } from '../services/chat-live.service';
import { ReceiptService } from '../services/receipt.service';
import { ConversationStore } from '../stores/conversation.store';
import { PartnerReceiptStore } from '../stores/partner-receipt.store';
import { PresenceStore } from '../stores/presence.store';
import { ThreadStore } from '../stores/thread.store';
import { TypingStore } from '../stores/typing.store';

@Component({
  selector: 'app-conversation-page',
  imports: [
    Avatar,
    Composer,
    DeleteMessageDialog,
    ErrorMessage,
    Icon,
    MessageList,
    PresenceText,
    RouterLink,
    RouterOutlet,
    Tooltip,
  ],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="relative flex min-w-0 flex-1 flex-col bg-chat outline-none max-xl:group-has-data-panel/page:invisible"
      [attr.aria-label]="t('conversation.label')"
      (dragenter)="onDrag($event)"
      (dragover)="onDrag($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
    >
      @if (dragging()) {
        <p
          class="pointer-events-none absolute inset-2 z-10 grid place-items-center rounded-2xl border-2 border-dashed border-brand bg-surface/90 text-lg font-medium text-brand"
        >
          {{ t('attachments.drop') }}
        </p>
      }
      <header class="flex min-h-16 items-center gap-3 border-b border-line bg-surface px-4">
        <a
          class="button-icon -ms-2 md:hidden"
          routerLink="/chats"
          [appTooltip]="t('chats.back')"
          [attr.aria-label]="t('chats.back')"
          ><app-icon name="back"
        /></a>
        @if (current(); as current) {
          <app-avatar class="size-10" [name]="title()" [url]="current.partner?.avatarUrl ?? null" />
          <div class="min-w-0">
            <h2 class="truncate font-semibold">
              <bdi>{{ title() }}</bdi>
            </h2>
            <p class="flex gap-1.5 text-sm text-ink-muted">
              @if (current.partner; as partner) {
                <bdi dir="ltr" class="truncate">&#64;{{ partner.userName }}</bdi>
              }
              @if (typing.isAnyoneTyping(id())) {
                <span class="shrink-0 text-brand">{{
                  t(current.group ? 'chats.someone_typing' : 'chats.typing')
                }}</span>
              } @else if (current.group; as group) {
                @if (!removed()) {
                  {{ t('groups.members', { count: group.memberCount }) }}
                }
              } @else if (current.partner; as partner) {
                <app-presence-text class="shrink-0" [userId]="partner.id" />
              }
            </p>
          </div>
          @if (!removed()) {
            <a
              class="button-icon ms-auto -me-2"
              [routerLink]="['/chats', id(), 'search']"
              [appTooltip]="t('search.in_conversation')"
              [attr.aria-label]="t('search.in_conversation')"
              ><app-icon name="search"
            /></a>
          }
          @if (current.group && !removed()) {
            <a
              class="button-icon -me-2"
              [routerLink]="['/chats', id(), 'details']"
              [appTooltip]="t('group.details')"
              [attr.aria-label]="t('group.details')"
              ><app-icon name="info"
            /></a>
          }
        }
      </header>

      @if (removed()) {
        <p role="status" class="chat-note m-6 self-center text-sm">
          {{ t('group.no_longer_member') }}
        </p>
      } @else if (conversation.hasValue()) {
        <div class="relative flex min-h-0 flex-1 flex-col">
          <app-message-list
            class="min-h-0 flex-1"
            [thread]="thread()"
            [isGroup]="conversation.value().group !== null"
            (reply)="replyTo($event)"
            (edit)="edit($event)"
            (remove)="deletion.ask($event)"
            #list
          />
          @if (!list.atNewest()) {
            <button
              type="button"
              class="button-icon absolute inset-x-0 bottom-3 mx-auto size-10 rounded-full border border-line bg-surface shadow-md"
              appTooltipSide="top"
              [appTooltip]="t('messages.to_newest')"
              [attr.aria-label]="t('messages.to_newest')"
              (click)="list.returnToNewest()"
            >
              <app-icon name="down" />
            </button>
          }
        </div>
        <app-delete-message-dialog
          [thread]="thread()"
          (deleted)="list.focusMessage($event.number)"
          #deletion
        />
        @if (thread().reactionError()) {
          <app-error-message class="px-3 pb-3" [error]="thread().reactionError()" />
        }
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
    <!-- The search, next to the messages if there is enough space. -->
    <router-outlet />
  `,
  host: { class: 'group/page relative flex h-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationPage {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly chat = inject(ChatService);
  private readonly conversations = inject(ConversationStore);
  private readonly partnerReceipts = inject(PartnerReceiptStore);
  private readonly presence = inject(PresenceStore);
  private readonly threads = inject(ThreadStore);
  private readonly list = viewChild(MessageList);
  private readonly composer = viewChild(Composer);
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
    stream: ({ params: id }) => this.load(id),
  });

  /** The list is told about changes to groups, so what it knows comes first. */
  protected readonly current = computed(() => {
    if (!this.conversation.hasValue()) {
      return null;
    }
    const loaded = this.conversation.value();
    return this.conversations.find(loaded.id) ?? loaded;
  });
  protected readonly title = computed(() => {
    const current = this.current();
    return current === null ? '' : titleOf(current);
  });

  constructor() {
    const window = inject(WindowFocusService);
    const receipts = inject(ReceiptService);
    const destroyed = takeUntilDestroyed<Conversation>();

    const pageTitle = inject(PageTitleService);
    effect((onCleanup) => {
      pageTitle.name.set(this.title() || null);
      onCleanup(() => pageTitle.name.set(null));
    });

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

  protected replyTo(message: Message): void {
    this.thread().cancelEdit();
    this.thread().replyingTo.set(quote(message));
    this.composer()?.focus();
  }

  protected edit(message: Message): void {
    this.thread().startEdit(message);
    this.composer()?.focus();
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
