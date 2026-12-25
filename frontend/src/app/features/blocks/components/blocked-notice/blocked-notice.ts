import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { BlockService } from '../../services/block.service';

/** Says that the user has blocked somebody, and takes it back. */
@Component({
  selector: 'app-blocked-notice',
  imports: [ErrorMessage],
  templateUrl: './blocked-notice.html',
  styleUrl: './blocked-notice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlockedNotice {
  readonly userId = input.required<string>();
  readonly unblocked = output();

  private readonly blocks = inject(BlockService);
  protected readonly t = inject(I18nService).t;
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);

  protected async unblock(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.blocks.unblock(this.userId()));
      this.unblocked.emit();
    } catch (error) {
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }
}
