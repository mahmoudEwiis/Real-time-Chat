import { Injectable } from '@angular/core';

import { Attachment, RepliedMessage } from '../models/chat.models';

export interface StoredMessage {
  readonly conversationId: string;
  readonly clientId: string;
  readonly body: string;
  readonly replyTo: RepliedMessage | null;
  /** The server keeps them for a day before they are sent. */
  readonly attachments: readonly Attachment[];
  readonly createdAt: string;
}

interface Outbox {
  readonly userId: string;
  readonly messages: readonly StoredMessage[];
}

const STORAGE_KEY = 'unsent-messages';

/**
 * Keeps unsent messages when the page is reloaded. They stay in the tab where they were
 * written: the browser removes them with it, and other tabs do not send them too.
 */
@Injectable({ providedIn: 'root' })
export class OutboxStorageService {
  load(userId: string): readonly StoredMessage[] {
    try {
      const outbox = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Outbox | null;
      return outbox?.userId === userId
        ? // An older version of the page stored them without attachments.
          outbox.messages.map((message) => ({ ...message, attachments: message.attachments ?? [] }))
        : [];
    } catch {
      // Storage is blocked, or somebody changed the content.
      return [];
    }
  }

  save(userId: string, messages: readonly StoredMessage[]): void {
    try {
      if (messages.length === 0) {
        sessionStorage.removeItem(STORAGE_KEY);
      } else {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, messages } satisfies Outbox));
      }
    } catch {
      // Storage is blocked or full. The messages are still sent while the page is open.
    }
  }

  clear(): void {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage is blocked, so there is nothing to remove.
    }
  }
}
