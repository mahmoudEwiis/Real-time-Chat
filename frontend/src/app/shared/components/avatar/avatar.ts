import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** A user's picture, or their initial without one. Decorative: always show the name next to it. */
@Component({
  selector: 'app-avatar',
  templateUrl: './avatar.html',
  styleUrl: './avatar.css',
  host: {
    class:
      'grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand font-semibold text-on-brand',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly url = input.required<string | null>();

  // Splitting by code point keeps emoji and other rare characters whole.
  protected readonly initial = computed(() => ([...this.name()][0] ?? '').toLocaleUpperCase());
}
