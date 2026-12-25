import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

/** Asks something before the user continues. The browser keeps the focus inside, and returns it. */
@Component({
  selector: 'app-dialog',
  template: `
    <dialog
      class="m-auto w-[min(26rem,calc(100%-2rem))] overscroll-contain rounded-2xl border border-line bg-surface p-6 text-ink backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-[rgb(0_0_0/0.5)]"
      closedby="any"
      aria-labelledby="dialog-heading"
      #dialog
      (close)="closed.emit()"
    >
      <h1 id="dialog-heading" class="mb-3 text-lg font-semibold wrap-anywhere">{{ heading() }}</h1>
      <ng-content />
    </dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dialog {
  readonly heading = input.required<string>();
  readonly closed = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }
}
