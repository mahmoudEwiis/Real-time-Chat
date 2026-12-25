import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConversationList } from '../../components/conversation-list/conversation-list';
import { ConversationStore } from '../../stores/conversation.store';

/**
 * The list next to the open conversation. Small screens only have room for one of them:
 * the page on the right marks itself with data-pane when it should replace the list.
 */
@Component({
  selector: 'app-chats',
  imports: [ConversationList, RouterOutlet],
  templateUrl: './chats.html',
  styleUrl: './chats.css',
  host: { class: 'block h-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chats {
  constructor() {
    void inject(ConversationStore).refresh();
  }
}
