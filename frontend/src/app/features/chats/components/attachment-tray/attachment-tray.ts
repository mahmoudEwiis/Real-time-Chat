import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { errorKey } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { fileSize } from '../../../../shared/utils/file-size';
import { AttachmentDraft } from '../../stores/attachment-draft';

/** The files that will be sent with the next message, and how far their uploads are. */
@Component({
  selector: 'app-attachment-tray',
  imports: [Icon, Tooltip],
  templateUrl: './attachment-tray.html',
  styleUrl: './attachment-tray.css',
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
