import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { fileSize } from '../../../../shared/utils/file-size';
import { Attachment } from '../../models/chat.models';
import { AttachmentService } from '../../services/attachment.service';

/** A file of a message. The whole of it is a button that downloads the file. */
@Component({
  selector: 'app-attachment-file',
  imports: [ErrorMessage, Icon],
  templateUrl: './attachment-file.html',
  styleUrl: './attachment-file.css',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttachmentFile {
  readonly attachment = input.required<Attachment>();

  private readonly service = inject(AttachmentService);
  private readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);
  protected readonly size = computed(() => fileSize(this.attachment().size, this.i18n.language()));

  protected async download(): Promise<void> {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await this.service.download(this.attachment());
    } catch (error) {
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }
}
