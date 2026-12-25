import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

export type Theme = 'system' | 'light' | 'dark';

/** Also used by the script in index.html. */
const STORAGE_KEY = 'color-scheme';

/** Keeps the chosen theme in storage and in the color-scheme meta element, which styles.css reads. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly selected = signal<Theme>(this.read());

  readonly theme = this.selected.asReadonly();

  constructor() {
    this.apply(this.selected());

    // Another tab changed the theme. The key is null when all storage was cleared.
    this.document.defaultView?.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        this.apply(this.read());
      }
    });
  }

  select(theme: Theme): void {
    this.apply(theme);

    try {
      if (theme === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, theme);
      }
    } catch {
      // Storage is blocked: the theme still applies until the page is closed.
    }
  }

  private apply(theme: Theme): void {
    this.selected.set(theme);
    this.document
      .querySelector('meta[name="color-scheme"]')
      ?.setAttribute('content', theme === 'system' ? 'light dark' : theme);
  }

  private read(): Theme {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored === 'light' || stored === 'dark' ? stored : 'system';
    } catch {
      return 'system';
    }
  }
}
