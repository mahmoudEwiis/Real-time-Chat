import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ChatLiveService } from '../features/chats/services/chat-live.service';
import { ReceiptService } from '../features/chats/services/receipt.service';
import { ConversationStore } from '../features/chats/stores/conversation.store';
import { PartnerReceiptStore } from '../features/chats/stores/partner-receipt.store';
import { PresenceStore } from '../features/chats/stores/presence.store';
import { ThreadStore } from '../features/chats/stores/thread.store';
import { TypingStore } from '../features/chats/stores/typing.store';
import { loginUrl } from '../core/auth/auth.guards';
import { AuthStore } from '../core/auth/auth.store';
import { I18nService } from '../core/i18n/i18n.service';
import { TranslationKey } from '../core/i18n/translations/en';

/** The frame around every page of a signed-in user. */
@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="flex h-dvh flex-col md:flex-row">
      <button
        type="button"
        class="button-primary sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-10"
        (click)="content.focus()"
      >
        {{ t('shell.skip') }}
      </button>
      <header
        class="flex items-center justify-between gap-4 border-b border-line bg-surface px-4 md:w-56 md:flex-col md:items-stretch md:justify-start md:border-e md:border-b-0 md:p-4"
      >
        <p class="font-semibold text-brand max-sm:sr-only md:px-3 md:py-2">{{ t('app.name') }}</p>
        <nav [attr.aria-label]="t('shell.navigation')">
          <ul class="flex md:flex-col md:gap-1">
            @for (link of links; track link.path) {
              <li>
                <a
                  class="flex min-h-12 items-center border-b-2 border-transparent px-3 hover:text-brand aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-brand md:border-s-3 md:border-b-0"
                  routerLinkActive
                  ariaCurrentWhenActive="page"
                  [routerLink]="link.path"
                  >{{ t(link.label) }}
                  @if (link.path === '/chats' && conversations.hasUnread()) {
                    <span
                      class="ms-2 size-2 rounded-full bg-brand"
                      role="img"
                      [attr.aria-label]="t('shell.unread')"
                    ></span>
                  }
                </a>
              </li>
            }
          </ul>
        </nav>
      </header>
      <div class="flex min-h-0 min-w-0 flex-1 flex-col">
        <p role="status" class="bg-ink px-4 text-center text-sm text-canvas">
          @if (live.interrupted()) {
            <span class="block py-1.5">{{ t('shell.interrupted') }}</span>
          }
        </p>
        <main #content tabindex="-1" class="min-h-0 flex-1 overflow-y-auto outline-none">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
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
  protected readonly live = inject(ChatLiveService);
  protected readonly conversations = inject(ConversationStore);
  protected readonly t = inject(I18nService).t;
  protected readonly links: readonly { path: string; label: TranslationKey }[] = [
    { path: '/chats', label: 'chats.title' },
    { path: '/profile', label: 'profile.title' },
    { path: '/settings', label: 'settings.title' },
  ];

  constructor() {
    const auth = inject(AuthStore);
    const router = inject(Router);
    // Reports received messages on every page, so it cannot wait until somebody needs it.
    inject(ReceiptService);

    // The session can also end while a page is open: on the server, or from another tab.
    effect(() => {
      if (!auth.isSignedIn() && untracked(router.currentNavigation) === null) {
        void router.navigateByUrl(loginUrl(router, router.url));
      }
    });
  }
}
