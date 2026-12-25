import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, switchMap, timer } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { normalizeForSearch, searchSnippet } from '../../../../shared/utils/search-text';
import { shortTime } from '../../../../shared/utils/time';
import { Message } from '../../models/chat.models';
import { ChatService } from '../../services/chat.service';

/** The same limits as in the API. */
const MIN_LENGTH = 2;
const MAX_LENGTH = 100;
const TYPING_PAUSE = 300;

/** Finds messages by their text. */
@Component({
  selector: 'app-message-search',
  imports: [Avatar, ErrorMessage, Icon],
  templateUrl: './message-search.html',
  styleUrl: './message-search.css',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageSearch {
  /** What the user has typed. */
  readonly text = model('');
  /** Without it, the search covers all conversations. */
  readonly conversationId = input<string>();
  /** The user wants to see this message. */
  readonly choose = output<Message>();

  private readonly chat = inject(ChatService);
  private readonly i18n = inject(I18nService);
  private readonly user = inject(AuthStore).user;
  protected readonly maxLength = MAX_LENGTH;
  protected readonly t = this.i18n.t;

  /** Whether the user is searching, and not only could. */
  readonly active = computed(() => this.text().trim() !== '');

  // Both searches can be on the screen at the same time.
  protected readonly fieldId = computed(() =>
    this.conversationId() ? 'conversation-search' : 'message-search',
  );
  protected readonly label = computed(() =>
    this.t(this.conversationId() ? 'search.in_conversation' : 'search.label'),
  );

  private readonly query = computed(() => {
    const query = this.text().trim();
    // Counts like the API, which ignores spaces and Arabic marks.
    const length = [...normalizeForSearch(query).replace(/\s/g, '')].length;
    return length >= MIN_LENGTH ? query : undefined;
  });

  // Typing on cancels both the pause and a request that is still running.
  protected readonly results = rxResource({
    params: () => {
      const query = this.query();
      return query === undefined ? undefined : { query, conversationId: this.conversationId() };
    },
    stream: ({ params: { query, conversationId } }) =>
      timer(TYPING_PAUSE).pipe(switchMap(() => this.chat.searchMessages(query, conversationId))),
  });

  private readonly page = computed(() => (this.results.hasValue() ? this.results.value() : null));
  protected readonly hasMore = computed(() => (this.page()?.nextCursor ?? null) !== null);
  protected readonly loadingMore = signal(false);
  protected readonly moreError = signal<unknown>(null);

  protected readonly rows = computed(() => {
    const language = this.i18n.language();
    const query = this.query() ?? '';
    const everywhere = this.conversationId() === undefined;

    return this.page()?.items.map(({ message, groupName, partner }) => {
      const isOwn = message.senderId === this.user()?.id;
      return {
        message,
        /** The name of the conversation, if the results can be from different ones. */
        place: everywhere ? (groupName ?? partner?.displayName ?? '') : null,
        avatarUrl: partner?.avatarUrl ?? null,
        sender: isOwn ? this.t('replies.you') : message.senderName,
        /** Tells who wrote it, unless that is clear already. */
        prefix: !everywhere
          ? ''
          : isOwn
            ? this.t('chats.you')
            : groupName !== null
              ? `${message.senderName}:`
              : '',
        time: shortTime(message.sentAt, language),
        parts: searchSnippet(message.body, query),
      };
    });
  });

  protected readonly status = computed(() => {
    if (!this.active()) {
      return '';
    }
    if (this.query() === undefined) {
      return this.t('search.hint', { min: MIN_LENGTH });
    }
    if (this.results.isLoading()) {
      return this.t('search.searching');
    }

    const count = this.page()?.items.length;
    if (count === undefined) {
      return '';
    }
    return count === 0
      ? this.t('search.nothing')
      : this.t(this.hasMore() ? 'search.found_more' : 'search.found', { count });
  });

  protected async loadMore(): Promise<void> {
    const page = this.page();
    const query = this.query();
    if (!page?.nextCursor || query === undefined || this.loadingMore()) {
      return;
    }

    this.loadingMore.set(true);
    this.moreError.set(null);
    try {
      const next = await firstValueFrom(
        this.chat.searchMessages(query, this.conversationId(), page.nextCursor),
      );
      // The user may be looking for something else by now.
      if (this.page() === page) {
        this.results.set({ ...next, items: [...page.items, ...next.items] });
      }
    } catch (error) {
      if (this.page() === page) {
        this.moreError.set(error);
      }
    } finally {
      this.loadingMore.set(false);
    }
  }
}
