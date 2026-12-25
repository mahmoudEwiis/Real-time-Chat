import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

/** Explains why there is nothing here. What the user can do about it goes inside. */
@Component({
  selector: 'app-empty-state',
  imports: [Icon],
  template: `
    <span class="grid size-16 place-content-center rounded-full bg-bubble text-brand">
      <app-icon [name]="icon()" />
    </span>
    <p class="max-w-xs text-ink-muted">{{ text() }}</p>
    <ng-content />
  `,
  host: { class: 'grid justify-items-center gap-4 p-6 text-center' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyState {
  readonly icon = input.required<IconName>();
  readonly text = input.required<string>();
}
