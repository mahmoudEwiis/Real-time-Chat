import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';

@Component({
  selector: 'app-no-conversation',
  imports: [EmptyState, RouterLink],
  templateUrl: './no-conversation.html',
  styleUrl: './no-conversation.css',
  host: { class: 'grid h-full place-content-center' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoConversation {
  protected readonly t = inject(I18nService).t;
}
