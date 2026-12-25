import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { linkify } from '../../../../shared/utils/linkify';

/** A text that somebody wrote, with links that can be opened. */
@Component({
  selector: 'app-message-text',
  templateUrl: './message-text.html',
  styleUrl: './message-text.css',
  host: { class: 'block whitespace-pre-wrap wrap-anywhere', dir: 'auto' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageText {
  readonly text = input.required<string>();

  protected readonly parts = computed(() => linkify(this.text()));
}
