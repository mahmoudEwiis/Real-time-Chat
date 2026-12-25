import { computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../../core/api/models/api-error';
import { Backoff } from '../../../core/realtime/utils/backoff';
import { ChatService } from '../services/chat.service';
import { Message, ReactionChoice, RepliedMessage } from '../models/chat.models';

/** A message that the server has not confirmed yet. */
export interface OutgoingMessage {
  /** Stays the same for every attempt, so the server stores the message only once. */
  readonly clientId: string;
  readonly body: string;
  readonly replyTo: RepliedMessage | null;
  readonly createdAt: string;
  /** Null while the message is waiting or being sent. */
  readonly error: unknown;
}

/** A sent message whose text the user is changing. */
export interface MessageEdit {
  readonly message: Message;
  readonly text: string;
  readonly saving: boolean;
  readonly error: unknown;
}

interface ThreadEvents {
  sent(message: Message): void;
  changed(message: Message): void;
  unsentChanged(): void;
}

/** After a longer absence, the newest messages matter more than a complete list. */
const MAX_MISSED_PAGES = 5;

/** As long as the quotes that the API returns. */
const QUOTE_LENGTH = 200;

/** The messages of one conversation. */
export class Thread {
  private readonly items = signal<readonly Message[] | null>(null);
  private readonly olderCursor = signal<string | null>(null);
  private readonly unsent = signal<readonly OutgoingMessage[]>([]);
  private readonly pending = signal(0);
  private readonly failure = signal<{ error: unknown; retry: () => Promise<void> } | null>(null);

  private readonly offline = signal(false);
  private readonly backoff = new Backoff();
  private sending = false;
  /** The device knows every change up to this one. */
  private knownChange = 0;
  /** Whether there may be changes that it was not told about. */
  private changesMissed = false;
  private closed = false;

  // One request at a time, so a page is never merged into a list that another one is replacing.
  private loadQueue = Promise.resolve();

  /** The latest message that arrived while the page was open. */
  readonly latestReceived = signal<Message | null>(null);

  /** What the user is typing. It survives switching to another conversation. */
  readonly draft = signal('');
  /** The message that the draft answers. */
  readonly replyingTo = signal<RepliedMessage | null>(null);

  private readonly reactionFailure = signal<unknown>(null);
  /** Why the last reaction was not saved. */
  readonly reactionError = this.reactionFailure.asReadonly();

  private readonly currentEdit = signal<MessageEdit | null>(null);
  /** Separate from the draft, which is still there afterwards. */
  readonly edit = this.currentEdit.asReadonly();

  /** From the oldest to the newest, without gaps. Null until the first page has been loaded. */
  readonly messages = this.items.asReadonly();
  readonly outgoing = computed(() => {
    const confirmed = new Set(this.items()?.map((message) => message.clientId));
    return this.unsent().filter((message) => !confirmed.has(message.clientId));
  });
  readonly loading = computed(() => this.pending() > 0);
  readonly error = computed(() => this.failure()?.error ?? null);
  readonly hasOlder = computed(() => this.olderCursor() !== null);

  /** True while messages wait because the server cannot be reached. */
  readonly waiting = this.offline.asReadonly();

  constructor(
    readonly conversationId: string,
    private readonly chat: ChatService,
    private readonly events: ThreadEvents,
  ) {}

  /** Loads the newest messages. */
  refresh(): Promise<void> {
    return this.load(
      async () => {
        await this.loadNewest();
        await this.loadChanges();
      },
      () => this.refresh(),
    );
  }

  /** Loads what was missed, after the messages that are already here. */
  sync(): Promise<void> {
    return this.load(
      async () => {
        for (let page = 0; page < MAX_MISSED_PAGES && this.items() !== null; page++) {
          const after = lastNumber(this.items() ?? []);
          const missed = await firstValueFrom(
            this.chat.listMissedMessages(this.conversationId, after),
          );
          this.items.update((current) => merge(current ?? [], missed.items));
          if (missed.nextCursor === null) {
            await this.loadChanges();
            return;
          }
        }

        await this.loadNewest();
        await this.loadChanges();
      },
      () => this.sync(),
    );
  }

  loadOlder(): Promise<void> {
    return this.load(
      async () => {
        const cursor = this.olderCursor();
        if (cursor === null) {
          return;
        }

        const page = await firstValueFrom(this.chat.listMessages(this.conversationId, cursor));
        this.items.update((current) => merge(page.items, current ?? []));
        this.olderCursor.set(page.nextCursor);
      },
      () => this.loadOlder(),
    );
  }

  async retryLoad(): Promise<void> {
    await this.failure()?.retry();
  }

  async receive(message: Message): Promise<void> {
    await this.add(message);
    this.latestReceived.set(message);
  }

  /** Shows the current version of a message that is here. */
  async receiveChange(message: Message): Promise<void> {
    this.apply([message]);
    if (this.loading()) {
      // An answer that is on its way may contain the old version.
      await this.loadQueue;
      this.apply([message]);
    }
  }

  /** The next time that messages are loaded, changes to the others are loaded too. */
  expectChanges(): void {
    this.changesMissed = true;
  }

  startEdit(message: Message): void {
    this.currentEdit.set({ message, text: message.body, saving: false, error: null });
  }

  changeEdit(text: string): void {
    this.currentEdit.update((edit) => edit && { ...edit, text });
  }

  cancelEdit(): void {
    this.currentEdit.set(null);
  }

  async saveEdit(): Promise<void> {
    const edit = this.currentEdit();
    if (edit === null || edit.saving) {
      return;
    }

    const { id, body } = edit.message;
    const text = edit.text.trim();
    if (text === body) {
      this.cancelEdit();
      return;
    }

    // The user may have cancelled, or started to edit another message, before the answer arrives.
    const update = (next: MessageEdit | null) =>
      this.currentEdit.update((current) => (current?.message.id === id ? next : current));
    update({ ...edit, saving: true, error: null });
    try {
      const edited = await firstValueFrom(this.chat.editMessage(this.conversationId, id, text));
      void this.receiveChange(edited);
      this.events.changed(edited);
      update(null);
    } catch (error) {
      update({ ...edit, saving: false, error });
    }
  }

  /** Deletes a message of the user for everybody. */
  async delete(message: Message): Promise<void> {
    const deleted = await firstValueFrom(this.chat.deleteMessage(this.conversationId, message.id));
    void this.receiveChange(deleted);
    this.events.changed(deleted);
  }

  async react({ message, emoji }: ReactionChoice): Promise<void> {
    this.reactionFailure.set(null);
    try {
      const changed = await firstValueFrom(this.chat.react(this.conversationId, message.id, emoji));
      void this.receiveChange(changed);
      this.events.changed(changed);
    } catch (error) {
      this.reactionFailure.set(error);
    }
  }

  /** Sends the text, as an answer if the user has chosen a message. */
  send(body: string): void {
    this.setUnsent([
      ...this.unsent(),
      {
        clientId: crypto.randomUUID(),
        body,
        replyTo: this.replyingTo(),
        createdAt: new Date().toISOString(),
        error: null,
      },
    ]);
    this.replyingTo.set(null);
    void this.sendWaiting();
  }

  /** Continues with a message from before the page was reloaded. */
  restore(message: Omit<OutgoingMessage, 'error'>): void {
    this.setUnsent([...this.unsent(), { ...message, error: null }]);
    void this.sendWaiting();
  }

  retrySend(clientId: string): void {
    this.setSendError(clientId, null);
    void this.sendWaiting();
  }

  resumeSending(): void {
    this.backoff.wake();
  }

  discard(clientId: string): void {
    this.setUnsent(this.unsent().filter((item) => item.clientId !== clientId));
  }

  /** Stops sending. */
  close(): void {
    this.closed = true;
    this.backoff.wake();
  }

  /**
   * Sends one message at a time, so they arrive in the order they were written. Without a
   * connection they all wait. A message that the server refuses does not hold up the others.
   */
  private async sendWaiting(): Promise<void> {
    if (this.sending) {
      return;
    }

    this.sending = true;
    let message: OutgoingMessage | undefined;
    while (!this.closed && (message = this.outgoing().find((item) => item.error === null))) {
      const { clientId, body, replyTo } = message;
      try {
        const sent = await firstValueFrom(
          this.chat.sendMessage(this.conversationId, clientId, body, replyTo?.id ?? null),
        );
        this.backoff.reset();
        this.offline.set(false);
        await this.add(sent);
        this.discard(clientId);
        this.events.sent(sent);
      } catch (error) {
        if (isTemporary(error)) {
          this.offline.set(true);
          this.backoff.failed();
          await this.backoff.wait();
        } else {
          this.offline.set(false);
          this.setSendError(clientId, error);
        }
      }
    }
    this.offline.set(false);
    this.sending = false;
  }

  private async add(message: Message): Promise<void> {
    const current = this.items();
    if (current !== null && message.number <= lastNumber(current) + 1) {
      this.items.set(merge(current, [message]));
    } else if (current !== null || this.loading()) {
      // Something in between is missing, or the answer that is on its way may be too old.
      await this.sync();
    }
    // Otherwise the conversation has not been opened yet, and will be loaded then.
  }

  private setSendError(clientId: string, error: unknown): void {
    this.setUnsent(
      this.unsent().map((item) => (item.clientId === clientId ? { ...item, error } : item)),
    );
  }

  private setUnsent(messages: readonly OutgoingMessage[]): void {
    this.unsent.set(messages);
    this.events.unsentChanged();
  }

  /** Loads changes to the messages that are here, if some may have been missed. */
  private async loadChanges(): Promise<void> {
    if (!this.changesMissed) {
      return;
    }

    // Set again by an interruption that happens from now on.
    this.changesMissed = false;
    try {
      for (let page = 0; page < MAX_MISSED_PAGES; page++) {
        const oldest = this.items()?.[0];
        if (oldest === undefined) {
          return;
        }

        const changes = await firstValueFrom(
          this.chat.listChanges(this.conversationId, this.knownChange, oldest.number),
        );
        this.apply(changes.items);
        this.knownChange = changes.items.at(-1)?.changeNumber ?? this.knownChange;
        if (changes.nextCursor === null) {
          return;
        }
      }

      await this.loadNewest(true);
    } catch (error) {
      this.changesMissed = true;
      throw error;
    }
  }

  /** Replaces older versions of messages, also where they are quoted. */
  private apply(changed: readonly Message[]): void {
    const items = this.items();
    if (items === null) {
      return;
    }

    // Changes can arrive in a different order than they were made.
    const latest = new Map(changed.map((message) => [message.id, message]));
    for (const item of items) {
      if (item.changeNumber >= (latest.get(item.id)?.changeNumber ?? Infinity)) {
        latest.set(item.id, item);
      }
    }

    this.items.set(
      items.map((item) => {
        const message = latest.get(item.id) ?? item;
        const quoted = message.replyTo && latest.get(message.replyTo.id);
        return message.replyTo && quoted ? { ...message, replyTo: quote(quoted) } : message;
      }),
    );
    changed.filter((message) => message.deletedAt !== null).forEach(({ id }) => this.forget(id));
  }

  /** Stops everything that the user was doing with a message that is deleted now. */
  private forget(id: string): void {
    if (this.currentEdit()?.message.id === id) {
      this.cancelEdit();
    }
    if (this.replyingTo()?.id === id) {
      this.replyingTo.set(null);
    }
    if (this.latestReceived()?.id === id) {
      this.latestReceived.set(null);
    }
  }

  private async loadNewest(replace = false): Promise<void> {
    const page = await firstValueFrom(this.chat.listMessages(this.conversationId));
    const newest = [...page.items].reverse();
    const current = this.items();

    // Too much was missed to connect both parts, so continue from the new one.
    if (replace || current === null || (newest[0]?.number ?? 0) > lastNumber(current) + 1) {
      this.items.set(newest);
      // Later changes to these messages have higher numbers than all of them.
      this.knownChange = Math.max(0, ...newest.map((message) => message.changeNumber));
      this.changesMissed = false;
      this.olderCursor.set(page.nextCursor);
    } else {
      this.items.set(merge(current, newest));
    }
  }

  private load(task: () => Promise<void>, retry: () => Promise<void>): Promise<void> {
    this.pending.update((count) => count + 1);
    this.loadQueue = this.loadQueue.then(async () => {
      this.failure.set(null);
      try {
        await task();
      } catch (error) {
        this.failure.set({ error, retry });
      } finally {
        this.pending.update((count) => count - 1);
      }
    });
    return this.loadQueue;
  }
}

/** The message itself is fine: no connection, too many requests, or a server that is restarting. */
function isTemporary(error: unknown): boolean {
  return error instanceof ApiError && [0, 429, 502, 503, 504].includes(error.status);
}

function lastNumber(messages: readonly Message[]): number {
  return messages.at(-1)?.number ?? 0;
}

/** Quotes a message like the API does. Nothing is left of a deleted one. */
function quote({ id, number, senderId, senderName, body, deletedAt }: Message): RepliedMessage {
  return deletedAt === null
    ? // Counted in characters, so that no emoji is cut in half.
      { id, number, senderId, senderName, body: [...body].slice(0, QUOTE_LENGTH).join('') }
    : { id, number, senderId: null, senderName: null, body: null };
}

/** An answer can be older than a change that has already arrived. */
function merge(a: readonly Message[], b: readonly Message[]): readonly Message[] {
  const byNumber = new Map(a.map((message) => [message.number, message]));
  for (const message of b) {
    const known = byNumber.get(message.number);
    if (known === undefined || message.changeNumber >= known.changeNumber) {
      byNumber.set(message.number, message);
    }
  }
  return [...byNumber.values()].sort((first, second) => first.number - second.number);
}
