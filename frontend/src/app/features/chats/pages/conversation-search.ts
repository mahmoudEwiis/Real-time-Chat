import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { MessageSearch } from '../components/message-search';
import { ThreadStore } from '../stores/thread.store';

/** Finds messages of one conversation. */
@Component({
  selector: 'app-conversation-search',
  imports: [Icon, MessageSearch, RouterLink, Tooltip],
  template: `
    <section
      data-pane
      class="min-h-full bg-surface p-4 sm:p-6"
      aria-labelledby="conversation-search-title"
    >
      <div class="mx-auto max-w-xl">
        <div class="mb-3 flex items-center gap-1">
          <a
            class="button-icon -ms-2"
            [routerLink]="['/chats', id()]"
            [appTooltip]="t('group.back')"
            [attr.aria-label]="t('group.back')"
            ><app-icon name="back"
          /></a>
          <h2 id="conversation-search-title" class="text-xl font-semibold">
            {{ t('search.in_conversation') }}
          </h2>
        </div>
        <app-message-search
          [conversationId]="id()"
          [text]="thread().searchText()"
          (textChange)="thread().searchText.set($event)"
        />
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationSearch {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly threads = inject(ThreadStore);
  protected readonly t = inject(I18nService).t;
  protected readonly thread = computed(() => this.threads.get(this.id()));
}
