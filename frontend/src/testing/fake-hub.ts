import { FactoryProvider } from '@angular/core';
import { CREATE_HUB, LiveHub } from '../app/core/realtime/services/hub-connection';

/** Stands in for the server's side of the live connection. */
export class FakeHub implements LiveHub {
  private readonly handlers = new Map<string, (...args: unknown[]) => void>();
  private close: () => void = () => undefined;
  private accept: () => void = () => undefined;

  readonly start = vi.fn(() => Promise.resolve());
  readonly stop = vi.fn(() => {
    this.close();
    return Promise.resolve();
  });

  readonly invoke = vi.fn<LiveHub['invoke']>(() => Promise.resolve());

  on(event: string, handler: (...args: never[]) => unknown): void {
    this.handlers.set(event, handler as (...args: unknown[]) => void);
  }

  onclose(callback: () => void): void {
    this.close = callback;
  }

  send(event: string, ...args: unknown[]): void {
    this.handlers.get(event)?.(...args);
  }

  /** Makes start() wait until connect() is called. */
  holdConnection(): this {
    this.start.mockImplementation(() => new Promise<void>((resolve) => (this.accept = resolve)));
    return this;
  }

  connect(): void {
    this.accept();
  }

  disconnect(): void {
    this.close();
  }
}

/** By default, a hub that never connects, for tests that are about something else. */
export function provideFakeHub(hub = new FakeHub().holdConnection()): FactoryProvider {
  return { provide: CREATE_HUB, useFactory: () => () => hub };
}
