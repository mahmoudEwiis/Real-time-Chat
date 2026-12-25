import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { EmptyState } from '../../../shared/components/empty-state';

@Component({
  selector: 'app-no-conversation',
  imports: [EmptyState, RouterLink],
  template: `
    <app-empty-state icon="chats" [text]="t('chats.choose')">
      <a class="button-primary grid place-items-center" routerLink="/chats/new">{{
        t('chats.new')
      }}</a>
    </app-empty-state>
  `,
  host: { class: 'grid h-full place-content-center' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoConversation {
  protected readonly t = inject(I18nService).t;
}
