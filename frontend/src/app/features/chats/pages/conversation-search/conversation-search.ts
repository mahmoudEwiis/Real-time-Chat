import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { Tooltip } from '../../../../shared/directives/tooltip';
import { MessageSearch } from '../../components/message-search/message-search';
import { Message } from '../../models/chat.models';
import { ThreadStore } from '../../stores/thread.store';

/** The width from which it is next to the messages, like "xl" in the classes. */
const WIDE = '(width >= 80rem)';

/** Finds messages of the open conversation. On smaller screens, it covers the messages. */
@Component({
  selector: 'app-conversation-search',
  imports: [Icon, MessageSearch, RouterLink, Tooltip],
  templateUrl: './conversation-search.html',
  styleUrl: './conversation-search.css',
  host: {
    class:
      'absolute inset-0 z-10 block overflow-y-auto bg-surface xl:static xl:w-88 xl:shrink-0 xl:border-s xl:border-line',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationSearch {
  private readonly router = inject(Router);
  private readonly threads = inject(ThreadStore);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly params = toSignal(inject(ActivatedRoute).parent!.paramMap, {
    requireSync: true,
  });
  protected readonly t = inject(I18nService).t;
  protected readonly id = computed(() => this.params().get('id')!);
  protected readonly thread = computed(() => this.threads.get(this.id()));

  protected async open(message: Message): Promise<void> {
    const thread = this.thread();
    if (!this.window?.matchMedia(WIDE).matches) {
      // The messages have to be visible before the list can move to one.
      await this.router.navigate(['/chats', this.id()]);
    }
    await thread.goTo(message.number);
  }
}
