import { DOCUMENT, DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { CREATE_HUB } from '../../../core/realtime/hub-connection';
import { LiveConnection } from '../../../core/realtime/live-connection';
import { Message } from '../models/chat.models';
import { ConversationStore } from '../stores/conversation.store';
import { ThreadStore } from '../stores/thread.store';

/** Receives what happens in the user's conversations. Runs for as long as the shell is open. */
@Injectable()
export class ChatLiveService {
  private readonly connection: LiveConnection;

  readonly interrupted;
  /** Changes whenever events may have been missed. */
  readonly connections;

  constructor() {
    const threads = inject(ThreadStore);
    const conversations = inject(ConversationStore);
    const window = inject(DOCUMENT).defaultView;
    const hub = inject(CREATE_HUB)();

    hub.on('MessageSent', (message: Message) => threads.receive(message));

    this.connection = new LiveConnection(hub);
    this.interrupted = this.connection.interrupted;
    this.connections = this.connection.connections;

    effect(() => {
      if (this.connections() > 0) {
        untracked(() => {
          void conversations.refresh();
          threads.resumeSending();
        });
      }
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
}
