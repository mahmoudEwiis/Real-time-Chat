import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { I18nService } from '../../../core/i18n/services/i18n.service';
import { Message, MessageKind } from '../models/chat.models';
import { NoticeService } from './notice.service';

describe('NoticeService', () => {
  let notices: NoticeService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AuthStore, useValue: { user: signal({ id: 'sara' }) } }],
    });
    notices = TestBed.inject(NoticeService);
  });

  /** Without the invisible characters that separate names from the text. */
  function describeNotice(kind: MessageKind, actor: string, affected: string[] = [], body = '') {
    const message = {
      kind,
      body,
      senderId: actor,
      senderName: actor,
      affectedUsers: affected.map((name) => ({ id: name, displayName: name })),
      replyTo: null,
    } as unknown as Message;
    return notices.describe(message)?.replace(/[\u2068\u2069]/g, '');
  }

  it('leaves what people wrote alone', () => {
    expect(describeNotice('text', 'omar')).toBeUndefined();
  });

  it.each<[MessageKind, string, string[], string]>([
    ['groupCreated', 'omar', ['sara'], 'omar created the group “Friends”.'],
    ['groupCreated', 'sara', ['omar'], 'You created the group “Friends”.'],
    ['groupRenamed', 'omar', [], 'omar renamed the group to “Friends”.'],
    ['membersAdded', 'omar', ['ali', 'mona', 'zain'], 'omar added ali, mona, and zain.'],
    ['membersAdded', 'sara', ['mona'], 'You added mona.'],
    ['membersAdded', 'omar', ['sara'], 'omar added you.'],
    ['membersAdded', 'omar', ['mona', 'sara'], 'omar added you, along with mona.'],
    ['memberRemoved', 'omar', ['mona'], 'omar removed mona.'],
    ['memberLeft', 'omar', [], 'omar left.'],
    ['adminAdded', 'omar', ['sara'], 'omar made you an admin.'],
    ['adminRemoved', 'sara', ['omar'], 'You removed omar as an admin.'],
    ['ownerChanged', 'omar', ['mona'], 'omar made mona the owner.'],
  ])('describes %s by %s about %j', (kind, actor, affected, text) => {
    expect(describeNotice(kind, actor, affected, 'Friends')).toBe(text);
  });

  it('keeps names in another direction apart from the text', () => {
    const message = {
      kind: 'memberLeft',
      senderId: 'x',
      senderName: 'عمر',
      affectedUsers: [],
      replyTo: null,
    } as unknown as Message;

    expect(notices.describe(message)).toBe('\u2068عمر\u2069 left.');
  });

  it('uses the language of the user', async () => {
    await TestBed.inject(I18nService).select('ar');

    expect(describeNotice('membersAdded', 'عمر', ['منى', 'علي'])).toBe(
      'تمت إضافة منى وعلي بواسطة عمر.',
    );
    await TestBed.inject(I18nService).select('en');
  });
});
