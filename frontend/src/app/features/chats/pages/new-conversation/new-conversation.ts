import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { UserSearch } from '../../components/user-search/user-search';
import { UserProfile } from '../../models/chat.models';
import { ChatService } from '../../services/chat.service';

/** Finds the person to talk to. */
@Component({
  selector: 'app-new-conversation',
  imports: [ErrorMessage, Icon, RouterLink, Tooltip, UserSearch],
  templateUrl: './new-conversation.html',
  styleUrl: './new-conversation.css',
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
