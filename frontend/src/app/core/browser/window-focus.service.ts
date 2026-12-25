import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/** Whether the user is looking at this window, and not at another tab or program. */
@Injectable({ providedIn: 'root' })
export class WindowFocusService {
  private readonly document = inject(DOCUMENT);
  private readonly state = signal(this.document.hasFocus());

  readonly focused = this.state.asReadonly();

  constructor() {
    const window = this.document.defaultView;
    window?.addEventListener('focus', () => this.state.set(true));
    window?.addEventListener('blur', () => this.state.set(false));
  }
}
