import { DOCUMENT, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

const SHOW_DELAY = 300;
/** Leaves time to move the pointer onto the tooltip. */
const HIDE_DELAY = 150;
const GAP = 8;

/**
 * Shows the name of an icon on hover and keyboard focus. Only for the eyes: the control needs
 * the same accessible name, and touch screens never show a tooltip.
 */
@Directive({
  selector: '[appTooltip]',
  host: {
    '(pointerenter)': 'onPointerEnter($event)',
    '(pointerleave)': 'schedule(false)',
    '(focus)': 'onFocus()',
    '(blur)': 'hide()',
    '(click)': 'hide()',
  },
})
export class Tooltip {
  /** Empty when the name is already visible. */
  readonly text = input.required<string>({ alias: 'appTooltip' });
  /** "End" is next to the control, in the reading direction. */
  readonly side = input<'top' | 'bottom' | 'end'>('bottom', { alias: 'appTooltipSide' });

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private tooltip: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.hide());
  }

  protected onPointerEnter(event: PointerEvent): void {
    if (event.pointerType !== 'touch') {
      this.schedule(true);
    }
  }

  protected onFocus(): void {
    // A click also moves the focus, but then the name is not needed any more.
    if (this.host.matches(':focus-visible')) {
      this.show();
    }
  }

  protected schedule(visible: boolean): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => (visible ? this.show() : this.hide()),
      visible ? SHOW_DELAY : HIDE_DELAY,
    );
  }

  protected hide(): void {
    clearTimeout(this.timer);
    this.tooltip?.remove();
    this.tooltip = null;
    this.document.removeEventListener('keydown', this.onKeydown);
  }

  private show(): void {
    clearTimeout(this.timer);
    if (this.tooltip !== null || this.text() === '') {
      return;
    }

    const tooltip = this.document.createElement('div');
    tooltip.className = 'tooltip';
    tooltip.textContent = this.text();
    // Screen readers already read the name of the control.
    tooltip.ariaHidden = 'true';
    // The top layer is never cut off by a scrolling parent.
    tooltip.popover = 'manual';
    tooltip.addEventListener('pointerenter', () => clearTimeout(this.timer));
    tooltip.addEventListener('pointerleave', () => this.schedule(false));
    this.document.body.append(tooltip);
    tooltip.showPopover();
    this.tooltip = tooltip;
    this.place(tooltip);
    this.document.addEventListener('keydown', this.onKeydown);
  }

  private readonly onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      this.hide();
    }
  };

  // Not every supported browser can do this in CSS yet.
  private place(tooltip: HTMLElement): void {
    const host = this.host.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tooltip;
    const { clientWidth, clientHeight, dir } = this.document.documentElement;

    let left = host.left + (host.width - width) / 2;
    let top = host.top + (host.height - height) / 2;
    if (this.side() === 'end') {
      left = dir === 'rtl' ? host.left - width - GAP : host.right + GAP;
    } else {
      top = this.side() === 'top' ? host.top - height - GAP : host.bottom + GAP;
    }

    tooltip.style.left = `${clamp(left, clientWidth - width)}px`;
    tooltip.style.top = `${clamp(top, clientHeight - height)}px`;
  }
}

/** Keeps the tooltip inside the window. */
function clamp(position: number, max: number): number {
  return Math.max(0, Math.min(position, max));
}
