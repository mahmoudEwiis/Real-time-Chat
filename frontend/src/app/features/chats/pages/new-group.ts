import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormRoot, form, maxLength, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../core/api/error-message';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { Icon } from '../../../shared/components/icon';
import { TextField } from '../../../shared/components/text-field';
import { Tooltip } from '../../../shared/directives/tooltip';
import { focusFirstError } from '../../../shared/utils/focus-first-error';
import { UserSearch } from '../components/user-search';
import { UserProfile } from '../models/chat.models';
import { GroupService } from '../services/group.service';
import { ConversationStore } from '../stores/conversation.store';

/** A group has up to 100 members, and the user is one of them. */
const MAX_OTHERS = 99;

@Component({
  selector: 'app-new-group',
  imports: [Avatar, ErrorMessage, FormRoot, Icon, RouterLink, TextField, Tooltip, UserSearch],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="mx-auto max-w-xl p-4 outline-none sm:p-6"
      aria-labelledby="new-group"
    >
      <a
        class="button-icon -ms-2"
        routerLink="/chats/new"
        [appTooltip]="t('new_group.back')"
        [attr.aria-label]="t('new_group.back')"
        ><app-icon name="back"
      /></a>
      <h2 id="new-group" class="mb-4 text-xl font-semibold">{{ t('new_group.title') }}</h2>

      <form class="grid gap-4" aria-labelledby="new-group" [formRoot]="form">
        <app-text-field
          name="group-name"
          label="new_group.name"
          autocomplete="off"
          [prose]="true"
          [field]="form.name"
          [submitted]="submitted()"
        />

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
            [selected]="memberIds()"
            [error]="membersError()"
            (choose)="toggle($event)"
          />
        </fieldset>

        <app-error-message [error]="error()" />
        <button type="submit" class="button-primary" [disabled]="form().submitting()">
          {{ t(form().submitting() ? 'new_group.submitting' : 'new_group.submit') }}
        </button>
      </form>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewGroup {
  private readonly groups = inject(GroupService);
  private readonly conversations = inject(ConversationStore);
  private readonly router = inject(Router);
  private readonly search = viewChild.required(UserSearch);
  protected readonly t = inject(I18nService).t;

  protected readonly members = signal<readonly UserProfile[]>([]);
  protected readonly memberIds = computed(() => new Set(this.members().map(({ id }) => id)));
  protected readonly submitted = signal(false);
  protected readonly error = signal<unknown>(null);

  protected readonly membersError = computed(() => {
    if (this.members().length > MAX_OTHERS) {
      return this.t('new_group.too_many', { max: MAX_OTHERS });
    }
    return this.submitted() && this.members().length === 0 ? this.t('new_group.nobody') : null;
  });

  /** The rules match GroupRules in the API, which has the final say. */
  protected readonly form = form(
    signal({ name: '' }),
    (path) => {
      required(path.name);
      validate(path.name, ({ value }) =>
        value() !== '' && value().trim() === '' ? { kind: 'required' } : undefined,
      );
      maxLength(path.name, 100);
    },
    {
      name: 'new-group',
      submission: {
        action: async (form) => {
          this.submitted.set(true);
          this.error.set(null);
          if (this.membersError() !== null) {
            this.search().focus();
            return undefined;
          }

          try {
            const group = await firstValueFrom(
              this.groups.create(form().value().name, [...this.memberIds()]),
            );
            this.conversations.add(group);
            await this.router.navigate(['/chats', group.id]);
          } catch (error) {
            this.error.set(error);
          }
          return undefined;
        },
        onInvalid: (form) => {
          this.submitted.set(true);
          focusFirstError(form);
        },
      },
    },
  );

  protected toggle(user: UserProfile): void {
    if (this.memberIds().has(user.id)) {
      this.members.update((members) => members.filter((member) => member.id !== user.id));
    } else {
      this.members.update((members) => [...members, user]);
    }
  }

  /** The button disappears, so the focus needs a new place. */
  protected remove(member: UserProfile): void {
    this.toggle(member);
    this.search().focus();
  }
}
