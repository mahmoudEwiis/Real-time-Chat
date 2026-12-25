import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Longer than the time between two events of somebody who keeps typing. */
const VISIBLE_FOR = 5_000;

/** Who is writing a message right now. Provided by the shell, like the other stores. */
@Injectable()
export class TypingStore {
  /** The people who are typing, by conversation. */
  private readonly typing = signal<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach((timer) => clearTimeout(timer)));
  }

  isTyping(conversationId: string, userId: string): boolean {
    return this.typing().get(conversationId)?.has(userId) ?? false;
  }

  isAnyoneTyping(conversationId: string): boolean {
    return (this.typing().get(conversationId)?.size ?? 0) > 0;
  }

  start(conversationId: string, userId: string): void {
    // Nobody says that they stopped, so forget it when there is no further event.
    const key = `${conversationId}/${userId}`;
    clearTimeout(this.timers.get(key));
    this.timers.set(
      key,
      setTimeout(() => this.stop(conversationId, userId), VISIBLE_FOR),
    );

    if (!this.isTyping(conversationId, userId)) {
      this.update(conversationId, (users) => users.add(userId));
    }
  }

  stop(conversationId: string, userId: string): void {
    const key = `${conversationId}/${userId}`;
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);

    if (this.isTyping(conversationId, userId)) {
      this.update(conversationId, (users) => users.delete(userId));
    }
  }

  private update(conversationId: string, change: (users: Set<string>) => void): void {
    this.typing.update((typing) => {
      const users = new Set(typing.get(conversationId));
      change(users);
      return new Map(typing).set(conversationId, users);
    });
  }
}
