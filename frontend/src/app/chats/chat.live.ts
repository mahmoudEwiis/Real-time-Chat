import { DOCUMENT, DestroyRef, Injectable, inject } from '@angular/core';
import { CREATE_HUB } from '../core/realtime/hub-connection';
import { LiveConnection } from '../core/realtime/live-connection';
import { Message } from './chat.models';
import { ThreadStore } from './thread.store';

/** Receives what happens in the user's conversations. Runs for as long as the shell is open. */
@Injectable()
export class ChatLive {
  private readonly connection: LiveConnection;

  readonly interrupted;

  constructor() {
    const threads = inject(ThreadStore);
    const window = inject(DOCUMENT).defaultView;
    const hub = inject(CREATE_HUB)();

    hub.on('MessageSent', (message: Message) => threads.receive(message));

    this.connection = new LiveConnection(hub);
    this.interrupted = this.connection.interrupted;

    const online = () => this.connection.retryNow();
    window?.addEventListener('online', online);
    inject(DestroyRef).onDestroy(() => {
      window?.removeEventListener('online', online);
      void this.connection.stop();
    });

    void this.connection.run();
  }
}
