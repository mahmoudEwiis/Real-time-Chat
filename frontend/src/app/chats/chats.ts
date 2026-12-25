import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-chats',
  template: `
    <div class="grid min-h-full content-center justify-items-center p-6 text-center">
      <h1 class="text-2xl font-semibold">{{ t('chats.empty') }}</h1>
      <p class="mt-2 max-w-sm text-ink-muted">{{ t('chats.empty_hint') }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Chats {
  protected readonly t = inject(I18nService).t;
}
