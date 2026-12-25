import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { switchMap, timer } from 'rxjs';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { UserProfile } from '../models/chat.models';
import { ChatService } from '../services/chat.service';

const MIN_LENGTH = 2;
const TYPING_PAUSE = 300;

/** Finds people by name. They are buttons, or checkboxes when several can be selected. */
@Component({
  selector: 'app-user-search',
  imports: [Avatar, ErrorMessage, NgTemplateOutlet],
  template: `
    <search>
      <label class="mb-1 block text-sm font-medium" for="user-search">{{
        t('user_search.label')
      }}</label>
      <input
        id="user-search"
        type="search"
        [attr.data-focus]="selected() === null ? '' : null"
        dir="auto"
        class="min-h-12 w-full rounded-lg border border-line-strong bg-surface px-3 text-base aria-invalid:border-danger"
        autocomplete="off"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="search"
        maxlength="50"
        aria-describedby="user-search-status"
        [attr.aria-invalid]="visibleError() !== null"
        #search
        (input)="text.set(search.value)"
        (keydown.enter)="$event.preventDefault()"
      />
    </search>

    <p
      id="user-search-status"
      role="status"
      class="my-2 min-h-5 text-sm"
      [class]="visibleError() === null ? 'text-ink-muted' : 'text-danger'"
    >
      @if (visibleError(); as error) {
        <span aria-hidden="true">&#9888;&#xFE0E; </span>{{ error }}
      } @else {
        {{ status() }}
      }
    </p>
    <app-error-message [error]="results.error()" />

    @if (results.hasValue()) {
      <ul class="mt-2">
        @for (user of results.value().items; track user.id) {
          <li>
            @if (selected(); as selected) {
              <label
                class="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-surface"
              >
                <input
                  type="checkbox"
                  class="size-5 shrink-0"
                  [checked]="selected.has(user.id) || existing().has(user.id)"
                  [disabled]="existing().has(user.id)"
                  (change)="choose.emit(user)"
                />
                <ng-container [ngTemplateOutlet]="person" [ngTemplateOutletContext]="{ user }" />
              </label>
            } @else {
              <button
                type="button"
                class="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-start hover:bg-surface"
                (click)="choose.emit(user)"
              >
                <ng-container [ngTemplateOutlet]="person" [ngTemplateOutletContext]="{ user }" />
              </button>
            }
          </li>
        }
      </ul>
    }

    <ng-template #person let-user="user">
      <app-avatar class="size-11" [name]="user.displayName" [url]="user.avatarUrl" />
      <span class="grid min-w-0 justify-items-start">
        <bdi class="max-w-full truncate font-medium">{{ user.displayName }}</bdi>
        <bdi dir="ltr" class="max-w-full truncate text-sm text-ink-muted"
          >&#64;{{ user.userName }}</bdi
        >
        @if (existing().has(user.id)) {
          <span class="text-sm text-ink-muted">{{ t('group.already_member') }}</span>
        }
      </span>
    </ng-template>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserSearch {
  /** The ids of the selected people. Without it, choosing somebody is an action and not a selection. */
  readonly selected = input<ReadonlySet<string> | null>(null);
  /** The ids of people who cannot be selected, because they are members already. */
  readonly existing = input<ReadonlySet<string>>(new Set());
  /** What is wrong with the selection. */
  readonly error = input<string | null>(null);
  /** Somebody was clicked, which can also mean that they are not selected any more. */
  readonly choose = output<UserProfile>();

  private readonly chat = inject(ChatService);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('search');
  protected readonly t = inject(I18nService).t;
  protected readonly text = signal('');

  private readonly query = computed(() => {
    const query = this.text().trim();
    return query.length >= MIN_LENGTH ? query : undefined;
  });

  /** It gives way to the results as soon as the user looks for somebody. */
  protected readonly visibleError = computed(() =>
    this.query() === undefined ? this.error() : null,
  );

  // Typing on cancels both the pause and a request that is still running.
  protected readonly results = rxResource({
    params: () => this.query(),
    stream: ({ params: query }) =>
      timer(TYPING_PAUSE).pipe(switchMap(() => this.chat.searchUsers(query))),
  });

  protected readonly status = computed(() => {
    if (this.query() === undefined) {
      return this.t('user_search.hint', { min: MIN_LENGTH });
    }
    if (this.results.isLoading()) {
      return this.t('user_search.searching');
    }
    if (!this.results.hasValue()) {
      return '';
    }

    const page = this.results.value();
    if (page.items.length === 0) {
      return this.t('user_search.nobody');
    }
    return page.nextCursor === null
      ? this.t('user_search.found', { count: page.items.length })
      : this.t('user_search.found_more', { count: page.items.length });
  });

  focus(): void {
    this.field().nativeElement.focus();
  }
}
