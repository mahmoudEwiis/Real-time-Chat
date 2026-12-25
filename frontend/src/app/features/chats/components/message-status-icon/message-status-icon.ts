import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { MessageStatus } from '../../stores/partner-receipt.store';

/** One tick for a sent message, two for a delivered one, and two bold ones when it was read. */
@Component({
  selector: 'app-message-status-icon',
  templateUrl: './message-status-icon.html',
  styleUrl: './message-status-icon.css',
  host: {
    class: 'inline-flex shrink-0 items-center',
    '[class.text-read]': "status() === 'read'",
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
