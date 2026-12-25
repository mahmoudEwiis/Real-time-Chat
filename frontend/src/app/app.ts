import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  Injector,
  afterNextRender,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  constructor() {
    const document = inject(DOCUMENT);
    const injector = inject(Injector);

    // Browsers move the focus to a new page, but not when a script replaces the content.
    // Pages that only replace a part of the screen mark where the new content starts.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() =>
        afterNextRender(
          () => {
            // The last one is the innermost page.
            const target =
              [...document.querySelectorAll<HTMLElement>('[data-focus]')].at(-1) ??
              document.querySelector('main');
            // The page may have found a better place already.
            if (!target?.contains(document.activeElement)) {
              target?.focus();
            }
          },
          { injector },
        ),
      );
  }
}
