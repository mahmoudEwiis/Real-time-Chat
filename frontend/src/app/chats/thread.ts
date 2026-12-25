import { computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ChatApi } from './chat.api';
import { Message } from './chat.models';

/** A message that the server has not confirmed yet. */
export interface OutgoingMessage {
  /** Stays the same for every attempt, so the server stores the message only once. */
  readonly clientId: string;
  readonly body: string;
  readonly createdAt: string;
  /** Null while the message is waiting or being sent. */
  readonly error: unknown;
}

/** The messages of one conversation. */
export class Thread {
  private readonly items = signal<readonly Message[] | null>(null);
  private readonly olderCursor = signal<string | null>(null);
  private readonly unsent = signal<readonly OutgoingMessage[]>([]);
  private readonly pending = signal(0);
  private readonly failure = signal<{ error: unknown; retry: () => Promise<void> } | null>(null);

  // Each queue does one thing at a time: messages arrive in the order they were written,
  // and pages are never merged into a list that another request is replacing.
  private loadQueue = Promise.resolve();
  private sendQueue = Promise.resolve();

  /** The latest message that arrived while the page was open. */
  readonly latestReceived = signal<Message | null>(null);

  /** What the user is typing. It survives switching to another conversation. */
  readonly draft = signal('');

  /** From the oldest to the newest, without gaps. Null until the first page has been loaded. */
  readonly messages = this.items.asReadonly();
  readonly outgoing = computed(() => {
    const confirmed = new Set(this.items()?.map((message) => message.clientId));
    return this.unsent().filter((message) => !confirmed.has(message.clientId));
  });
  readonly loading = computed(() => this.pending() > 0);
  readonly error = computed(() => this.failure()?.error ?? null);
  readonly hasOlder = computed(() => this.olderCursor() !== null);

  constructor(
    private readonly conversationId: string,
    private readonly api: ChatApi,
    private readonly onSent: (message: Message) => void,
  ) {}

  /** Loads the newest messages. */
  refresh(): Promise<void> {
    return this.load(
      async () => {
        const page = await firstValueFrom(this.api.listMessages(this.conversationId));
        const newest = [...page.items].reverse();
        const current = this.items();

        // Too much was missed to connect both parts, so continue from the new one.
        if (current === null || (newest[0]?.number ?? 0) > lastNumber(current) + 1) {
          this.items.set(newest);
          this.olderCursor.set(page.nextCursor);
        } else {
          this.items.set(merge(current, newest));
        }
      },
      () => this.refresh(),
    );
  }

  loadOlder(): Promise<void> {
    return this.load(
      async () => {
        const cursor = this.olderCursor();
        if (cursor === null) {
          return;
        }

        const page = await firstValueFrom(this.api.listMessages(this.conversationId, cursor));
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

  send(body: string): Promise<void> {
    const message: OutgoingMessage = {
      clientId: crypto.randomUUID(),
      body,
      createdAt: new Date().toISOString(),
      error: null,
    };
    this.unsent.update((messages) => [...messages, message]);
    return this.enqueue(message);
  }

  async retrySend(clientId: string): Promise<void> {
    const message = this.unsent().find((item) => item.clientId === clientId);
    if (message !== undefined && message.error !== null) {
      this.setSendError(clientId, null);
      await this.enqueue(message);
    }
  }

  discard(clientId: string): void {
    this.unsent.update((messages) => messages.filter((item) => item.clientId !== clientId));
  }

  private enqueue({ clientId, body }: OutgoingMessage): Promise<void> {
    this.sendQueue = this.sendQueue.then(async () => {
      try {
        const sent = await firstValueFrom(
          this.api.sendMessage(this.conversationId, clientId, body),
        );
        await this.add(sent);
        this.discard(clientId);
        this.onSent(sent);
      } catch (error) {
        this.setSendError(clientId, error);
      }
    });
    return this.sendQueue;
  }

  private async add(message: Message): Promise<void> {
    const current = this.items();
    if (current !== null && message.number <= lastNumber(current) + 1) {
      this.items.set(merge(current, [message]));
    } else {
      // Something in between is missing.
      await this.refresh();
    }
  }

  private setSendError(clientId: string, error: unknown): void {
    this.unsent.update((messages) =>
      messages.map((item) => (item.clientId === clientId ? { ...item, error } : item)),
    );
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

function lastNumber(messages: readonly Message[]): number {
  return messages.at(-1)?.number ?? 0;
}

function merge(a: readonly Message[], b: readonly Message[]): readonly Message[] {
  const byNumber = new Map([...a, ...b].map((message) => [message.number, message]));
  return [...byNumber.values()].sort((first, second) => first.number - second.number);
}
