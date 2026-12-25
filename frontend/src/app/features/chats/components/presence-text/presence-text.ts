import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../../core/i18n/services/i18n.service';
import { clockTime, relativeDay, shortTime } from '../../../../shared/utils/time';
import { ChatLiveService } from '../../services/chat-live.service';
import { PresenceStore } from '../../stores/presence.store';

/** Says that a person is online, or when they were last seen. */
@Component({
  selector: 'app-presence-text',
  templateUrl: './presence-text.html',
  styleUrl: './presence-text.css',
  host: { class: 'text-sm text-ink-muted' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresenceText {
  readonly userId = input.required<string>();

  private readonly store = inject(PresenceStore);
  private readonly live = inject(ChatLiveService);
  private readonly i18n = inject(I18nService);

  protected readonly text = computed(() => {
    const presence = this.store.of(this.userId());
    // Without a connection, nobody tells us about changes.
    if (presence === undefined || this.live.interrupted()) {
      return '';
    }
    if (presence.isOnline) {
      return this.i18n.t('presence.online');
    }
    if (presence.lastSeenAt === null) {
      return '';
    }

    const language = this.i18n.language();
    const day = relativeDay(presence.lastSeenAt, language);
    return day === null
      ? this.i18n.t('presence.last_seen_on', { date: shortTime(presence.lastSeenAt, language) })
      : this.i18n.t('presence.last_seen_at', {
          day,
          time: clockTime(presence.lastSeenAt, language),
        });
  });
}
