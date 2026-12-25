import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Message, REACTIONS, ReactionChoice, reactionOf } from '../models/chat.models';
import { MessagePopup } from './message-popup';

/** The reactions that the user can choose from. Choosing the current one again removes it. */
@Component({
  selector: 'app-reaction-picker',
  template: `
    <div
      popover="manual"
      role="menu"
      aria-orientation="horizontal"
      tabindex="-1"
      class="fixed inset-auto m-0 rounded-full border border-line bg-surface p-1 text-ink shadow-lg outline-none"
      [attr.aria-label]="t('reactions.react')"
      (keydown)="onKeydown($event)"
      (focusout)="onFocusOut($event)"
      #menu
    >
      @if (message(); as message) {
        <div class="flex" role="none">
          @for (emoji of reactions; track emoji) {
            <button
              type="button"
              role="menuitemradio"
              tabindex="-1"
              class="grid size-11 cursor-pointer place-items-center rounded-full text-2xl hover:bg-canvas aria-checked:bg-bubble"
              [attr.aria-checked]="emoji === current(message)"
              (click)="choose(message, emoji)"
            >
              {{ emoji }}
            </button>
          }
        </div>
      }
    </div>
  `,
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
