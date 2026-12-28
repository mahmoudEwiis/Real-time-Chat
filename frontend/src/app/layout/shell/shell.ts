import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ChatLiveService } from '../../features/chats/services/chat-live.service';
import { ReceiptService } from '../../features/chats/services/receipt.service';
import { ConversationStore } from '../../features/chats/stores/conversation.store';
import { PartnerReceiptStore } from '../../features/chats/stores/partner-receipt.store';
import { PresenceStore } from '../../features/chats/stores/presence.store';
import { ThreadStore } from '../../features/chats/stores/thread.store';
import { TypingStore } from '../../features/chats/stores/typing.store';
import { loginUrl } from '../../core/auth/guards/auth.guards';
import { AuthStore } from '../../core/auth/stores/auth.store';
import { I18nService } from '../../core/i18n/services/i18n.service';
import { TranslationKey } from '../../core/i18n/models/translation.models';
import { Icon, IconName } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/directives/tooltip';

interface ShellLink {
  readonly path: string;
  readonly label: TranslationKey;
  readonly icon: IconName;
  /** Nobody else can see it. */
  readonly administrators?: boolean;
}

const LINKS: readonly ShellLink[] = [
  { path: '/chats', label: 'chats.title', icon: 'chats' },
  {
    path: '/administration',
    label: 'administration.title',
    icon: 'report',
    administrators: true,
  },
  { path: '/profile', label: 'profile.title', icon: 'profile' },
  { path: '/settings', label: 'settings.title', icon: 'settings' },
];

/** The frame around every page of a signed-in user. */
@Component({
  selector: 'app-shell',
  imports: [Icon, RouterLink, RouterLinkActive, RouterOutlet, Tooltip],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
  providers: [
    PartnerReceiptStore,
    PresenceStore,
    TypingStore,
    ConversationStore,
    ThreadStore,
    ChatLiveService,
    ReceiptService,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  private readonly auth = inject(AuthStore);
  protected readonly live = inject(ChatLiveService);
  protected readonly conversations = inject(ConversationStore);
  protected readonly t = inject(I18nService).t;
  protected readonly links = computed(() =>
    LINKS.filter((link) => !link.administrators || this.auth.isAdministrator()),
  );

  constructor() {
    const router = inject(Router);
    // Reports received messages on every page, so it cannot wait until somebody needs it.
    inject(ReceiptService);

    // The session can also end while a page is open: on the server, or from another tab.
    effect(() => {
      if (!this.auth.isSignedIn() && untracked(router.currentNavigation) === null) {
        void router.navigateByUrl(loginUrl(router, router.url));
      }
    });
  }
}
