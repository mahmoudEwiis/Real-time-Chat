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
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { Attachment, Message } from '../../models/chat.models';
import { AttachmentService } from '../../services/attachment.service';
import { AttachmentImage } from '../attachment-image/attachment-image';

/** Shows the photos of a message on the whole screen, one at a time. */
@Component({
  selector: 'app-photo-viewer',
  imports: [AttachmentImage, ErrorMessage, Icon, Tooltip],
  templateUrl: './photo-viewer.html',
  styleUrl: './photo-viewer.css',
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
