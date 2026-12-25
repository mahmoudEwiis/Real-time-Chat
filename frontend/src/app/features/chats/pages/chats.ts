import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConversationList } from '../components/conversation-list';
import { ConversationStore } from '../stores/conversation.store';

/**
 * The list next to the open conversation. Small screens only have room for one of them:
 * the page on the right marks itself with data-pane when it should replace the list.
 */
@Component({
  selector: 'app-chats',
  imports: [ConversationList, RouterOutlet],
  template: `
    <div class="group flex h-full">
      <app-conversation-list
        class="block w-full overflow-y-auto border-e border-line bg-surface md:w-80 md:shrink-0 xl:w-96 max-md:group-has-data-pane:hidden"
      />
      <div class="min-w-0 flex-1 overflow-y-auto max-md:not-has-data-pane:hidden">
        <router-outlet />
      </div>
    </div>
  `,
  host: { class: 'block h-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chats {
  constructor() {
    void inject(ConversationStore).refresh();
  }
}
