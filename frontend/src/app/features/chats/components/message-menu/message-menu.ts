import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { Message } from '../../models/chat.models';
import { MessagePopup } from '../message-popup/message-popup';

/** Leaves time to see that the text was copied. */
const COPIED_DELAY = 800;

/**
 * What the user can do with a message. It opens below a button, or where the pointer is after a
 * right click or a long press.
 */
@Component({
  selector: 'app-message-menu',
  imports: [Icon],
  templateUrl: './message-menu.html',
  styleUrl: './message-menu.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageMenu extends MessagePopup {
  /** Without this, the user cannot reply or edit. */
  readonly canWrite = input(true);
  readonly reply = output<Message>();
  readonly edit = output<Message>();
  readonly remove = output<Message>();
  readonly report = output<Message>();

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
