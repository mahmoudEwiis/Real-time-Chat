import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Message, REACTIONS, ReactionChoice, reactionOf } from '../../models/chat.models';
import { MessagePopup } from '../message-popup/message-popup';

/** The reactions that the user can choose from. Choosing the current one again removes it. */
@Component({
  selector: 'app-reaction-picker',
  templateUrl: './reaction-picker.html',
  styleUrl: './reaction-picker.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReactionPicker extends MessagePopup {
  readonly react = output<ReactionChoice>();

  private readonly user = inject(AuthStore).user;
  protected readonly t = inject(I18nService).t;
  protected readonly reactions = REACTIONS;

  protected current(message: Message): string | null {
    return reactionOf(message, this.user()?.id);
  }

  protected choose(message: Message, emoji: string): void {
    const chosen = emoji === this.current(message) ? null : emoji;
    this.close();
    this.react.emit({ message, emoji: chosen });
  }
}
