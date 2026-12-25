import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { MessageStatus } from '../stores/partner-receipt.store';

/** One tick for a sent message, two for a delivered one, and two bold ones when it was read. */
@Component({
  selector: 'app-message-status-icon',
  template: `
    @let label = t(LABELS[status()]);
    <svg
      viewBox="0 0 20 12"
      class="h-3 w-5"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      role="img"
      [attr.aria-label]="label"
      [attr.stroke-width]="status() === 'read' ? 2.4 : 1.4"
    >
      <title>{{ label }}</title>
      <path d="m2 6.5 3.5 3.5 7-8" />
      @if (status() !== 'sent') {
        <path d="m9.5 9 1 1 7-8" />
      }
    </svg>
  `,
  host: {
    class: 'inline-flex shrink-0 items-center',
    '[class.text-brand]': "status() === 'read'",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageStatusIcon {
  readonly status = input.required<MessageStatus>();

  protected readonly t = inject(I18nService).t;
  protected readonly LABELS = {
    sent: 'messages.sent',
    delivered: 'messages.delivered',
    read: 'messages.read',
  } as const;
}
