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
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { UserProfile } from '../../models/chat.models';
import { ChatService } from '../../services/chat.service';

const MIN_LENGTH = 2;
const TYPING_PAUSE = 300;

/** Finds people by name. They are buttons, or checkboxes when several can be selected. */
@Component({
  selector: 'app-user-search',
  imports: [Avatar, ErrorMessage, NgTemplateOutlet],
  templateUrl: './user-search.html',
  styleUrl: './user-search.css',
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
