import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { errorKey } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Icon } from '../../../shared/components/icon';
import { Tooltip } from '../../../shared/directives/tooltip';
import { fileSize } from '../../../shared/utils/file-size';
import { AttachmentDraft } from '../stores/attachment-draft';

/** The files that will be sent with the next message, and how far their uploads are. */
@Component({
  selector: 'app-attachment-tray',
  imports: [Icon, Tooltip],
  template: `
    <ul
      class="mb-2 grid max-h-44 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2"
      [attr.aria-label]="t('attachments.chosen')"
    >
      @for (item of draft().files(); track item.id) {
        <li class="flex items-center gap-3 rounded-lg border border-line p-1.5 ps-2">
          @if (item.previewUrl; as url) {
            <img class="size-10 shrink-0 rounded-md object-cover" alt="" [src]="url" />
          } @else {
            <app-icon class="grid size-10 place-items-center text-brand" name="file" />
          }
          <div class="min-w-0 flex-1 text-sm">
            <p class="truncate">
              <bdi>{{ item.file.name }}</bdi>
            </p>
            @if (item.error) {
              <p role="alert" class="text-danger">{{ t(errorKey(item.error)) }}</p>
            } @else if (item.attachment) {
              <p class="text-ink-muted">{{ size(item.file.size) }}</p>
            } @else {
              <progress
                class="block h-4 w-full"
                [value]="item.progress"
                [attr.aria-label]="t('attachments.uploading_file', { name: item.file.name })"
              ></progress>
            }
          </div>
          @if (item.error && item.canRetry) {
            <button
              type="button"
              class="link min-h-10 cursor-pointer px-1 text-sm"
              (click)="draft().retry(item.id)"
            >
              {{ t('attachments.retry') }}
            </button>
          }
          <button
            type="button"
            class="button-icon size-10"
            appTooltipSide="top"
            [appTooltip]="t('attachments.remove')"
            [attr.aria-label]="t('attachments.remove_file', { name: item.file.name })"
            (click)="remove(item.id)"
          >
            <app-icon name="close" />
          </button>
        </li>
      }
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttachmentTray {
  readonly draft = input.required<AttachmentDraft>();
  /** The button that had the focus is gone. */
  readonly removed = output();

  private readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly errorKey = errorKey;

  protected size(bytes: number): string {
    return fileSize(bytes, this.i18n.language());
  }

  protected remove(id: string): void {
    this.draft().remove(id);
    this.removed.emit();
  }
}
