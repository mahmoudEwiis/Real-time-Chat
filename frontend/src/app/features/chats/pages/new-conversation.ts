import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, switchMap, timer } from 'rxjs';
import { ErrorMessage } from '../../../core/api/error-message';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { ChatService } from '../services/chat.service';
import { UserProfile } from '../models/chat.models';

const MIN_LENGTH = 2;
const TYPING_PAUSE = 300;

/** Finds the person to talk to. */
@Component({
  selector: 'app-new-conversation',
  imports: [Avatar, ErrorMessage, Icon, RouterLink, Tooltip],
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

      <search>
        <label class="mb-1 block text-sm font-medium" for="user-search">{{
          t('new_chat.search')
        }}</label>
        <input
          id="user-search"
          data-focus
          type="search"
          dir="auto"
          class="min-h-12 w-full rounded-lg border border-line-strong bg-surface px-3 text-base"
          autocomplete="off"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="search"
          maxlength="50"
          aria-describedby="user-search-status"
          #search
          (input)="text.set(search.value)"
        />
      </search>

      <p id="user-search-status" role="status" class="my-2 min-h-5 text-sm text-ink-muted">
        {{ status() }}
      </p>
      <app-error-message [error]="openError() ?? results.error()" />

      @if (results.hasValue()) {
        <ul class="mt-2">
          @for (user of results.value().items; track user.id) {
            <li>
              <button
                type="button"
                class="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-start hover:bg-surface"
                (click)="open(user)"
              >
                <app-avatar class="size-11" [name]="user.displayName" [url]="user.avatarUrl" />
                <span class="grid min-w-0 justify-items-start">
                  <bdi class="max-w-full truncate font-medium">{{ user.displayName }}</bdi>
                  <bdi dir="ltr" class="max-w-full truncate text-sm text-ink-muted"
                    >&#64;{{ user.userName }}</bdi
                  >
                </span>
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewConversation {
  private readonly chat = inject(ChatService);
  private readonly router = inject(Router);
  private opening = false;
  protected readonly t = inject(I18nService).t;

  protected readonly text = signal('');
  protected readonly openError = signal<unknown>(null);

  private readonly query = computed(() => {
    const query = this.text().trim();
    return query.length >= MIN_LENGTH ? query : undefined;
  });

  // Typing on cancels both the pause and a request that is still running.
  protected readonly results = rxResource({
    params: () => this.query(),
    stream: ({ params: query }) =>
      timer(TYPING_PAUSE).pipe(switchMap(() => this.chat.searchUsers(query))),
  });

  protected readonly status = computed(() => {
    if (this.query() === undefined) {
      return this.t('new_chat.hint', { min: MIN_LENGTH });
    }
    if (this.results.isLoading()) {
      return this.t('new_chat.searching');
    }
    if (!this.results.hasValue()) {
      return '';
    }

    const page = this.results.value();
    if (page.items.length === 0) {
      return this.t('new_chat.nobody');
    }
    return page.nextCursor === null
      ? this.t('new_chat.found', { count: page.items.length })
      : this.t('new_chat.found_more', { count: page.items.length });
  });

  protected async open(user: UserProfile): Promise<void> {
    if (this.opening) {
      return;
    }

    this.opening = true;
    this.openError.set(null);
    try {
      const conversation = await firstValueFrom(this.chat.openDirect(user.id));
      await this.router.navigate(['/chats', conversation.id]);
    } catch (error) {
      this.openError.set(error);
    } finally {
      this.opening = false;
    }
  }
}
