import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { UserSearch } from '../components/user-search';
import { UserProfile } from '../models/chat.models';
import { ChatService } from '../services/chat.service';

/** Finds the person to talk to. */
@Component({
  selector: 'app-new-conversation',
  imports: [ErrorMessage, Icon, RouterLink, Tooltip, UserSearch],
  template: `
    <section data-pane class="mx-auto max-w-xl p-4 sm:p-6" aria-labelledby="new-conversation">
      <a
        class="button-icon -ms-2 md:hidden"
        routerLink="/chats"
        [appTooltip]="t('chats.back')"
        [attr.aria-label]="t('chats.back')"
        ><app-icon name="back"
      /></a>
      <h2 id="new-conversation" class="mb-4 text-xl font-semibold">{{ t('new_chat.title') }}</h2>
      <a
        class="mb-4 flex min-h-14 items-center gap-3 rounded-lg border border-line bg-surface px-3 font-medium text-brand hover:border-brand"
        routerLink="/chats/new-group"
        [replaceUrl]="true"
        ><app-icon name="group" />{{ t('new_group.title') }}</a
      >
      <app-user-search (choose)="open($event)" />
      <app-error-message [error]="error()" />
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewConversation {
  private readonly chat = inject(ChatService);
  private readonly router = inject(Router);
  private opening = false;
  protected readonly t = inject(I18nService).t;
  protected readonly error = signal<unknown>(null);

  protected async open(user: UserProfile): Promise<void> {
    if (this.opening) {
      return;
    }

    this.opening = true;
    this.error.set(null);
    try {
      const conversation = await firstValueFrom(this.chat.openDirect(user.id));
      await this.router.navigate(['/chats', conversation.id], { replaceUrl: true });
    } catch (error) {
      this.error.set(error);
    } finally {
      this.opening = false;
    }
  }
}
