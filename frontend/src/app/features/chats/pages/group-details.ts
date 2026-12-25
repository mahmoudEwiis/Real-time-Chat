import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  combineLatest,
  filter,
  firstValueFrom,
  startWith,
  switchMap,
} from 'rxjs';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../shared/components/avatar';
import { Dialog } from '../../../shared/components/dialog';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { GroupNameForm } from '../components/group-name-form';
import { GroupMember, MemberRole } from '../models/chat.models';
import { ChatLiveService } from '../services/chat-live.service';
import { ChatService } from '../services/chat.service';
import { GroupService } from '../services/group.service';
import { ConversationStore } from '../stores/conversation.store';

/** What the dialog asks. */
type Question =
  | { readonly kind: 'manage' | 'transfer' | 'remove'; readonly member: GroupMember }
  | { readonly kind: 'leave' };

const RANKS: Readonly<Record<MemberRole, number>> = { member: 0, admin: 1, owner: 2 };

@Component({
  selector: 'app-group-details',
  imports: [Avatar, Dialog, ErrorMessage, GroupNameForm, Icon, RouterLink, Tooltip],
  template: `
    <section
      data-pane
      data-focus
      tabindex="-1"
      class="mx-auto max-w-xl p-4 outline-none sm:p-6"
      aria-labelledby="group-details"
    >
      <a
        class="button-icon -ms-2"
        [routerLink]="['/chats', id()]"
        [appTooltip]="t('group.back')"
        [attr.aria-label]="t('group.back')"
        ><app-icon name="back"
      /></a>
      <h2 id="group-details" class="mb-4 text-xl font-semibold">{{ t('group.details') }}</h2>

      @if (conversations.isRemoved(id())) {
        <p role="status">{{ t('group.no_longer_member') }}</p>
      } @else {
        <app-error-message [error]="loaded.error() ?? membersError()" />
        @if (group(); as group) {
          @if (group.role === 'member') {
            <div class="mb-6 flex items-center gap-4">
              <app-avatar class="size-14 text-xl" [name]="group.name" [url]="null" />
              <bdi class="text-lg font-semibold wrap-anywhere">{{ group.name }}</bdi>
            </div>
          } @else {
            <app-group-name-form class="mb-6" [conversation]="conversation()!" />
          }

          <div class="mb-2 flex items-center justify-between gap-3">
            <h3 class="font-semibold outline-none" tabindex="-1" #heading>
              {{ t('new_group.members', { count: group.memberCount }) }}
            </h3>
            @if (group.role !== 'member') {
              <a
                class="button-icon -me-2"
                [routerLink]="['/chats', id(), 'add-members']"
                [replaceUrl]="true"
                [appTooltip]="t('group.add')"
                [attr.aria-label]="t('group.add')"
                ><app-icon name="add-member"
              /></a>
            }
          </div>
          <ul class="mb-6">
            @for (member of members(); track member.user.id) {
              <li class="flex min-h-16 items-center gap-3">
                <app-avatar
                  class="size-11"
                  [name]="member.user.displayName"
                  [url]="member.user.avatarUrl"
                />
                <span class="grid min-w-0 flex-1 justify-items-start">
                  <span class="flex max-w-full gap-1 font-medium">
                    <bdi class="truncate">{{ member.user.displayName }}</bdi>
                    @if (member.user.id === userId()) {
                      <span class="shrink-0 text-ink-muted">({{ t('group.you') }})</span>
                    }
                  </span>
                  <bdi dir="ltr" class="max-w-full truncate text-sm text-ink-muted"
                    >&#64;{{ member.user.userName }}</bdi
                  >
                </span>
                @if (member.role !== 'member') {
                  <span class="shrink-0 rounded-full bg-bubble px-2.5 py-0.5 text-sm">{{
                    t(member.role === 'owner' ? 'group.owner' : 'group.admin')
                  }}</span>
                }
                @if (canRemove(member)) {
                  <button
                    type="button"
                    class="button-icon -me-2"
                    [appTooltip]="t('group.manage', { name: member.user.displayName })"
                    [attr.aria-label]="t('group.manage', { name: member.user.displayName })"
                    (click)="ask({ kind: 'manage', member })"
                  >
                    <app-icon name="more" />
                  </button>
                }
              </li>
            }
          </ul>

          <button
            type="button"
            class="button-secondary text-danger hover:border-danger hover:text-danger"
            (click)="ask({ kind: 'leave' })"
          >
            {{ t('group.leave') }}
          </button>
        }
      }

      <app-dialog [heading]="dialogHeading()" (closed)="onClosed()">
        <div class="grid gap-3">
          @switch (question()?.kind) {
            @case ('manage') {
              @if (group()?.role === 'owner') {
                <button
                  type="button"
                  class="button-secondary"
                  [disabled]="busy()"
                  (click)="toggleAdmin()"
                >
                  {{ t(subject()?.role === 'admin' ? 'group.remove_admin' : 'group.make_admin') }}
                </button>
                <button
                  type="button"
                  class="button-secondary"
                  [disabled]="busy()"
                  (click)="continueWith('transfer')"
                >
                  {{ t('group.make_owner') }}
                </button>
              }
              <button
                type="button"
                class="button-secondary text-danger hover:border-danger hover:text-danger"
                [disabled]="busy()"
                (click)="continueWith('remove')"
              >
                {{ t('group.remove') }}
              </button>
            }
            @case ('transfer') {
              <p>{{ t('group.make_owner_text', { name: subject()!.user.displayName }) }}</p>
              <button type="button" class="button-primary" [disabled]="busy()" (click)="transfer()">
                {{ t('group.make_owner') }}
              </button>
            }
            @case ('remove') {
              <p>{{ t('group.remove_text', { name: subject()!.user.displayName }) }}</p>
              <button type="button" class="button-primary" [disabled]="busy()" (click)="remove()">
                {{ t('group.remove') }}
              </button>
            }
            @case ('leave') {
              @if (mustTransfer()) {
                <p>{{ t('group.leave_owner') }}</p>
              } @else {
                <p>{{ t(group()?.memberCount === 1 ? 'group.leave_last' : 'group.leave_text') }}</p>
                <button type="button" class="button-primary" [disabled]="busy()" (click)="leave()">
                  {{ t('group.leave') }}
                </button>
              }
            }
          }
          <app-error-message [error]="error()" />
          <button type="button" class="button-secondary" #cancel (click)="dialog().close()">
            {{ t('group.cancel') }}
          </button>
        </div>
      </app-dialog>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupDetails {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly chat = inject(ChatService);
  private readonly groups = inject(GroupService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly user = inject(AuthStore).user;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly cancel = viewChild.required<ElementRef<HTMLElement>>('cancel');
  private readonly reload = new Subject<void>();
  protected readonly dialog = viewChild.required(Dialog);
  protected readonly conversations = inject(ConversationStore);
  protected readonly t = inject(I18nService).t;
  protected readonly userId = computed(() => this.user()?.id);

  protected readonly loaded = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.chat.getConversation(id),
  });
  /** The list is told about changes, so what it knows comes first. */
  protected readonly conversation = computed(
    () =>
      this.conversations.find(this.id()) ?? (this.loaded.hasValue() ? this.loaded.value() : null),
  );
  protected readonly group = computed(() => this.conversation()?.group ?? null);

  protected readonly members = signal<readonly GroupMember[]>([]);
  protected readonly membersError = signal<unknown>(null);

  protected readonly question = signal<Question | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);
  protected readonly subject = computed(() => {
    const question = this.question();
    return question === null || question.kind === 'leave' ? null : question.member;
  });
  protected readonly dialogHeading = computed(
    () => this.subject()?.user.displayName ?? this.t('group.leave'),
  );
  /** A group with other members always needs an owner. */
  protected readonly mustTransfer = computed(() => {
    const group = this.group();
    return group?.role === 'owner' && group.memberCount > 1;
  });

  constructor() {
    const live = inject(ChatLiveService);
    live.onConnected(() => this.reload.next());
    live.groupChanges
      .pipe(
        filter((id) => id === this.id()),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.reload.next());

    // The current members stay visible, and a newer request replaces one that is still running.
    combineLatest([toObservable(this.id), this.reload.pipe(startWith(undefined))])
      .pipe(
        switchMap(([id]) => this.loadMembers(id)),
        takeUntilDestroyed(),
      )
      .subscribe((members) => {
        this.membersError.set(null);
        this.showMembers(members);
      });
  }

  /** The API has the same rule: it takes a higher role than the other one has. */
  protected canRemove(member: GroupMember): boolean {
    const role = this.group()?.role ?? 'member';
    return role !== 'member' && RANKS[role] > RANKS[member.role];
  }

  protected ask(question: Question): void {
    this.error.set(null);
    this.question.set(question);
    this.dialog().open();
    this.focusCancel();
  }

  /** Asks for a confirmation in the same dialog. */
  protected continueWith(kind: 'transfer' | 'remove'): void {
    this.question.set({ kind, member: this.subject()! });
    // The button that was pressed disappears.
    this.focusCancel();
  }

  protected toggleAdmin(): Promise<void> {
    const { user, role } = this.subject()!;
    return this.run(
      this.groups.changeRole(this.id(), user.id, role === 'admin' ? 'member' : 'admin'),
    );
  }

  protected transfer(): Promise<void> {
    return this.run(this.groups.transferOwnership(this.id(), this.subject()!.user.id));
  }

  protected remove(): Promise<void> {
    return this.run(this.groups.removeMember(this.id(), this.subject()!.user.id));
  }

  protected leave(): Promise<void> {
    const id = this.id();
    return this.run(this.groups.leave(id), async () => {
      await this.router.navigateByUrl('/chats', { replaceUrl: true });
      this.conversations.remove(id);
    });
  }

  protected onClosed(): void {
    this.question.set(null);
  }

  /** The safe choice, so pressing Enter twice changes nothing. */
  private focusCancel(): void {
    this.cancel().nativeElement.focus();
  }

  private async run(request: Observable<void>, done?: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(request);
      this.dialog().close();
      if (done === undefined) {
        // The live connection may be interrupted, so do not wait for its event.
        this.reload.next();
        void this.conversations.refresh();
      } else {
        await done();
      }
    } catch (error) {
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }

  private showMembers(members: readonly GroupMember[]): void {
    const focused = document.activeElement;
    this.members.set(members);
    // The focused button disappears when its member does, or cannot be managed any more.
    afterNextRender(
      () => {
        if (focused?.isConnected === false) {
          this.heading()?.nativeElement.focus();
        }
      },
      { injector: this.injector },
    );
  }

  private loadMembers(id: string): Observable<readonly GroupMember[]> {
    return this.groups.listMembers(id).pipe(
      catchError((error: unknown) => {
        this.membersError.set(error);
        return EMPTY;
      }),
    );
  }
}
