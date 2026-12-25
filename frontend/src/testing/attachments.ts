/** The test environment cannot show files, and does not know what is in view. Here everything is. */
export function stubAttachments(): void {
  let count = 0;
  URL.createObjectURL = () => `blob:${++count}`;
  URL.revokeObjectURL = () => undefined;
  globalThis.IntersectionObserver = class {
    constructor(private readonly callback: IntersectionObserverCallback) {}
    observe(): void {
      const entry = { isIntersecting: true } as IntersectionObserverEntry;
      this.callback([entry], this as unknown as IntersectionObserver);
    }
    disconnect(): void {
      // Nothing is observed.
    }
  } as unknown as typeof IntersectionObserver;
}
