import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, Subject, firstValueFrom, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { ChatService } from '../services/chat.service';
import { Conversation, CursorPage, Message, Receipt } from '../models/chat.models';
import { PartnerReceiptStore } from './partner-receipt.store';
import { PresenceStore } from './presence.store';

/**
 * The user's conversations, the most recently active first. The shell provides it, so it
 * disappears when the user signs out and is never shown to the next one.
 */
@Injectable()
export class ConversationStore {
  private readonly chat = inject(ChatService);
  private readonly presence = inject(PresenceStore);
  private readonly partnerReceipts = inject(PartnerReceiptStore);
  private readonly userId = inject(AuthStore).user()?.id;
  private readonly items = signal<readonly Conversation[] | null>(null);
  private readonly nextCursor = signal<string | null>(null);
  private readonly pending = signal(false);
  private readonly failure = signal<unknown>(null);
  /** Conversations that the user cannot read any more. */
  private readonly removed = signal<ReadonlySet<string>>(new Set());
  private outdated = false;

  /** The ids of conversations when the user loses them, however that is noticed. */
  readonly removals = new Subject<string>();

  /** Null until the list has been loaded for the first time. */
  readonly conversations = this.items.asReadonly();
  readonly loading = this.pending.asReadonly();
  readonly error = this.failure.asReadonly();
  readonly hasMore = computed(() => this.nextCursor() !== null);
  readonly hasUnread = computed(() => this.items()?.some((item) => item.unreadCount > 0) ?? false);

  find(id: string): Conversation | undefined {
    return this.items()?.find((item) => item.id === id);
  }

  /** Whether the user was a member of a group, and is not any more. */
  isRemoved(id: string): boolean {
    return this.removed().has(id);
  }

  remove(id: string): void {
    this.removed.update((removed) => new Set(removed).add(id));
    this.items.update((items) => items?.filter((item) => item.id !== id) ?? null);
    this.removals.next(id);
  }

  /** Loads one conversation, which may be too old to be in the list. */
  loadOne(id: string): Observable<Conversation> {
    const requestedAt = this.presence.beforeRequest();
    return this.chat.getConversation(id).pipe(
      tap((conversation) => {
        this.presence.learn([conversation], requestedAt);
        this.partnerReceipts.learn([conversation]);
        this.items.update((items) =>
          items?.some((item) => item.id === id)
            ? merge(items, keepNewer([conversation], items))
            : items,
        );
      }),
    );
  }

  /** Loads the newest conversations. The current ones stay visible. */
  refresh(): Promise<void> {
    return this.load();
  }

  async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (cursor !== null) {
      await this.load(cursor);
    }
  }

  /** Shows a conversation that the user has just started or changed. */
  add(conversation: Conversation): void {
    const current = this.items();
    if (current === null || this.pending()) {
      // An answer that is on its way may not contain it yet.
      void this.refresh();
    }
    if (current !== null) {
      this.items.set(merge(current, keepNewer([conversation], current)));
    }
  }

  /** Shows a new message in the list, and moves its conversation to the top. */
  applyMessage(message: Message): void {
    const current = this.items();
    const conversation = current?.find((item) => item.id === message.conversationId);
    if (conversation === undefined) {
      // The first message of a conversation makes it appear.
      void this.refresh();
      return;
    }

    const lastNumber = conversation.lastMessage?.number ?? 0;
    if (message.number > lastNumber) {
      const isUnread =
        message.kind === 'text' &&
        message.senderId !== this.userId &&
        message.deletedAt === null &&
        message.number > conversation.receipt.readNumber;
      const updated = {
        ...conversation,
        lastMessage: message,
        lastActivityAt: message.sentAt,
        unreadCount: conversation.unreadCount + (isUnread ? 1 : 0),
      };
      this.items.set(merge(current ?? [], [updated]));
    }
    if (message.number > lastNumber + 1) {
      // Nobody knows here whether the messages in between are unread.
      void this.refresh();
    }
  }

  /** Shows the current version when it is the newest message of its conversation. */
  applyChange(message: Message): void {
    this.items.update(
      (items) =>
        items?.map((item) =>
          item.lastMessage?.id === message.id && isNewer(message, item.lastMessage)
            ? { ...item, lastMessage: message }
            : item,
        ) ?? null,
    );

    const conversation = this.find(message.conversationId);
    if (
      message.deletedAt !== null &&
      message.senderId !== this.userId &&
      conversation !== undefined &&
      conversation.unreadCount > 0 &&
      message.number > conversation.receipt.readNumber
    ) {
      // The list may have been loaded after the deletion, so only the server knows the count.
      void this.refresh();
    }
  }

  /** The user has read everything up to this number on this device. */
  markRead(conversationId: string, readNumber: number): void {
    this.items.update(
      (items) =>
        items?.map((item) => (item.id === conversationId ? withRead(item, readNumber) : item)) ??
        null,
    );
  }

  /** The user has read something on any device, and the server has stored it. */
  applyReceipt(conversationId: string, receipt: Receipt): void {
    this.markRead(conversationId, receipt.readNumber);
    if (this.items()?.some((item) => item.id === conversationId && item.unreadCount > 0)) {
      // The rest is only an estimate, because it may contain the user's own messages.
      void this.refresh();
    }
  }

  private async load(cursor?: string): Promise<void> {
    if (this.pending()) {
      // The answer that is on its way may be older than the reason for this call.
      this.outdated ||= cursor === undefined;
      return;
    }

    this.pending.set(true);
    this.failure.set(null);
    try {
      const requestedAt = this.presence.beforeRequest();
      const known = this.items() ?? [];
      const removed = this.removed();
      const page = await firstValueFrom(this.chat.listConversations(cursor));
      this.presence.learn(page.items, requestedAt);
      this.partnerReceipts.learn(page.items);
      if (cursor === undefined) {
        // The user can have lost some of them while there was no connection.
        known.filter((item) => isMissing(item, page)).forEach((item) => this.remove(item.id));
      }

      // Whatever was removed before the request, and is there, was added again.
      const readable = page.items.filter(({ id }) => removed.has(id) || !this.isRemoved(id));
      this.removed.update(
        (ids) => new Set([...ids].filter((id) => !readable.some((item) => item.id === id))),
      );

      const current = this.items() ?? [];
      const updated = keepNewer(readable, current);
      if (cursor !== undefined) {
        this.items.set(merge(current, updated));
        this.nextCursor.set(page.nextCursor);
      } else if (reaches(page, current)) {
        // Everything below the first page is unchanged, so keep what "show more" has loaded.
        this.items.set(merge(current, updated));
      } else {
        this.items.set(updated);
        this.nextCursor.set(page.nextCursor);
      }
    } catch (error) {
      this.failure.set(error);
    } finally {
      this.pending.set(false);
    }

    if (this.outdated) {
      this.outdated = false;
      await this.load();
    }
  }
}

