import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { RepliedMessage } from '../../models/chat.models';
import { MessagePreview } from '../message-preview/message-preview';

/** The beginning of a message that somebody answers. */
@Component({
  selector: 'app-message-quote',
  imports: [MessagePreview],
  templateUrl: './message-quote.html',
  styleUrl: './message-quote.css',
  host: { class: 'block border-s-3 border-brand ps-2 text-start text-sm text-ink-muted' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageQuote {
  readonly message = input.required<RepliedMessage>();

  private readonly user = inject(AuthStore).user;
  protected readonly t = inject(I18nService).t;
  protected readonly isOwn = computed(() => this.message().senderId === this.user()?.id);
}
