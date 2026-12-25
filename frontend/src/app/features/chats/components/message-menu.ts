import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Message } from '../models/chat.models';
import { MessagePopup } from './message-popup';

/** Leaves time to see that the text was copied. */
const COPIED_DELAY = 800;

/**
 * What the user can do with a message. It opens below a button, or where the pointer is after a
 * right click or a long press.
 */
@Component({
  selector: 'app-message-menu',
  imports: [Icon],
  template: `
    <div
      popover="manual"
      role="menu"
      tabindex="-1"
      class="fixed inset-auto m-0 min-w-48 rounded-2xl border border-line bg-surface p-1.5 text-ink shadow-lg outline-none"
      [attr.aria-label]="t('message_menu.label')"
      (keydown)="onKeydown($event)"
      (focusout)="onFocusOut($event)"
      (contextmenu)="$event.preventDefault()"
      #menu
    >
      @if (message(); as message) {
        <button
          type="button"
          role="menuitem"
          tabindex="-1"
          class="menu-item"
          (pointermove)="focusItem($event)"
          (click)="choose(reply, message)"
        >
          <app-icon name="reply" />{{ t('replies.reply') }}
        </button>
        @if (message.body) {
          <button
            type="button"
            role="menuitem"
            tabindex="-1"
            class="menu-item"
            (pointermove)="focusItem($event)"
            (click)="copy(message)"
          >
            <app-icon [name]="copied() ? 'check' : 'copy'" />{{ copyLabel() }}
          </button>
        }
        @if (message.senderId === userId()) {
          <button
            type="button"
            role="menuitem"
            tabindex="-1"
            class="menu-item"
            (pointermove)="focusItem($event)"
            (click)="choose(edit, message)"
          >
            <app-icon name="edit" />{{ t('edits.edit') }}
          </button>
          <hr class="mx-2 my-1.5 border-line" aria-hidden="true" />
          <button
            type="button"
            role="menuitem"
            tabindex="-1"
            class="menu-item text-danger"
            (pointermove)="focusItem($event)"
            (click)="choose(remove, message)"
          >
            <app-icon name="delete" />{{ t('deletion.delete') }}
          </button>
        }
      }
    </div>
    <p role="status" class="sr-only">{{ copied() === null ? '' : copyLabel() }}</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageMenu extends MessagePopup {
  readonly reply = output<Message>();
  readonly edit = output<Message>();
  readonly remove = output<Message>();

  private readonly user = inject(AuthStore).user;
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly t = inject(I18nService).t;
  protected readonly userId = computed(() => this.user()?.id);
  /** Null until the user has tried to copy the text. */
  protected readonly copied = signal<boolean | null>(null);
  protected readonly copyLabel = computed(() => {
    const copied = this.copied();
    return this.t(
      copied === null
        ? 'message_menu.copy'
        : copied
          ? 'message_menu.copied'
          : 'message_menu.copy_failed',
    );
  });

  constructor() {
    super();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  override close(): void {
    clearTimeout(this.timer);
    this.copied.set(null);
    super.close();
  }

  /** Emits after closing, so whoever listens can move the focus. */
  protected choose(action: { emit(message: Message): void }, message: Message): void {
    this.close();
    action.emit(message);
  }

  protected async copy(message: Message): Promise<void> {
    clearTimeout(this.timer);
    try {
      // Missing when the page is not opened over a secure connection.
      await this.document.defaultView!.navigator.clipboard.writeText(message.body);
    } catch {
      if (this.openFor() === message.id) {
        this.copied.set(false);
      }
      return;
    }

    if (this.openFor() === message.id) {
      this.copied.set(true);
      this.timer = setTimeout(() => this.close(), COPIED_DELAY);
    }
  }
}
