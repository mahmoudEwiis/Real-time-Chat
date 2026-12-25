import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { UserProfile } from '../../models/chat.models';
import { UserSearch } from '../user-search/user-search';

/** Selects the people who become members of a group. */
@Component({
  selector: 'app-member-picker',
  imports: [Avatar, Icon, Tooltip, UserSearch],
  templateUrl: './member-picker.html',
  styleUrl: './member-picker.css',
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
