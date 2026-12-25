import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Attachment, previewText } from '../models/chat.models';

/** One line that tells what is in a message. */
@Component({
  selector: 'app-message-preview',
  imports: [Icon],
  template: `
    @if (attachment(); as attachment) {
      <app-icon class="[&_svg]:size-4" [name]="attachment.kind" />
    }
    <bdi class="truncate">{{ text() }}</bdi>
  `,
  host: { class: 'flex min-w-0 items-center gap-1' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessagePreview {
  readonly body = input.required<string>();
  /** The first attachment. Without a text, it describes the message. */
  readonly attachment = input.required<Attachment | null | undefined>();

  private readonly t = inject(I18nService).t;
  protected readonly text = computed(() => previewText(this.body(), this.attachment(), this.t));
}
