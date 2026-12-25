import {
  DOCUMENT,
  Directive,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { clamp } from '../../../../shared/utils/clamp';
import { Message } from '../../models/chat.models';

const GAP = 4;

/**
 * What the menus of a message have in common. One of each kind serves the whole list. The template
 * has an element called "menu", which passes its events on and is a manual popover: "auto" would
 * also close when the finger of a long press is lifted.
 */
@Directive({
  host: { '(document:pointerdown)': 'onPointerDown($event)', '(window:resize)': 'close()' },
})
export abstract class MessagePopup {
  /** The messages that are shown now. */
  readonly messages = input.required<readonly Message[] | null>();

  protected readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  private readonly id = signal<string | null>(null);
  private trigger: HTMLElement | null = null;
  private previousFocus: HTMLElement | null = null;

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
    const isRtl = this.document.documentElement.dir === 'rtl';
    const current = items.indexOf(this.document.activeElement as HTMLElement);
    const next = (current + 1) % items.length;
    const previous = current <= 0 ? items.length - 1 : current - 1;
    const targets: Partial<Record<string, number>> = {
      ArrowDown: next,
      ArrowUp: previous,
      ArrowRight: isRtl ? previous : next,
      ArrowLeft: isRtl ? next : previous,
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
    return [...this.menu().nativeElement.querySelectorAll<HTMLElement>('[role^=menuitem]')];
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
