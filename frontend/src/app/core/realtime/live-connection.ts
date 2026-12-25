import { signal } from '@angular/core';
import { LiveHub } from './hub-connection';

const FIRST_DELAY = 1_000;
const MAX_DELAY = 30_000;

/**
 * Keeps a connection open until it is stopped. The library's own reconnecting gives up after
 * a while and does not cover the first attempt, but a chat has to come back at any time.
 */
export class LiveConnection {
  private readonly failing = signal(false);
  private stopped = false;
  private closed: () => void = () => undefined;
  private wake: () => void = () => undefined;

  /** True while attempts to connect fail. Short interruptions are not worth mentioning. */
  readonly interrupted = this.failing.asReadonly();

  constructor(private readonly hub: LiveHub) {
    hub.onclose(() => this.closed());
  }

  async run(): Promise<void> {
    let failures = 0;

    while (!this.stopped) {
      const closed = new Promise<void>((resolve) => (this.closed = resolve));
      try {
        await this.hub.start();
        failures = 0;
        this.failing.set(false);
        await closed;
      } catch {
        failures++;
        this.failing.set(true);
      }

      if (!this.stopped) {
        await this.pause(Math.min(FIRST_DELAY * 2 ** failures, MAX_DELAY));
      }
    }
  }

  /** Tries again without waiting, for example because the device is online again. */
  retryNow(): void {
    this.wake();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.wake();
    await this.hub.stop();
  }

  private async pause(longest: number): Promise<void> {
    // After a restart of the server, the clients should not all return at the same moment.
    const delay = longest * (0.5 + Math.random() / 2);

    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, delay);
      this.wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }
}
