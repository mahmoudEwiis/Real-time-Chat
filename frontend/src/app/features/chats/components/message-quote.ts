import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { RepliedMessage } from '../models/chat.models';
import { MessagePreview } from './message-preview';

/** The beginning of a message that somebody answers. */
@Component({
  selector: 'app-message-quote',
  imports: [MessagePreview],
  template: `
    @if (message().senderId) {
      <span class="block truncate font-semibold text-brand">
        @if (isOwn()) {
          {{ t('replies.you') }}
        } @else {
          <bdi>{{ message().senderName }}</bdi>
        }
      </span>
      @if (message().attachment; as attachment) {
        <app-message-preview [body]="message().body ?? ''" [attachment]="attachment" />
      } @else {
        <span dir="auto" class="line-clamp-2 wrap-anywhere">{{ message().body }}</span>
      }
    } @else {
      <span class="italic">{{ t('replies.hidden') }}</span>
    }
  `,
  host: { class: 'block border-s-3 border-brand ps-2 text-start text-sm text-ink-muted' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageQuote {
  readonly message = input.required<RepliedMessage>();

  private readonly user = inject(AuthStore).user;
  protected readonly t = inject(I18nService).t;
  protected readonly isOwn = computed(() => this.message().senderId === this.user()?.id);
}
