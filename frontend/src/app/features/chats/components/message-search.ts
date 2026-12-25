import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { firstValueFrom, switchMap, timer } from 'rxjs';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { Icon } from '../../../shared/components/icon';
import { normalizeForSearch, searchSnippet } from '../../../shared/utils/search-text';
import { shortTime } from '../../../shared/utils/time';
import { Message } from '../models/chat.models';
import { ChatService } from '../services/chat.service';
import { ThreadStore } from '../stores/thread.store';

/** The same limits as in the API. */
const MIN_LENGTH = 2;
const MAX_LENGTH = 100;
const TYPING_PAUSE = 300;

/** Finds messages by their text, and leads to them. */
@Component({
  selector: 'app-message-search',
  imports: [Avatar, ErrorMessage, Icon],
  template: `
    <search class="relative block">
      <label class="sr-only" [for]="fieldId()">{{ label() }}</label>
      <app-icon
        class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted [&_svg]:size-5"
        name="search"
      />
      <input
        type="search"
        dir="auto"
        class="min-h-11 w-full rounded-lg border border-line-strong bg-surface ps-10 pe-3 text-base placeholder:text-ink-muted"
        autocomplete="off"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="search"
        [id]="fieldId()"
        [attr.maxlength]="maxLength"
        [attr.data-focus]="conversationId() ? '' : null"
        [attr.aria-describedby]="fieldId() + '-status'"
        [placeholder]="label()"
        [value]="text()"
        #search
        (input)="text.set(search.value)"
      />
    </search>

    <p
      role="status"
      class="text-sm text-ink-muted"
      [class.my-2]="active()"
      [id]="fieldId() + '-status'"
    >
      {{ status() }}
    </p>
    <app-error-message [error]="results.error()" />

    @if (rows(); as rows) {
      <ul class="-mx-2">
        @for (row of rows; track row.message.id) {
          <li>
            <button
              type="button"
              class="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-start hover:bg-canvas"
              (click)="open(row.message)"
            >
              @if (row.place !== null) {
                <app-avatar class="size-11" [name]="row.place" [url]="row.avatarUrl" />
              }
              <span class="min-w-0 flex-1">
                <span class="flex items-baseline justify-between gap-2">
                  <bdi class="truncate font-medium">{{ row.place ?? row.sender }}</bdi>
                  <time
                    class="shrink-0 text-xs text-ink-muted"
                    [attr.datetime]="row.message.sentAt"
                    >{{ row.time }}</time
                  >
                </span>
                <span class="line-clamp-2 text-sm wrap-anywhere text-ink-muted">
                  @if (row.prefix) {
                    <bdi>{{ row.prefix }}</bdi>&ngsp;
                  }
                  <bdi>
                    @for (part of row.parts; track $index) {
                      @if (part.isMatch) {
                        <mark class="bg-bubble font-semibold text-ink">{{ part.text }}</mark>
                      } @else {
                        <ng-container>{{ part.text }}</ng-container>
                      }
                    }
                  </bdi>
                </span>
              </span>
            </button>
          </li>
        }
      </ul>
      @if (hasMore()) {
        <app-error-message [error]="moreError()" />
        <button
          type="button"
          class="button-secondary mt-3 w-full"
          [disabled]="loadingMore()"
          (click)="loadMore()"
        >
          {{ t('chats.more') }}
        </button>
      }
    }
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageSearch {
  /** What the user has typed. */
  readonly text = model('');
  /** Without it, the search covers all conversations. */
  readonly conversationId = input<string>();

  private readonly chat = inject(ChatService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly threads = inject(ThreadStore);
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

  protected open(message: Message): void {
    void this.threads.get(message.conversationId).goTo(message.number);
    void this.router.navigate(['/chats', message.conversationId]);
  }
}
