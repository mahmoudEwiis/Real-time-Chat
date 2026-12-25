import { DOCUMENT, DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { CREATE_HUB } from '../../../core/realtime/hub-connection';
import { LiveConnection } from '../../../core/realtime/live-connection';
import { Message, PresenceChange } from '../models/chat.models';
import { ConversationStore } from '../stores/conversation.store';
import { PresenceStore } from '../stores/presence.store';
import { ThreadStore } from '../stores/thread.store';

/** Receives what happens in the user's conversations. Runs for as long as the shell is open. */
@Injectable()
export class ChatLiveService {
  private readonly connection: LiveConnection;

  readonly interrupted;
  private readonly connections;

  constructor() {
    const threads = inject(ThreadStore);
    const conversations = inject(ConversationStore);
    const presence = inject(PresenceStore);
    const window = inject(DOCUMENT).defaultView;
    const hub = inject(CREATE_HUB)();

    hub.on('MessageSent', (message: Message) => threads.receive(message));
    hub.on('PresenceChanged', (change: PresenceChange) =>
      presence.change(change.userId, change.presence),
    );

    this.connection = new LiveConnection(hub);
    this.interrupted = this.connection.interrupted;
    this.connections = this.connection.connections;

    this.onConnected(() => {
      void conversations.refresh();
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
