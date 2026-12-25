import { Injectable, signal } from '@angular/core';

/** Lets a page name what it shows, when the title of its route is too general. */
@Injectable({ providedIn: 'root' })
export class PageTitleService {
  readonly name = signal<string | null>(null);
}
