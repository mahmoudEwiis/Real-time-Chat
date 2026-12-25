import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ChatApi } from './chat.api';
import { Conversation, Message } from './chat.models';

/**
 * The user's conversations, the most recently active first. The shell provides it, so it
 * disappears when the user signs out and is never shown to the next one.
 */
@Injectable()
export class ConversationStore {
  private readonly api = inject(ChatApi);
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

  /** Loads the newest conversations. The current ones stay visible until the new list arrives. */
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
      const page = await firstValueFrom(this.api.listConversations(cursor));
      this.items.update((current) =>
        cursor === undefined
          ? keepNewer(page.items, current ?? [])
          : merge(current ?? [], page.items),
      );
      this.nextCursor.set(page.nextCursor);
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
