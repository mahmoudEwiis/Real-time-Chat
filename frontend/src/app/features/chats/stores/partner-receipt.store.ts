import { Injectable, signal } from '@angular/core';
import { Conversation, Receipt } from '../models/chat.models';

export type MessageStatus = 'sent' | 'delivered' | 'read';

/** How far the other person of each direct conversation is. Provided by the shell, like the other stores. */
@Injectable()
export class PartnerReceiptStore {
  /** By conversation. */
  private readonly receipts = signal<ReadonlyMap<string, Receipt>>(new Map());

  /** What happened to a message of the user. */
  statusOf(conversationId: string, number: number): MessageStatus {
    const receipt = this.receipts().get(conversationId);
    if (receipt === undefined || number > receipt.deliveredNumber) {
      return 'sent';
    }
    return number > receipt.readNumber ? 'delivered' : 'read';
  }

  learn(conversations: readonly Conversation[]): void {
    for (const { id, partnerReceipt } of conversations) {
      if (partnerReceipt !== null) {
        this.advance(id, partnerReceipt);
      }
    }
  }

  /** Receipts only move forward, so it does not matter in which order they arrive. */
  advance(conversationId: string, receipt: Receipt): void {
    this.receipts.update((receipts) => {
      const known = receipts.get(conversationId);
      const updated = highest(receipt, known);
      return updated === known ? receipts : new Map(receipts).set(conversationId, updated);
    });
  }
}

/** Combines two receipts. Returns one of them when it already contains the other. */
export function highest(a: Receipt, b: Receipt | undefined): Receipt {
  if (b === undefined || contains(a, b)) {
    return a;
  }
  return contains(b, a)
    ? b
    : {
        deliveredNumber: Math.max(a.deliveredNumber, b.deliveredNumber),
        readNumber: Math.max(a.readNumber, b.readNumber),
      };
}

function contains(a: Receipt, b: Receipt): boolean {
  return a.deliveredNumber >= b.deliveredNumber && a.readNumber >= b.readNumber;
}
