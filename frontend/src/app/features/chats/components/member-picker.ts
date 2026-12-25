import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { UserProfile } from '../models/chat.models';
import { UserSearch } from './user-search';

/** Selects the people who become members of a group. */
@Component({
  selector: 'app-member-picker',
  imports: [Avatar, Icon, Tooltip, UserSearch],
  template: `
    <fieldset class="min-w-0">
      <legend class="mb-2 font-semibold">
        {{ t('new_group.members', { count: members().length }) }}
      </legend>
      @if (members().length > 0) {
        <ul class="mb-3 flex flex-wrap gap-2">
          @for (member of members(); track member.id) {
            <li
              class="flex max-w-full items-center gap-2 rounded-full border border-line bg-surface ps-1"
            >
              <app-avatar
                class="size-8 text-sm"
                [name]="member.displayName"
                [url]="member.avatarUrl"
              />
              <bdi class="truncate text-sm">{{ member.displayName }}</bdi>
              <button
                type="button"
                class="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink-muted hover:text-danger"
                [appTooltip]="t('new_group.remove', { name: member.displayName })"
                [attr.aria-label]="t('new_group.remove', { name: member.displayName })"
                (click)="remove(member)"
              >
                <app-icon name="close" />
              </button>
            </li>
          }
        </ul>
      }
      <app-user-search
        [selected]="ids()"
        [existing]="existing()"
        [error]="error()"
        (choose)="toggle($event)"
      />
    </fieldset>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemberPicker {
  readonly members = model.required<readonly UserProfile[]>();
  /** How many people can be selected. */
  readonly max = input.required<number>();
  /** The ids of people who are members already. */
  readonly existing = input<ReadonlySet<string>>(new Set());
  /** Whether the user has tried to continue, so it is a mistake when nobody is selected. */
  readonly submitted = input(false);

  private readonly search = viewChild.required(UserSearch);
  protected readonly t = inject(I18nService).t;
  protected readonly ids = computed(() => new Set(this.members().map(({ id }) => id)));

  protected readonly error = computed(() => {
    if (this.members().length > this.max()) {
      return this.t('new_group.too_many', { max: this.max() });
    }
    return this.submitted() && this.members().length === 0 ? this.t('new_group.nobody') : null;
  });

  readonly valid = computed(() => this.members().length > 0 && this.members().length <= this.max());

  focus(): void {
    this.search().focus();
  }

  protected toggle(user: UserProfile): void {
    this.members.update((members) =>
      this.ids().has(user.id)
        ? members.filter((member) => member.id !== user.id)
        : [...members, user],
    );
  }

  /** The button disappears, so the focus needs a new place. */
  protected remove(member: UserProfile): void {
    this.toggle(member);
    this.focus();
  }
}