/** Whether a first page contains everything that happened since the current list was loaded. */
function reaches(page: CursorPage<Conversation>, current: readonly Conversation[]): boolean {
  const oldest = page.items.at(-1);
  const newestKnown = current[0];
  return (
    oldest !== undefined &&
    newestKnown !== undefined &&
    Date.parse(oldest.lastActivityAt) <= Date.parse(newestKnown.lastActivityAt)
  );
}

/**
 * Whether a first page would contain this group if the user were still a member. Direct
 * conversations never end.
 */
function isMissing(conversation: Conversation, page: CursorPage<Conversation>): boolean {
  const oldest = page.items.at(-1);
  return (
    conversation.group !== null &&
    !page.items.some((item) => item.id === conversation.id) &&
    (page.nextCursor === null ||
      (oldest !== undefined &&
        Date.parse(conversation.lastActivityAt) > Date.parse(oldest.lastActivityAt)))
  );
}

/** A conversation can move between two requests, and then it is in both pages. */
function merge(
  current: readonly Conversation[],
  added: readonly Conversation[],
): readonly Conversation[] {
  const byId = new Map([...current, ...added].map((item) => [item.id, item]));
  return [...byId.values()].sort(
    (a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt),
  );
}

/** Moves the read number forward. The remaining count is exact when everything was read. */
function withRead(conversation: Conversation, readNumber: number): Conversation {
  if (readNumber <= conversation.receipt.readNumber) {
    return conversation;
  }

  const remaining = Math.max(0, (conversation.lastMessage?.number ?? 0) - readNumber);
  return {
    ...conversation,
    receipt: {
      deliveredNumber: Math.max(conversation.receipt.deliveredNumber, readNumber),
      readNumber,
    },
    unreadCount: Math.min(conversation.unreadCount, remaining),
  };
}

/** Whether the first one is a later version of the same message. */
function isNewer(a: Message | null, b: Message | null): boolean {
  return a !== null && a.id === b?.id && a.changeNumber > b.changeNumber;
}

/** Messages can arrive or be read while the list is loading, and then the loaded list is behind. */
function keepNewer(
  loaded: readonly Conversation[],
  current: readonly Conversation[],
): readonly Conversation[] {
  const byId = new Map(current.map((item) => [item.id, item]));
  return merge(
    [],
    loaded.map((item) => {
      const known = byId.get(item.id);
      if (known === undefined) {
        return item;
      }
      return (known.lastMessage?.number ?? 0) > (item.lastMessage?.number ?? 0)
        ? // Other changes do not come with the messages, so only the loaded one has them.
          withRead(
            {
              ...known,
              group: item.group,
              isPartnerBlocked: item.isPartnerBlocked,
              canWrite: item.canWrite,
            },
            item.receipt.readNumber,
          )
        : withRead(
            isNewer(known.lastMessage, item.lastMessage)
              ? { ...item, lastMessage: known.lastMessage }
              : item,
            known.receipt.readNumber,
          );
    }),
  );
}
