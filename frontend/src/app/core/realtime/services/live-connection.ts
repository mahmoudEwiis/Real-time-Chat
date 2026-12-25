import { signal } from '@angular/core';
import { Backoff } from '../utils/backoff';
import { LiveHub } from './hub-connection';

/**
 * Keeps a connection open until it is stopped. The library's own reconnecting gives up after
 * a while and does not cover the first attempt, but a chat has to come back at any time.
 */
export class LiveConnection {
  private readonly backoff = new Backoff();
  private readonly failing = signal(false);
  private readonly started = signal(0);
  private stopped = false;
  private closed: () => void = () => undefined;

  /** True while attempts to connect fail. Short interruptions are not worth mentioning. */
  readonly interrupted = this.failing.asReadonly();
  /** How often the connection was opened. Events were missed before each time. */
  readonly connections = this.started.asReadonly();

  constructor(private readonly hub: LiveHub) {
    hub.onclose(() => this.closed());
  }

  async run(): Promise<void> {
    while (!this.stopped) {
      const closed = new Promise<void>((resolve) => (this.closed = resolve));
      try {
        await this.hub.start();
        this.backoff.reset();
        this.failing.set(false);
        this.started.update((count) => count + 1);
        await closed;
      } catch {
        this.backoff.failed();
        this.failing.set(true);
      }

      if (!this.stopped) {
        await this.backoff.wait();
      }
    }
  }

  /** Tries again without waiting, for example because the device is online again. */
  retryNow(): void {
    this.backoff.wake();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.backoff.wake();
    await this.hub.stop();
  }
}
