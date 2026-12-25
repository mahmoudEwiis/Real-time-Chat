import { Injectable, inject } from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { TranslationKey } from '../../../core/i18n/models/translation.models';
import { Message, MessageKind } from '../models/chat.models';

interface Texts {
  /** Somebody else did it. */
  readonly other: TranslationKey;
  /** The user did it. */
  readonly byUser: TranslationKey;
  /** Somebody else did it to the user. */
  readonly toUser?: TranslationKey;
}

const TEXTS: Readonly<Record<Exclude<MessageKind, 'text'>, Texts>> = {
  groupCreated: { other: 'notices.created', byUser: 'notices.created_by_you' },
  groupRenamed: { other: 'notices.renamed', byUser: 'notices.renamed_by_you' },
  membersAdded: {
    other: 'notices.added',
    byUser: 'notices.added_by_you',
    toUser: 'notices.added_you',
  },
  memberRemoved: {
    other: 'notices.removed',
    byUser: 'notices.removed_by_you',
    toUser: 'notices.removed_you',
  },
  memberLeft: { other: 'notices.left', byUser: 'notices.left_by_you' },
  adminAdded: {
    other: 'notices.admin_added',
    byUser: 'notices.admin_added_by_you',
    toUser: 'notices.admin_added_you',
  },
  adminRemoved: {
    other: 'notices.admin_removed',
    byUser: 'notices.admin_removed_by_you',
    toUser: 'notices.admin_removed_you',
  },
  ownerChanged: {
    other: 'notices.owner_changed',
    byUser: 'notices.owner_changed_by_you',
    toUser: 'notices.owner_changed_you',
  },
};

/** Puts messages of the system into words, from the point of view of the user. */
@Injectable({ providedIn: 'root' })
export class NoticeService {
  private readonly i18n = inject(I18nService);
  private readonly user = inject(AuthStore).user;

  /** Returns null for a message that somebody wrote. */
  describe(message: Message): string | null {
    if (message.kind === 'text') {
      return null;
    }

    const userId = this.user()?.id;
    const texts = TEXTS[message.kind];
    const others = message.affectedUsers.filter((person) => person.id !== userId);
    const isAboutUser = others.length < message.affectedUsers.length;

    let key = texts.other;
    if (message.senderId === userId) {
      key = texts.byUser;
    } else if (isAboutUser && message.kind === 'membersAdded' && others.length > 0) {
      key = 'notices.added_you_and';
    } else if (isAboutUser && texts.toUser !== undefined) {
      key = texts.toUser;
    }

    const list = new Intl.ListFormat(this.i18n.language());
    return this.i18n.t(key, {
      actor: isolate(message.senderName),
      group: isolate(message.body),
      people: list.format(others.map((person) => isolate(person.displayName))),
    });
  }
}

/** Keeps a name in another writing direction from mixing up the sentence around it. */
function isolate(name: string): string {
  return `\u2068${name}\u2069`;
}
