import { DOCUMENT, DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { Subject } from 'rxjs';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { CREATE_HUB, LiveHub } from '../../../core/realtime/services/hub-connection';
import { LiveConnection } from '../../../core/realtime/services/live-connection';
import {
  ConversationEvent,
  Message,
  PresenceChange,
  ReceiptChange,
  Typing,
} from '../models/chat.models';
import { ConversationStore } from '../stores/conversation.store';
import { PartnerReceiptStore } from '../stores/partner-receipt.store';
import { PresenceStore } from '../stores/presence.store';
import { ThreadStore } from '../stores/thread.store';
import { TypingStore } from '../stores/typing.store';

/** How often to repeat that the user is still typing. */
const TYPING_INTERVAL = 3_000;

/** Exchanges what happens in the user's conversations. Runs for as long as the shell is open. */
@Injectable()
export class ChatLiveService {
  private readonly hub: LiveHub;
  private readonly connection: LiveConnection;
  private lastTyping: { conversationId: string; at: number } | null = null;

  /** The ids of groups whose name or members have changed, or where somebody was blocked. */
  readonly conversationChanges = new Subject<string>();
  readonly interrupted;
  private readonly connections;

  constructor() {
    const threads = inject(ThreadStore);
    const conversations = inject(ConversationStore);
    const partnerReceipts = inject(PartnerReceiptStore);
    const presence = inject(PresenceStore);
    const typing = inject(TypingStore);
    const userId = inject(AuthStore).user()?.id;
    const window = inject(DOCUMENT).defaultView;
    const hub = (this.hub = inject(CREATE_HUB)());

    hub.on('MessageSent', (message: Message) => {
      typing.stop(message.conversationId, message.senderId);
      threads.receive(message);
    });
    hub.on('MessageEdited', (message: Message) => threads.receiveChange(message));
    hub.on('MessageDeleted', (message: Message) => threads.receiveChange(message));
    hub.on('ReactionsChanged', (message: Message) => threads.receiveChange(message));
    // Both need the current state from the server. The list asks for it once, even when they coincide.
    hub.on('ConversationAdded', () => void conversations.refresh());
    hub.on('ConversationChanged', ({ conversationId }: ConversationEvent) => {
      void conversations.refresh();
      this.conversationChanges.next(conversationId);
    });
    hub.on('ConversationRemoved', ({ conversationId }: ConversationEvent) =>
      conversations.remove(conversationId),
    );
    hub.on('ReceiptChanged', (change: ReceiptChange) => {
      if (change.userId === userId) {
        conversations.applyReceipt(change.conversationId, change.receipt);
      } else {
        partnerReceipts.advance(change.conversationId, change.receipt);
      }
    });
    hub.on('PresenceChanged', (change: PresenceChange) =>
      presence.change(change.userId, change.presence),
    );

    hub.on('Typing', ({ conversationId, userId }: Typing) => typing.start(conversationId, userId));

    this.connection = new LiveConnection(hub);
    this.interrupted = this.connection.interrupted;
    this.connections = this.connection.connections;

    this.onConnected(() => {
      void conversations.refresh();
      threads.expectChanges();
      threads.resumeSending();
    });

    const online = () => {
      this.connection.retryNow();
      threads.resumeSending();
    };
    window?.addEventListener('online', online);
    inject(DestroyRef).onDestroy(() => {
      window?.removeEventListener('online', online);
      void this.connection.stop();
    });

    void this.connection.run();
  }

  /** Call this for every change of the text. The others are only told every few seconds. */
  typing(conversationId: string): void {
    const now = Date.now();
    const last = this.lastTyping;
    if (last?.conversationId === conversationId && now - last.at < TYPING_INTERVAL) {
      return;
    }

    this.lastTyping = { conversationId, at: now };
    this.hub.invoke('Typing', conversationId).catch(() => {
      // There is no connection. This is not worth repeating later.
    });
  }

  /** Call this when the message was sent, so the next one is announced at once. */
  stoppedTyping(): void {
    this.lastTyping = null;
  }

  /**
   * Runs the action after every new connection, because events were missed before it. Call this
   * while a component or service is created; it ends together with that.
   */
  onConnected(action: () => void): void {
    let seen = untracked(this.connections);

    effect(() => {
      const connections = this.connections();
      if (connections !== seen) {
        seen = connections;
        untracked(action);
      }
    });
  }
}
