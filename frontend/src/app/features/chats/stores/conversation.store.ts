import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ChatService } from '../services/chat.service';
import { Conversation, CursorPage, Message } from '../models/chat.models';
import { PresenceStore } from './presence.store';

/**
 * The user's conversations, the most recently active first. The shell provides it, so it
 * disappears when the user signs out and is never shown to the next one.
 */
@Injectable()
export class ConversationStore {
  private readonly chat = inject(ChatService);
  private readonly presence = inject(PresenceStore);
  private readonly items = signal<readonly Conversation[] | null>(null);
  private readonly nextCursor = signal<string | null>(null);
  private readonly pending = signal(false);
  private readonly failure = signal<unknown>(null);
  private outdated = false;

  /** Null until the list has been loaded for the first time. */
  readonly conversations = this.items.asReadonly();
  readonly loading = this.pending.asReadonly();
  readonly error = this.failure.asReadonly();
  readonly hasMore = computed(() => this.nextCursor() !== null);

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

  /** Shows a new message in the list, and moves its conversation to the top. */
  applyMessage(message: Message): void {
    const current = this.items();
    const conversation = current?.find((item) => item.id === message.conversationId);
    if (conversation === undefined) {
      // The first message of a conversation makes it appear.
      void this.refresh();
      return;
    }

    if (message.number > (conversation.lastMessage?.number ?? 0)) {
      const updated = { ...conversation, lastMessage: message, lastActivityAt: message.sentAt };
      this.items.set(merge(current ?? [], [updated]));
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
      const page = await firstValueFrom(this.chat.listConversations(cursor));
      this.presence.learn(page.items, requestedAt);
      const current = this.items() ?? [];
      const updated = keepNewer(page.items, current);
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

/** A message can arrive while the list is loading, and then the loaded list does not have it. */
function keepNewer(
  loaded: readonly Conversation[],
  current: readonly Conversation[],
): readonly Conversation[] {
  const byId = new Map(current.map((item) => [item.id, item]));
  return merge(
    [],
    loaded.map((item) => {
      const known = byId.get(item.id);
      return (known?.lastMessage?.number ?? 0) > (item.lastMessage?.number ?? 0) && known
        ? known
        : item;
    }),
  );
}
