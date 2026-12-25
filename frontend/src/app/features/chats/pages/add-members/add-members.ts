import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { MemberPicker } from '../../components/member-picker/member-picker';
import { GROUP_MAX_MEMBERS, UserProfile } from '../../models/chat.models';
import { GroupService } from '../../services/group.service';

@Component({
  selector: 'app-add-members',
  imports: [ErrorMessage, Icon, MemberPicker, RouterLink, Tooltip],
  templateUrl: './add-members.html',
  styleUrl: './add-members.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddMembers {
  /** The group, from the address. */
  readonly id = input.required<string>();

  private readonly groups = inject(GroupService);
  private readonly router = inject(Router);
  private readonly picker = viewChild.required(MemberPicker);
  protected readonly t = inject(I18nService).t;

  protected readonly current = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.groups.listMembers(id),
  });
  protected readonly existing = computed(
    () => new Set(this.current.hasValue() ? this.current.value().map(({ user }) => user.id) : []),
  );
  protected readonly max = computed(() => GROUP_MAX_MEMBERS - this.existing().size);

  protected readonly members = signal<readonly UserProfile[]>([]);
  /** Off at first, so nothing is shared by accident. */
  protected readonly shareHistory = signal(false);
  protected readonly submitted = signal(false);
  protected readonly adding = signal(false);
  protected readonly error = signal<unknown>(null);

  protected async add(): Promise<void> {
    this.submitted.set(true);
    this.error.set(null);
    if (!this.picker().valid()) {
      this.picker().focus();
      return;
    }

    this.adding.set(true);
    try {
      const memberIds = this.members().map(({ id }) => id);
      await firstValueFrom(this.groups.addMembers(this.id(), memberIds, this.shareHistory()));
      await this.router.navigate(['/chats', this.id(), 'details'], { replaceUrl: true });
    } catch (error) {
      this.error.set(error);
    } finally {
      this.adding.set(false);
    }
  }
}
