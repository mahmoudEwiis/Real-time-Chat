import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ChatLiveService } from '../features/chats/services/chat-live.service';
import { ReceiptService } from '../features/chats/services/receipt.service';
import { ConversationStore } from '../features/chats/stores/conversation.store';
import { PartnerReceiptStore } from '../features/chats/stores/partner-receipt.store';
import { PresenceStore } from '../features/chats/stores/presence.store';
import { ThreadStore } from '../features/chats/stores/thread.store';
import { TypingStore } from '../features/chats/stores/typing.store';
import { loginUrl } from '../core/auth/guards/auth.guards';
import { AuthStore } from '../core/auth/stores/auth.store';
import { I18nService } from '../core/i18n/services/i18n.service';
import { TranslationKey } from '../core/i18n/models/translation.models';
import { Icon, IconName } from '../shared/components/icon';
import { Tooltip } from '../shared/directives/tooltip';

/** The frame around every page of a signed-in user. */
@Component({
  selector: 'app-shell',
  imports: [Icon, RouterLink, RouterLinkActive, RouterOutlet, Tooltip],
  template: `
    <div class="group/shell flex h-dvh flex-col md:flex-row">
      <button
        type="button"
        class="button-primary sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-10"
        (click)="content.focus()"
      >
        {{ t('shell.skip') }}
      </button>
      <!-- Small screens show it at the bottom, and give an open conversation the whole screen. -->
      <header
        class="order-last border-t border-line bg-surface max-md:group-has-data-pane/shell:hidden md:order-none md:flex md:w-18 md:shrink-0 md:flex-col md:border-e md:border-t-0 md:py-3"
      >
        <p class="sr-only">{{ t('app.name') }}</p>
        <nav class="md:flex-1" [attr.aria-label]="t('shell.navigation')">
          <ul
            class="flex justify-around md:h-full md:flex-col md:items-center md:justify-start md:gap-2"
          >
            @for (link of links; track link.path) {
              <!-- On large screens, everything except the chats is at the bottom. -->
              <li class="md:nth-2:mt-auto">
                <a
                  class="flex min-h-14 min-w-20 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs text-ink-muted hover:text-brand aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-brand md:size-12 md:min-h-0 md:min-w-0 md:rounded-xl md:border-t-0 md:hover:bg-canvas md:aria-[current=page]:bg-bubble"
                  routerLinkActive
                  ariaCurrentWhenActive="page"
                  appTooltipSide="end"
                  [appTooltip]="t(link.label)"
                  [routerLink]="link.path"
                >
                  <span class="relative">
                    <app-icon [name]="link.icon" />
                    @if (link.path === '/chats' && conversations.hasUnread()) {
                      <span
                        class="absolute -end-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-brand"
                        role="img"
                        [attr.aria-label]="t('shell.unread')"
                      ></span>
                    }
                  </span>
                  <span class="md:sr-only">{{ t(link.label) }}</span>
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
  protected readonly links: readonly { path: string; label: TranslationKey; icon: IconName }[] = [
    { path: '/chats', label: 'chats.title', icon: 'chats' },
    { path: '/profile', label: 'profile.title', icon: 'profile' },
    { path: '/settings', label: 'settings.title', icon: 'settings' },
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
