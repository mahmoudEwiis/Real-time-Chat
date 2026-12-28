import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Dialog } from '../../../../shared/components/dialog/dialog';
import { UserProfile } from '../../../chats/models/chat.models';
import { AdministrationService } from '../../services/administration.service';

/** Explains what a suspension does before the administrator confirms it. */
@Component({
  selector: 'app-suspend-dialog',
  imports: [Dialog, ErrorMessage],
  templateUrl: './suspend-dialog.html',
  styleUrl: './suspend-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuspendDialog {
  readonly suspended = output<UserProfile>();

  private readonly administration = inject(AdministrationService);
  private readonly cancel = viewChild.required<ElementRef<HTMLElement>>('cancel');
  protected readonly t = inject(I18nService).t;
  protected readonly dialog = viewChild.required(Dialog);
  protected readonly user = signal<UserProfile | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);

  ask(user: UserProfile): void {
    this.user.set(user);
    this.error.set(null);
    this.dialog().open();
    // Pressing Enter without reading must not suspend anybody.
    this.cancel().nativeElement.focus();
  }

  protected async confirm(): Promise<void> {
    const user = this.user();
    if (user === null || this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.administration.suspendUser(user.id));
      this.suspended.emit(user);
      // The administrator may have closed it, and asked about somebody else, in the meantime.
      if (this.user() === user) {
        this.dialog().close();
      }
    } catch (error) {
      if (this.user() === user) {
        this.error.set(error);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
