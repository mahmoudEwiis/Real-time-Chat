const FIRST_DELAY = 1_000;
const MAX_DELAY = 30_000;

/** Waits longer after every failure, so a server in trouble is not flooded with attempts. */
export class Backoff {
  private failures = 0;
  private skip: () => void = () => undefined;

  reset(): void {
    this.failures = 0;
  }

  failed(): void {
    this.failures++;
  }

  /** Resolves when it is time for the next attempt. */
  async wait(): Promise<void> {
    const longest = Math.min(FIRST_DELAY * 2 ** this.failures, MAX_DELAY);
    // After a restart of the server, the clients should not all return at the same moment.
    const delay = longest * (0.5 + Math.random() / 2);

    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, delay);
      this.skip = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  /** Ends the current wait. */
  wake(): void {
    this.skip();
  }
}
