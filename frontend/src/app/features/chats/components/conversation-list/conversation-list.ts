import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { shortTime } from '../../../../shared/utils/time';
import { Message, titleOf } from '../../models/chat.models';
import { ChatLiveService } from '../../services/chat-live.service';
import { NoticeService } from '../../services/notice.service';
import { ConversationStore } from '../../stores/conversation.store';
import { PartnerReceiptStore } from '../../stores/partner-receipt.store';
import { ThreadStore } from '../../stores/thread.store';
import { PresenceStore } from '../../stores/presence.store';
import { TypingStore } from '../../stores/typing.store';
import { MessageSearch } from '../message-search/message-search';
import { MessagePreview } from '../message-preview/message-preview';
import { MessageStatusIcon } from '../message-status-icon/message-status-icon';

@Component({
  selector: 'app-conversation-list',
  imports: [
    Avatar,
    EmptyState,
    ErrorMessage,
    Icon,
    MessagePreview,
    MessageSearch,
    MessageStatusIcon,
    RouterLink,
    RouterLinkActive,
    Tooltip,
  ],
  templateUrl: './conversation-list.html',
  styleUrl: './conversation-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationList {
  private readonly i18n = inject(I18nService);
  private readonly user = inject(AuthStore).user;
  private readonly presence = inject(PresenceStore);
  protected readonly receipts = inject(PartnerReceiptStore);
  private readonly typing = inject(TypingStore);
  private readonly notices = inject(NoticeService);
  private readonly live = inject(ChatLiveService);
  private readonly router = inject(Router);
  private readonly threads = inject(ThreadStore);
  protected readonly store = inject(ConversationStore);
  protected readonly t = this.i18n.t;

  protected readonly rows = computed(() => {
    const conversations = this.store.conversations();
    const names = conversations?.map((conversation) => comparable(titleOf(conversation))) ?? [];
    const repeated = new Set(names.filter((name, index) => names.indexOf(name) !== index));

    return conversations?.map((conversation) => ({
      ...conversation,
      isOwn: conversation.lastMessage?.senderId === this.user()?.id,
      title: titleOf(conversation),
      /** Only set when the title is not enough to tell people apart. */
      userName: repeated.has(comparable(titleOf(conversation)))
        ? conversation.partner?.userName
        : undefined,
      notice: conversation.lastMessage && this.notices.describe(conversation.lastMessage),
      isTyping: this.typing.isAnyoneTyping(conversation.id),
      isOnline:
        conversation.partner !== null &&
        !this.live.interrupted() &&
        this.presence.of(conversation.partner.id)?.isOnline === true,
      time: conversation.lastActivityAt,
      shortTime: shortTime(conversation.lastActivityAt, this.i18n.language()),
    }));
  });

  /** Leads to a message that was found. */
  protected open({ conversationId, number }: Message): void {
    void this.threads.get(conversationId).goTo(number);
    void this.router.navigate(['/chats', conversationId]);
  }
}

/** Names that look alike are the same to people. */
function comparable(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase();
}
