import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { Attachment, Message } from '../models/chat.models';
import { AttachmentService } from '../services/attachment.service';
import { AttachmentImage } from './attachment-image';

/** Shows the photos of a message on the whole screen, one at a time. */
@Component({
  selector: 'app-photo-viewer',
  imports: [AttachmentImage, ErrorMessage, Icon, Tooltip],
  template: `
    <dialog
      class="m-0 size-full max-h-none max-w-none overscroll-contain bg-canvas text-ink"
      [attr.aria-label]="t('attachments.photo')"
      #dialog
      (close)="selected.set(null)"
    >
      @if (photo(); as photo) {
        <div class="flex h-full flex-col">
          <div class="flex items-center gap-1 p-2">
            <button
              type="button"
              class="button-icon"
              [appTooltip]="t('attachments.close')"
              [attr.aria-label]="t('attachments.close')"
              (click)="dialog.close()"
            >
              <app-icon name="close" />
            </button>
            <p class="flex min-w-0 flex-1 justify-center gap-2 text-sm" aria-live="polite">
              <bdi class="truncate">{{ photo.fileName }}</bdi>
              @if (photos().length > 1) {
                <bdi class="shrink-0 text-ink-muted">{{ index() + 1 }} / {{ photos().length }}</bdi>
              }
            </p>
            <button
              type="button"
              class="button-icon aria-disabled:cursor-progress"
              [appTooltip]="t('attachments.download')"
              [attr.aria-label]="t('attachments.download')"
              [attr.aria-disabled]="busy()"
              (click)="download(photo)"
            >
              <app-icon name="download" />
            </button>
          </div>
          <app-error-message class="px-3" [error]="error()" />
          <div class="relative min-h-0 flex-1 p-2">
            <app-attachment-image class="size-full" fit="contain" [attachment]="photo" />
            @if (photos().length > 1) {
              <button
                type="button"
                class="button-icon absolute start-3 top-1/2 -translate-y-1/2 rounded-full border border-line bg-surface"
                [attr.aria-label]="t('attachments.previous')"
                (click)="move(-1)"
              >
                <app-icon name="back" />
              </button>
              <button
                type="button"
                class="button-icon absolute end-3 top-1/2 -translate-y-1/2 rounded-full border border-line bg-surface"
                [attr.aria-label]="t('attachments.next')"
                (click)="move(1)"
              >
                <app-icon class="rotate-180" name="back" />
              </button>
            }
          </div>
        </div>
      }
    </dialog>
  `,
  host: {
    '(keydown.arrowRight)': 'move(isRtl() ? -1 : 1)',
    '(keydown.arrowLeft)': 'move(isRtl() ? 1 : -1)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotoViewer {
  /** The messages that are shown now. */
  readonly messages = input.required<readonly Message[] | null>();

  private readonly service = inject(AttachmentService);
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly selected = signal<{ messageId: string; photoId: string } | null>(null);

  protected readonly t = inject(I18nService).t;
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);
  /** Empty when the message was deleted while the user was looking at it. */
  protected readonly photos = computed(() => {
    const message = this.messages()?.find(({ id }) => id === this.selected()?.messageId);
    return message?.attachments.filter(({ kind }) => kind === 'image') ?? [];
  });
  protected readonly index = computed(() =>
    this.photos().findIndex(({ id }) => id === this.selected()?.photoId),
  );
  protected readonly photo = computed(() => this.photos()[this.index()] ?? null);

  constructor() {
    effect(() => {
      if (this.selected() !== null && this.photo() === null) {
        this.dialog().nativeElement.close();
      }
    });
  }

  open(message: Message, photo: Attachment): void {
    this.error.set(null);
    this.selected.set({ messageId: message.id, photoId: photo.id });
    this.dialog().nativeElement.showModal();
  }

  protected isRtl(): boolean {
    return this.root.dir === 'rtl';
  }

  /** After the last photo comes the first one again. */
  protected move(step: number): void {
    const photos = this.photos();
    const next = photos[(this.index() + step + photos.length) % photos.length];
    this.error.set(null);
    this.selected.update((selected) => selected && { ...selected, photoId: next.id });
  }

  protected async download(photo: Attachment): Promise<void> {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await this.service.download(photo);
    } catch (error) {
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }
}
