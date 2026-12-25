import { Injectable, signal } from '@angular/core';
import { Conversation, Presence } from '../models/chat.models';

interface Entry {
  readonly presence: Presence;
  /** The number of the event it came from, or 0 when it came from a response. */
  readonly event: number;
}

/** Who is online among the people the user talks to. Provided by the shell, like the other stores. */
@Injectable()
export class PresenceStore {
  private readonly entries = signal<ReadonlyMap<string, Entry>>(new Map());
  private events = 0;

  of(userId: string): Presence | undefined {
    return this.entries().get(userId)?.presence;
  }

  /** Call this before a request, and pass the result to learn() with its response. */
  beforeRequest(): number {
    return this.events;
  }

  /** Reads the presence from loaded conversations, except where an event has overtaken them. */
  learn(conversations: readonly Conversation[], requestedAt: number): void {
    this.entries.update((entries) => {
      const updated = new Map(entries);
      for (const { partner, partnerPresence } of conversations) {
        if (partner === null || (entries.get(partner.id)?.event ?? 0) > requestedAt) {
          continue;
        }
        if (partnerPresence === null) {
          updated.delete(partner.id);
        } else {
          updated.set(partner.id, { presence: partnerPresence, event: 0 });
        }
      }
      return updated;
    });
  }

  change(userId: string, presence: Presence): void {
    const event = ++this.events;
    this.entries.update((entries) => new Map(entries).set(userId, { presence, event }));
  }
}
