import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { linkify } from '../../../shared/utils/linkify';

/** A text that somebody wrote, with links that can be opened. */
@Component({
  selector: 'app-message-text',
  template: `
    @for (part of parts(); track $index) {
      @if (part.url) {
        <a
          class="underline underline-offset-2"
          dir="ltr"
          target="_blank"
          rel="noopener noreferrer"
          [href]="part.url"
          >{{ part.text }}</a
        >
      } @else {
        <ng-container>{{ part.text }}</ng-container>
      }
    }
  `,
  host: { class: 'block whitespace-pre-wrap wrap-anywhere', dir: 'auto' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageText {
  readonly text = input.required<string>();

  protected readonly parts = computed(() => linkify(this.text()));
}
