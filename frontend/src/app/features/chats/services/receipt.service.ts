import { Injectable, effect, inject, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { Conversation, Message, Receipt } from '../models/chat.models';
import { ConversationStore } from '../stores/conversation.store';
import { highest } from '../stores/partner-receipt.store';
import { ChatLiveService } from './chat-live.service';
import { ChatService } from './chat.service';

/** Tells the server what this device has received, and what the user has read. */
@Injectable()
export class ReceiptService {
  private readonly chat = inject(ChatService);
  private readonly conversations = inject(ConversationStore);
  private readonly userId = inject(AuthStore).user()?.id;

  /** How far this device is, by conversation. */
  private readonly receipts = new Map<string, Receipt>();
  /** The conversations with a request on its way. */
  private readonly reporting = new Set<string>();
  /** The conversations whose receipt has not reached the server yet. */
  private readonly unreported = new Set<string>();
  private connections = 0;

  constructor() {
    inject(ChatLiveService).onConnected(() => {
      this.connections++;
      this.unreported.forEach((conversationId) => void this.report(conversationId));
    });

    // Whatever is in the list has arrived on this device.
    effect(() => {
      const unread = this.conversations.conversations()?.filter((item) => item.unreadCount > 0);
      untracked(() => {
        for (const conversation of unread ?? []) {
          this.advance(conversation, {
            deliveredNumber: conversation.lastMessage?.number ?? 0,
            readNumber: 0,
          });
        }
      });
    });
  }

  /** Call this whenever the user sees the newest of these messages. */
  markRead(conversation: Conversation, messages: readonly Message[]): void {
    const known = Math.max(
      conversation.receipt.readNumber,
      this.receipts.get(conversation.id)?.readNumber ?? 0,
    );
    const last = messages.at(-1);
    // Nobody needs to know that users have read their own messages.
    if (
      last !== undefined &&
      messages.some((message) => message.number > known && message.senderId !== this.userId)
    ) {
      this.conversations.markRead(conversation.id, last.number);
      this.advance(conversation, { deliveredNumber: last.number, readNumber: last.number });
    }
  }

  private advance(conversation: Conversation, receipt: Receipt): void {
    const known = highest(conversation.receipt, this.receipts.get(conversation.id));
    const updated = highest(known, receipt);
    if (updated !== known) {
      this.receipts.set(conversation.id, updated);
      this.unreported.add(conversation.id);
      void this.report(conversation.id);
    }
  }

  private async report(conversationId: string): Promise<void> {
    if (this.reporting.has(conversationId)) {
      return;
    }

    this.reporting.add(conversationId);
    // A message that is read as soon as it arrives needs only one request.
    await Promise.resolve();
    while (this.unreported.has(conversationId)) {
      const receipt = this.receipts.get(conversationId)!;
      const connections = this.connections;
      try {
        await firstValueFrom(this.chat.acknowledge(conversationId, receipt));
        if (receipt === this.receipts.get(conversationId)) {
          this.unreported.delete(conversationId);
        }
      } catch {
        if (connections === this.connections) {
          // It is sent again after the next connection, or with the next message.
          break;
        }
        // There was a new connection in the meantime, so try again now.
      }
    }
    this.reporting.delete(conversationId);
  }
}
