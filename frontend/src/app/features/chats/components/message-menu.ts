import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { clamp } from '../../../shared/utils/clamp';
import { Message } from '../models/chat.models';

/** Leaves time to see that the text was copied. */
const COPIED_DELAY = 800;
const GAP = 4;

/**
 * What the user can do with a message. One menu serves the whole list. It opens below a button,
 * or where the pointer is after a right click or a long press.
 */
@Component({
  selector: 'app-message-menu',
  imports: [Icon],
  template: `
    <!-- Closed by hand, because "auto" would also close when the finger of a long press is lifted. -->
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
  host: { '(document:pointerdown)': 'onPointerDown($event)', '(window:resize)': 'close()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageMenu {
  /** The messages that are shown now. */
  readonly messages = input.required<readonly Message[] | null>();
  readonly reply = output<Message>();
  readonly edit = output<Message>();
  readonly remove = output<Message>();

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly user = inject(AuthStore).user;
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  private readonly id = signal<string | null>(null);
  private trigger: HTMLElement | null = null;
  private previousFocus: HTMLElement | null = null;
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
  /** Always the current version, because it can change while the menu is open. */
  protected readonly message = computed(() => {
    const id = this.id();
    return id === null
      ? null
      : (this.messages()?.find((item) => item.id === id && item.deletedAt === null) ?? null);
  });
  /** The id of the message that the menu is open for. */
  readonly openFor = computed(() => this.message()?.id ?? null);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    effect(() => {
      if (this.id() !== null && this.message() === null) {
        this.close();
      }
    });
  }

  /** Opens the menu below its button, or closes it again. */
  toggle(message: Message, event: Event): void {
    if (this.openFor() === message.id) {
      this.close();
      return;
    }

    this.trigger = event.currentTarget as HTMLElement;
    // Only a keyboard clicks without a pointer.
    this.open(message, this.trigger.getBoundingClientRect(), (event as MouseEvent).detail === 0);
  }

  /** Opens the menu where the pointer is. */
  openAt(message: Message, event: MouseEvent): void {
    this.trigger = null;
    this.open(message, new DOMRect(event.clientX, event.clientY), false);
  }

  close(): void {
    if (this.id() === null) {
      return;
    }

    clearTimeout(this.timer);
    const menu = this.menu().nativeElement;
    const hadFocus = menu.contains(this.document.activeElement);
    this.id.set(null);
    if (hadFocus) {
      this.previousFocus?.focus({ preventScroll: true });
    }
    menu.hidePopover();
  }

  private open(message: Message, anchor: DOMRect, focusFirst: boolean): void {
    this.close();
    this.copied.set(null);
    this.previousFocus = this.trigger ?? (this.document.activeElement as HTMLElement | null);
    this.id.set(message.id);

    // The size depends on the message.
    afterNextRender(
      () => {
        if (this.openFor() !== message.id) {
          return;
        }
        const menu = this.menu().nativeElement;
        menu.showPopover();
        this.place(menu, anchor);
        (focusFirst ? this.items()[0] : menu).focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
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

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' || event.key === 'Tab') {
      // Tab continues from where the menu was opened.
      this.close();
      if (event.key === 'Escape') {
        event.preventDefault();
      }
      return;
    }

    const items = this.items();
    const current = items.indexOf(this.document.activeElement as HTMLElement);
    const targets: Partial<Record<string, number>> = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: current <= 0 ? items.length - 1 : current - 1,
      Home: 0,
      End: items.length - 1,
    };
    const target = targets[event.key];
    if (target !== undefined) {
      event.preventDefault();
      items[target].focus();
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    // Without a target, the whole window lost the focus.
    if (event.relatedTarget !== null) {
      this.closeOutside(event.relatedTarget as Node);
    }
  }

  protected onPointerDown(event: Event): void {
    this.closeOutside(event.target as Node);
  }

  /** The button closes the menu itself. Otherwise its click would open it again. */
  private closeOutside(target: Node): void {
    if (!this.menu().nativeElement.contains(target) && !this.trigger?.contains(target)) {
      this.close();
    }
  }

  /** The pointer and the keyboard move the same highlight. */
  protected focusItem(event: Event): void {
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
  }

  private items(): HTMLElement[] {
    return [...this.menu().nativeElement.querySelectorAll<HTMLElement>('[role=menuitem]')];
  }

  // Not every supported browser can do this in CSS yet.
  private place(menu: HTMLElement, anchor: DOMRect): void {
    const { offsetWidth: width, offsetHeight: height } = menu;
    const { clientWidth, clientHeight } = this.document.documentElement;

    // Towards the side with more room.
    const isLeft = anchor.left + anchor.width / 2 < clientWidth / 2;
    const left = isLeft ? anchor.left : anchor.right - width;
    const below = anchor.bottom + GAP;
    const top = below + height <= clientHeight ? below : anchor.top - height - GAP;

    menu.style.left = `${clamp(left, clientWidth - width)}px`;
    menu.style.top = `${clamp(top, clientHeight - height)}px`;
  }
}
