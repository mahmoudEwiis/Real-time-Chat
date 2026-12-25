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
import { ErrorMessage } from '../../../core/api/components/error-message';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Dialog } from '../../../shared/components/dialog';
import { Message } from '../models/chat.models';
import { Thread } from '../stores/thread';

/** Asks before a message is deleted, because nobody can bring it back. */
@Component({
  selector: 'app-delete-message-dialog',
  imports: [Dialog, ErrorMessage],
  template: `
    <app-dialog [heading]="t('deletion.title')">
      <div class="grid gap-3">
        <p>{{ t('deletion.text') }}</p>
        <app-error-message [error]="error()" />
        <button type="button" class="button-primary" [disabled]="busy()" (click)="confirm()">
          {{ t('deletion.delete') }}
        </button>
        <button type="button" class="button-secondary" #cancel (click)="dialog().close()">
          {{ t('deletion.cancel') }}
        </button>
      </div>
    </app-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteMessageDialog {
  readonly thread = input.required<Thread>();
  readonly deleted = output<Message>();

  private message: Message | null = null;
  protected readonly t = inject(I18nService).t;
  private readonly cancel = viewChild.required<ElementRef<HTMLElement>>('cancel');
  protected readonly dialog = viewChild.required(Dialog);
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);

  ask(message: Message): void {
    this.message = message;
    this.error.set(null);
    this.dialog().open();
    // Pressing Enter without reading must not delete anything.
    this.cancel().nativeElement.focus();
  }

  protected async confirm(): Promise<void> {
    const message = this.message;
    if (message === null || this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await this.thread().delete(message);
      // The user may have closed it, and asked for another message, before the answer arrived.
      if (this.message === message) {
        this.dialog().close();
        this.deleted.emit(message);
      }
    } catch (error) {
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }
}
