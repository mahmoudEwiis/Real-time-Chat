import { FactoryProvider } from '@angular/core';
import { CREATE_HUB, LiveHub } from '../app/core/realtime/hub-connection';

/** Stands in for the server's side of the live connection. */
export class FakeHub implements LiveHub {
  private readonly handlers = new Map<string, (...args: unknown[]) => void>();
  private close: () => void = () => undefined;

  readonly start = vi.fn(() => Promise.resolve());
  readonly stop = vi.fn(() => {
    this.close();
    return Promise.resolve();
  });

  on(event: string, handler: (...args: never[]) => unknown): void {
    this.handlers.set(event, handler as (...args: unknown[]) => void);
  }

  onclose(callback: () => void): void {
    this.close = callback;
  }

  send(event: string, ...args: unknown[]): void {
    this.handlers.get(event)?.(...args);
  }

  disconnect(): void {
    this.close();
  }
}

export function provideFakeHub(hub = new FakeHub()): FactoryProvider {
  return { provide: CREATE_HUB, useFactory: () => () => hub };
}
