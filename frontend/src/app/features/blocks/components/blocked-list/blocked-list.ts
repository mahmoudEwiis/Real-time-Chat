import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorMessage } from '../../../../core/api/components/error-message/error-message';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { UserProfile } from '../../../chats/models/chat.models';
import { BlockService } from '../../services/block.service';

/** Everybody whom the user has blocked. */
@Component({
  selector: 'app-blocked-list',
  imports: [Avatar, ErrorMessage],
  templateUrl: './blocked-list.html',
  styleUrl: './blocked-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlockedList {
  private readonly blocks = inject(BlockService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly t = inject(I18nService).t;
  protected readonly people = rxResource({ stream: () => this.blocks.list() });
  protected readonly busy = signal(false);
  protected readonly error = signal<unknown>(null);

  protected async unblock(user: UserProfile): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.blocks.unblock(user.id));
      this.people.update((people) => people?.filter((item) => item.id !== user.id));
      // The button that was pressed disappears.
      this.heading().nativeElement.focus();
    } catch (error) {
      this.error.set(error);
    } finally {
      this.busy.set(false);
    }
  }
}
