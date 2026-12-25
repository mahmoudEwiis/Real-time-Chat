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
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { MemberPicker } from '../components/member-picker';
import { GROUP_MAX_MEMBERS, UserProfile } from '../models/chat.models';
import { GroupService } from '../services/group.service';

@Component({
  selector: 'app-add-members',
  imports: [ErrorMessage, Icon, MemberPicker, RouterLink, Tooltip],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="mx-auto max-w-xl p-4 outline-none sm:p-6"
      aria-labelledby="add-members"
    >
      <a
        class="button-icon -ms-2"
        [routerLink]="['/chats', id(), 'details']"
        [replaceUrl]="true"
        [appTooltip]="t('group.back_to_details')"
        [attr.aria-label]="t('group.back_to_details')"
        ><app-icon name="back"
      /></a>
      <h2 id="add-members" class="mb-4 text-xl font-semibold">{{ t('group.add') }}</h2>

      @if (current.hasValue()) {
        <form
          class="grid gap-4"
          aria-labelledby="add-members"
          (submit)="$event.preventDefault(); add()"
        >
          <app-member-picker
            [max]="max()"
            [existing]="existing()"
            [submitted]="submitted()"
            [(members)]="members"
          />
          <div class="flex items-start gap-3">
            <input
              id="share-history"
              type="checkbox"
              class="mt-0.5 size-5 shrink-0 cursor-pointer"
              aria-describedby="share-history-hint"
              [checked]="shareHistory()"
              (change)="shareHistory.set(!shareHistory())"
            />
            <div>
              <label for="share-history" class="cursor-pointer font-medium">{{
                t('group.share_history')
              }}</label>
              <p id="share-history-hint" class="text-sm text-ink-muted">
                {{ t('group.share_history_hint') }}
              </p>
            </div>
          </div>
          <app-error-message [error]="error()" />
          <button type="submit" class="button-primary" [disabled]="adding()">
            {{ t(adding() ? 'group.adding' : 'group.add') }}
          </button>
        </form>
      } @else {
        <app-error-message [error]="current.error()" />
      }
    </section>
  `,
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
