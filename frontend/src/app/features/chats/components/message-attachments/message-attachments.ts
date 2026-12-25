import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Attachment } from '../../models/chat.models';
import { AttachmentFile } from '../attachment-file/attachment-file';
import { AttachmentImage } from '../attachment-image/attachment-image';

/** In pixels. A single photo keeps its shape within these limits. */
const MAX_SIDE = 320;
const MIN_SIDE = 96;

/** What was sent with a message: first the photos, then the files. */
@Component({
  selector: 'app-message-attachments',
  imports: [AttachmentFile, AttachmentImage],
  templateUrl: './message-attachments.html',
  styleUrl: './message-attachments.css',
  // The explicit column may become narrower than the photos want to be.
  host: { class: 'my-1 grid grid-cols-1 gap-1' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageAttachments {
  readonly attachments = input.required<readonly Attachment[]>();
  /** The user wants to see this photo in full size. */
  readonly open = output<Attachment>();

  protected readonly t = inject(I18nService).t;
  protected readonly photos = computed(() =>
    this.attachments().filter(({ kind }) => kind === 'image'),
  );
  protected readonly files = computed(() =>
    this.attachments().filter(({ kind }) => kind === 'file'),
  );

  /** Known before the photo is loaded, so that nothing moves when it appears. */
  private readonly shape = computed(() => {
    const [photo, ...others] = this.photos();
    if (others.length > 0 || !photo?.width || !photo.height) {
      return { width: MAX_SIDE, height: MAX_SIDE };
    }

    const scale = Math.min(1, MAX_SIDE / Math.max(photo.width, photo.height));
    return {
      width: Math.max(MIN_SIDE, Math.round(photo.width * scale)),
      height: Math.max(MIN_SIDE, Math.round(photo.height * scale)),
    };
  });
  protected readonly width = computed(() => this.shape().width);
  protected readonly ratio = computed(() => `${this.shape().width} / ${this.shape().height}`);
}
