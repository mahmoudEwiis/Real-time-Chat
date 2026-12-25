import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth.store';
import { Conversation, Message } from '../models/chat.models';
import { ConversationStore } from '../stores/conversation.store';
import { ChatLiveService } from './chat-live.service';
import { ChatService } from './chat.service';

/** Remembers and reports what the user has read. Provided by the shell, like the stores. */
@Injectable()
export class ReadReceiptService {
  private readonly chat = inject(ChatService);
  private readonly conversations = inject(ConversationStore);
  private readonly userId = inject(AuthStore).user()?.id;

  /** The last number that was read here, by conversation. */
  private readonly read = new Map<string, number>();
  /** The conversations whose last number has not reached the server yet. */
  private readonly unreported = new Set<string>();

  constructor() {
    inject(ChatLiveService).onConnected(() => {
      this.unreported.forEach((conversationId) => void this.report(conversationId));
    });
  }

  /** Call this whenever the user sees the newest of these messages. */
  markRead(conversation: Conversation, messages: readonly Message[]): void {
    const known = Math.max(conversation.receipt.readNumber, this.read.get(conversation.id) ?? 0);
    const last = messages.at(-1);
    // Nobody needs to know that users have read their own messages.
    if (
      last === undefined ||
      !messages.some((message) => message.number > known && message.senderId !== this.userId)
    ) {
      return;
    }

    this.read.set(conversation.id, last.number);
    this.unreported.add(conversation.id);
    this.conversations.markRead(conversation.id, last.number);
    void this.report(conversation.id);
  }

  private async report(conversationId: string): Promise<void> {
    const number = this.read.get(conversationId) ?? 0;
    try {
      await firstValueFrom(this.chat.acknowledge(conversationId, number));
      if (this.read.get(conversationId) === number) {
        this.unreported.delete(conversationId);
      }
    } catch {
      // It is sent again after the next connection. Until then, only this device knows.
    }
  }
}
