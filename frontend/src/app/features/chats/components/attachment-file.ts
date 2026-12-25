import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { fileSize } from '../../../shared/utils/file-size';
import { Attachment } from '../models/chat.models';
import { AttachmentService } from '../services/attachment.service';

/** A file of a message. The whole of it is a button that downloads the file. */
@Component({
  selector: 'app-attachment-file',
  imports: [ErrorMessage, Icon],
  template: `
    <button
      type="button"
      class="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-line-strong/50 p-2 text-start hover:border-brand aria-disabled:cursor-progress"
      [attr.aria-disabled]="busy()"
      (click)="download()"
    >
      <app-icon class="text-brand" name="file" />
      <span class="min-w-0 flex-1">
        <span class="line-clamp-2 text-sm font-medium wrap-anywhere"
          ><bdi>{{ attachment().fileName }}</bdi></span
        >
        <span class="block text-xs text-ink-muted">{{
          busy() ? t('attachments.downloading') : size()
        }}</span>
      </span>
      <span class="sr-only">{{ t('attachments.download') }}</span>
      <app-icon class="text-ink-muted" name="download" />
    </button>
    <app-error-message [error]="error()" />
  `,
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
