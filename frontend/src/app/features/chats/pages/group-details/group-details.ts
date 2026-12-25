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
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Dialog } from '../../../../shared/components/dialog/dialog';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { GroupNameForm } from '../../components/group-name-form/group-name-form';
import { GroupMember, MemberRole } from '../../models/chat.models';
import { ChatLiveService } from '../../services/chat-live.service';
import { ChatService } from '../../services/chat.service';
import { GroupService } from '../../services/group.service';
import { ConversationStore } from '../../stores/conversation.store';

/** What the dialog asks. */
type Question =
  | { readonly kind: 'manage' | 'transfer' | 'remove'; readonly member: GroupMember }
  | { readonly kind: 'leave' };

const RANKS: Readonly<Record<MemberRole, number>> = { member: 0, admin: 1, owner: 2 };

@Component({
  selector: 'app-group-details',
  imports: [Avatar, Dialog, ErrorMessage, GroupNameForm, Icon, RouterLink, Tooltip],
  templateUrl: './group-details.html',
  styleUrl: './group-details.css',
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
    live.conversationChanges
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
