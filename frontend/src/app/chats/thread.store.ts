import { Injectable, inject } from '@angular/core';
import { ChatApi } from './chat.api';
import { Message } from './chat.models';
import { ConversationStore } from './conversation.store';
import { Thread } from './thread';

/**
 * Keeps the opened conversations, so their messages, drafts and unsent messages are still
 * there when the user comes back. Provided by the shell, like ConversationStore.
 */
@Injectable()
export class ThreadStore {
  private readonly api = inject(ChatApi);
  private readonly conversations = inject(ConversationStore);
  private readonly threads = new Map<string, Thread>();

  /** Shows a message that was sent on any device. */
  receive(message: Message): void {
    void this.threads.get(message.conversationId)?.receive(message);
    this.conversations.applyMessage(message);
  }

  get(conversationId: string): Thread {
    let thread = this.threads.get(conversationId);
    if (thread === undefined) {
      thread = new Thread(conversationId, this.api, (message) =>
        this.conversations.applyMessage(message),
      );
      this.threads.set(conversationId, thread);
    }
    return thread;
  }
}
