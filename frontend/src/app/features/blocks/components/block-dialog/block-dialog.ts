import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Dialog } from '../../../../shared/components/dialog/dialog';
import { UserProfile } from '../../../chats/models/chat.models';
import { BlockService } from '../../services/block.service';

/** Explains what blocking somebody does before the user confirms it. */
@Component({
  selector: 'app-block-dialog',
  imports: [Dialog, ErrorMessage],
  templateUrl: './block-dialog.html',
  styleUrl: './block-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlockDialog {
  readonly user = input.required<UserProfile>();
  readonly blocked = output();

  private readonly blocks = inject(BlockService);
  private readonly cancel = viewChild.required<ElementRef<HTMLElement>>('cancel');
  protected readonly t = inject(I18nService).t;
  protected readonly dialog = viewChild.required(Dialog);
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);

  ask(): void {
    this.error.set(null);
    this.dialog().open();
    // Pressing Enter without reading must not block anybody.
    this.cancel().nativeElement.focus();
  }

  protected async confirm(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.blocks.block(this.user().id));
      this.dialog().close();
      this.blocked.emit();
    } catch (error) {
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }
}
