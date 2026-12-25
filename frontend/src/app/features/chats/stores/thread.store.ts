import { DestroyRef, Injectable, inject } from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { AttachmentService } from '../services/attachment.service';
import { ChatService } from '../services/chat.service';
import { Message } from '../models/chat.models';
import { AttachmentDraft } from './attachment-draft';
import { ConversationStore } from './conversation.store';
import { OutboxStorageService } from '../services/outbox-storage.service';
import { Thread } from './thread';

/**
 * Keeps the opened conversations, so their messages, drafts and unsent messages are still
 * there when the user comes back. Provided by the shell, like ConversationStore.
 */
@Injectable()
export class ThreadStore {
  private readonly chat = inject(ChatService);
  private readonly attachments = inject(AttachmentService);
  private readonly conversations = inject(ConversationStore);
  private readonly outbox = inject(OutboxStorageService);
  private readonly userId = inject(AuthStore).user()?.id ?? '';
  private readonly threads = new Map<string, Thread>();

  constructor() {
    for (const message of this.outbox.load(this.userId)) {
      this.get(message.conversationId).restore(message);
    }

    // Somebody who is added again may not see what was here before.
    this.conversations.removals.subscribe((id) => {
      this.threads.get(id)?.close();
      this.threads.delete(id);
      this.saveUnsent();
    });

    // The shell closes when the user signs out. Then nothing they wrote may stay behind.
    inject(DestroyRef).onDestroy(() => {
      this.threads.forEach((thread) => thread.close());
      this.outbox.clear();
    });
  }

  /** Shows a message that was sent on any device. */
  receive(message: Message): void {
    void this.threads.get(message.conversationId)?.receive(message);
    this.conversations.applyMessage(message);
  }

  /** Shows that a message was edited or deleted, or got a reaction, on any device. */
  receiveChange(message: Message): void {
    void this.threads.get(message.conversationId)?.receiveChange(message);
    this.conversations.applyChange(message);
  }

  /** Call this after an interruption. Closed conversations catch up when they are opened again. */
  expectChanges(): void {
    this.threads.forEach((thread) => thread.expectChanges());
  }

  /** Sends waiting messages now, because the server can probably be reached again. */
  resumeSending(): void {
    this.threads.forEach((thread) => thread.resumeSending());
  }

  get(conversationId: string): Thread {
    let thread = this.threads.get(conversationId);
    if (thread === undefined) {
      thread = new Thread(conversationId, this.chat, new AttachmentDraft(this.attachments), {
        sent: (message) => this.conversations.applyMessage(message),
        changed: (message) => this.conversations.applyChange(message),
        unsentChanged: () => this.saveUnsent(),
      });
      this.threads.set(conversationId, thread);
    }
    return thread;
  }

  private saveUnsent(): void {
    const messages = [...this.threads].flatMap(([conversationId, thread]) =>
      thread.outgoing().map(({ clientId, body, replyTo, attachments, createdAt }) => ({
        conversationId,
        clientId,
        body,
        replyTo,
        attachments,
        createdAt,
      })),
    );
    this.outbox.save(this.userId, messages);
  }
}
