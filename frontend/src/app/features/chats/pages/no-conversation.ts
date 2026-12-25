import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';

@Component({
  selector: 'app-no-conversation',
  template: `
    <p class="grid h-full place-content-center p-6 text-center text-ink-muted">
      {{ t('chats.choose') }}
    </p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoConversation {
  protected readonly t = inject(I18nService).t;
}
