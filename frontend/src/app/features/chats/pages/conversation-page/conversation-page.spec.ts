import { HttpEventType, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { App } from '../../../../app';
import { routes } from '../../../../app.routes';
import { apiErrorInterceptor } from '../../../../core/api/interceptors/api-error.interceptor';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import { TranslatedTitleStrategy } from '../../../../core/i18n/services/translated-title-strategy';
import en from '../../../../core/i18n/translations/en.json';
import {
  Attachment,
  Conversation,
  Message,
  Presence,
  Receipt,
  UserProfile,
} from '../../models/chat.models';
import { FakeHub, provideFakeHub } from '../../../../../testing/fake-hub';
import { stubAttachments } from '../../../../../testing/attachments';
import { stubTopLayer } from '../../../../../testing/top-layer';

const MESSAGES = '/api/conversations/with-omar/messages';

describe('Messages', () => {
  let server: HttpTestingController;
  let page: HTMLElement;
  let hub: FakeHub;

  beforeEach(() => {
    stubTopLayer();
    stubAttachments();
    localStorage.clear();
    sessionStorage.clear();
    hub = new FakeHub().holdConnection();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    // Nothing is read until a test looks at the window.
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideFakeHub(hub),
        { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
      ],
    });
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.mocked(document.hasFocus).mockRestore();
    vi.unstubAllGlobals();
    // Receipts have their own tests.
    server.match((request) => request.url.endsWith('/receipt'));
    server.verify();
  });

  const next = (url: string | RegExp) =>
    vi.waitFor(() =>
      server.expectOne(({ urlWithParams }) =>
        typeof url === 'string' ? urlWithParams === url : url.test(urlWithParams),
      ),
    );
  const nextSend = () => next(/\/messages\/[0-9a-f-]{36}$/);

  function person(name: string): UserProfile {
    return { id: `id-${name}`, userName: name, displayName: name, bio: null, avatarUrl: null };
  }

  function message(number: number, sender: string, values: Partial<Message> = {}): Message {
    return {
      id: `message-${number}`,
      conversationId: 'with-omar',
      number,
      kind: 'text',
      senderId: `id-${sender}`,
      senderName: sender,
      clientId: `client-${number}`,
      body: `Message ${number}`,
      affectedUsers: [],
      replyTo: null,
      sentAt: '2020-01-01T10:00:00Z',
      attachments: [],
      reactions: [],
      editedAt: null,
      deletedAt: null,
      changeNumber: 0,
      ...values,
    };
  }

  const nothing: Receipt = { deliveredNumber: 0, readNumber: 0 };
  const offline: Presence = { isOnline: false, lastSeenAt: null };

  function conversation(lastMessage: Message | null, partnerPresence = offline): Conversation {
    return {
      id: 'with-omar',
      group: null,
      partner: person('omar'),
      partnerPresence,
      receipt: nothing,
      partnerReceipt: nothing,
      isPartnerBlocked: false,
      canWrite: true,
      unreadCount: 0,
      lastMessage,
      lastActivityAt: '2020-01-01T10:00:00Z',
    };
  }

  /** Opens the conversation. The messages are given from the newest to the oldest. */
  async function open(items: Message[], nextCursor: string | null = null) {
    const login = TestBed.inject(AuthStore).login({ login: 'sara', password: 'test' });
    (await next('/api/auth/login')).flush({ accessToken: 'token', user: person('sara') });
    await login;

    page = TestBed.createComponent(App).nativeElement as HTMLElement;
    document.body.append(page);
    await TestBed.inject(Router).navigateByUrl('/chats/with-omar');
    (await next('/api/conversations')).flush({
      items: [conversation(items[0] ?? null)],
      nextCursor: null,
    });
    (await next('/api/conversations/with-omar')).flush(conversation(items[0] ?? null));
    (await next(MESSAGES)).flush({ items, nextCursor });
    await vi.waitFor(() => expect(field()).not.toBeNull());
  }

  const field = () => page.querySelector<HTMLTextAreaElement>('#message')!;
  const bodies = () =>
    [...page.querySelectorAll('app-message-list li app-message-text')].map(
      (item) => item.textContent,
    );
  const list = () => page.querySelector('app-message-list')!.textContent;
  const button = (label: string) =>
    [...page.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);

  /** Answers the requests that follow a new connection. */
  async function reconnect(
    missed: Message[],
    after = 0,
    nextCursor: string | null = null,
    presence = offline,
    changed: Message[] = [],
  ) {
    hub.connect();
    (await next('/api/conversations/with-omar')).flush(conversation(null, presence));
    (await next('/api/conversations')).flush({
      items: [conversation(missed.at(-1) ?? null, presence)],
      nextCursor: null,
    });
    (await next(`${MESSAGES}/missed?after=${after}`)).flush({ items: missed, nextCursor });
    if (nextCursor === null && (after > 0 || missed.length > 0)) {
      (await next(/\/messages\/changes\?/)).flush({ items: changed, nextCursor: null });
    }
  }

  const items = () => [...page.querySelectorAll<HTMLElement>('[role=menuitem]')];
  const labels = () => items().map((item) => item.textContent?.trim());
  const menuButton = (number: number) =>
    page.querySelector<HTMLButtonElement>(`[data-number="${number}"] [aria-haspopup=menu]`)!;

  /** Chooses an action from the menu of a message. */
  async function choose(number: number, label: string) {
    menuButton(number).click();
    await vi.waitFor(() => expect(labels()).toContain(label));
    items()
      .find((item) => item.textContent?.trim() === label)!
      .click();
  }

  function type(text: string) {
    field().value = text;
    field().dispatchEvent(new Event('input'));
  }

  function press(init: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...init });
    field().dispatchEvent(event);
    return event;
  }

  it('shows the history from old to new, separated by day', async () => {
    await open([
      message(3, 'sara', { sentAt: '2020-01-02T12:00:00Z' }),
      message(2, 'omar', { sentAt: '2020-01-01T12:01:00Z' }),
      message(1, 'sara', { sentAt: '2020-01-01T12:00:00Z' }),
    ]);

    expect(bodies()).toEqual(['Message 1', 'Message 2', 'Message 3']);
    expect([...page.querySelectorAll('h3')].map((day) => day.textContent?.trim())).toEqual([
      'Wednesday, January 1, 2020',
      'Thursday, January 2, 2020',
    ]);
  });

  it('says who the partner is, also in the title of the page', async () => {
    await open([]);
    const title = TestBed.inject(Title);

    await vi.waitFor(() => expect(title.getTitle()).toBe(`omar · ${en['app.name']}`));
    expect(page.querySelector('app-conversation-page header')?.textContent).toContain('@omar');
    expect(page.textContent).toContain(en['messages.empty']);

    await TestBed.inject(Router).navigateByUrl('/chats');
    await vi.waitFor(() =>
      expect(title.getTitle()).toBe(`${en['chats.title']} · ${en['app.name']}`),
    );
  });

  it('reports a message of somebody else', async () => {
    await open([message(1, 'omar')]);

    await choose(1, en['reports.report']);
    await vi.waitFor(() =>
      expect(page.querySelector('dialog[open]')?.textContent).toContain(en['reports.message']),
    );
    page.querySelector<HTMLInputElement>('dialog[open] [value=spam]')!.click();
    button(en['reports.send'])!.click();

    const request = await next('/api/reports/messages/message-1');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ reason: 'spam', details: '' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() =>
      expect(page.querySelector('dialog[open]')?.textContent).toContain(en['reports.sent']),
    );
  });

  it('replaces the composer while one person blocks the other', async () => {
    await open([message(2, 'sara'), message(1, 'omar')]);
    const footer = () => page.querySelector('app-conversation-page')!.textContent;
    const state = (values: Partial<Conversation>) => ({
      ...conversation(message(2, 'sara')),
      ...values,
    });
    const change = async (values: Partial<Conversation>) => {
      hub.send('ConversationChanged', { conversationId: 'with-omar' });
      (await next('/api/conversations')).flush({ items: [state(values)], nextCursor: null });
      (await next('/api/conversations/with-omar')).flush(state(values));
    };

    await change({ canWrite: false, partnerPresence: null });
    await vi.waitFor(() => expect(footer()).toContain(en['blocks.cannot_write']));
    expect(field()).toBeNull();
    expect(button(en['blocks.unblock'])).toBeUndefined();
    expect(page.querySelector(`button[aria-label="${en['reactions.react']}"]`)).toBeNull();
    menuButton(2).click();
    await vi.waitFor(() =>
      expect(labels()).toEqual([en['message_menu.copy'], en['deletion.delete']]),
    );

    await change({ canWrite: false, isPartnerBlocked: true, partnerPresence: null });
    await vi.waitFor(() => expect(footer()).toContain(en['blocks.blocked']));
    button(en['blocks.unblock'])!.click();
    const unblock = await next('/api/blocks/id-omar');
    expect(unblock.request.method).toBe('DELETE');
    unblock.flush(null, { status: 204, statusText: 'No Content' });
    // Without waiting for the live connection.
    (await next('/api/conversations/with-omar')).flush(state({}));

    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
  });

  it('opens links in another tab without changing the text', async () => {
    const body = 'One\n two https://a.example/x.\nThree';
    await open([message(1, 'omar', { body })]);

    await vi.waitFor(() => expect(page.querySelector('app-message-text')?.textContent).toBe(body));
    const link = page.querySelector<HTMLAnchorElement>('app-message-text a')!;
    expect(link.href).toBe('https://a.example/x');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });

  it('answers a message and leads back to it', async () => {
    await open([message(2, 'sara'), message(1, 'omar', { body: 'Where?' })]);
    const quotes = () =>
      [...page.querySelectorAll('app-message-quote')].map((item) =>
        item.textContent?.replace(/\s+/g, ' ').trim(),
      );

    await choose(1, en['replies.reply']);
    await vi.waitFor(() => expect(quotes()).toEqual(['omarWhere?']));
    expect(document.activeElement).toBe(field());
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(quotes()).toEqual([]));

    await choose(1, en['replies.reply']);
    type('Here');
    press();
    const request = await nextSend();
    expect(request.request.body).toEqual({
      body: 'Here',
      replyToId: 'message-1',
      attachmentIds: [],
    });
    expect(page.querySelector('app-composer app-message-quote')).toBeNull();
    await vi.waitFor(() => expect(quotes()).toEqual(['omarWhere?']));
    const original = {
      id: 'message-1',
      number: 1,
      senderId: 'id-omar',
      senderName: 'omar',
      attachment: null,
    };
    request.flush(
      message(3, 'sara', {
        clientId: request.request.url.split('/').at(-1),
        body: 'Here',
        replyTo: { ...original, body: 'Where?' },
      }),
    );
    await vi.waitFor(() => expect(list()).not.toContain('Sending'));

    HTMLElement.prototype.scrollIntoView ??= () => undefined;
    page.querySelector<HTMLButtonElement>('button:has(app-message-quote)')!.click();
    expect(document.activeElement?.textContent).toContain('Where?');

    type('Next');
    press();
    expect((await nextSend()).request.body).toEqual({
      body: 'Next',
      replyToId: null,
      attachmentIds: [],
    });
  });

  it('does not lead to a message that is not here', async () => {
    const original = {
      id: 'old',
      number: 1,
      senderId: null,
      senderName: null,
      body: null,
      attachment: null,
    };
    await open([message(9, 'omar', { replyTo: original })]);

    await vi.waitFor(() => expect(list()).toContain(en['replies.hidden']));
    expect(page.querySelector('button:has(app-message-quote)')).toBeNull();
  });

  it('edits an own message without losing the draft', async () => {
    await open([message(2, 'sara', { body: 'Helo' }), message(1, 'omar')]);
    type('A draft');

    await choose(2, en['edits.edit']);
    await vi.waitFor(() => expect(field().value).toBe('Helo'));
    type('Hello');
    press();
    const refused = await next(`${MESSAGES}/message-2/body`);
    expect(refused.request.method).toBe('PUT');
    expect(refused.request.body).toEqual({ body: 'Hello' });
    refused.flush({ code: 'rate_limited' }, { status: 429, statusText: 'Too Many Requests' });
    await vi.waitFor(() =>
      expect(page.querySelector('app-composer')?.textContent).toContain(en['errors.rate_limited']),
    );
    expect(field().value).toBe('Hello');

    press();
    const edited = message(2, 'sara', { body: 'Hello', editedAt: 'later', changeNumber: 1 });
    (await next(`${MESSAGES}/message-2/body`)).flush(edited);

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 1', 'Hello']));
    expect(list()).toContain(en['messages.edited']);
    await vi.waitFor(() => expect(field().value).toBe('A draft'));
    expect(page.querySelector('app-conversation-list li')?.textContent).toContain('Hello');
  });

  it('leaves a message alone when editing is cancelled or changes nothing', async () => {
    await open([message(1, 'sara')]);
    await choose(1, en['edits.edit']);
    await vi.waitFor(() => expect(field().value).toBe('Message 1'));
    type('Something else');
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(field().value).toBe(''));

    await choose(1, en['edits.edit']);
    await vi.waitFor(() => expect(field().value).toBe('Message 1'));
    press();
    await vi.waitFor(() => expect(field().value).toBe(''));
    expect(bodies()).toEqual(['Message 1']);
  });

  it('shows the latest version of an edited message, also in replies to it', async () => {
    const original = {
      id: 'message-1',
      number: 1,
      senderId: 'id-omar',
      senderName: 'omar',
      attachment: null,
    };
    await open([
      message(2, 'sara', { replyTo: { ...original, body: 'Message 1' } }),
      message(1, 'omar'),
    ]);

    hub.send('MessageEdited', message(1, 'omar', { body: 'New', changeNumber: 2 }));
    hub.send('MessageEdited', message(1, 'omar', { body: 'Old', changeNumber: 1 }));

    await vi.waitFor(() => expect(bodies()).toEqual(['New', 'Message 2']));
    expect(page.querySelector('app-message-quote')?.textContent).toContain('New');
  });

  /** What the API returns after the message was deleted. */
  const deletedMessage = (number: number, sender: string) =>
    message(number, sender, { body: '', deletedAt: 'later', changeNumber: 1 });

  it('deletes an own message after a confirmation', async () => {
    await open([message(2, 'sara'), message(1, 'omar')]);
    const dialog = page.querySelector('app-delete-message-dialog dialog')!;

    await choose(2, en['deletion.delete']);
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.activeElement).toBe(button(en['deletion.cancel']));
    button(en['deletion.cancel'])!.click();
    expect(dialog.hasAttribute('open')).toBe(false);

    await choose(2, en['deletion.delete']);
    dialog.querySelector<HTMLElement>('.button-primary')!.click();
    const refused = await next(`${MESSAGES}/message-2`);
    expect(refused.request.method).toBe('DELETE');
    refused.flush({ code: 'rate_limited' }, { status: 429, statusText: 'Too Many Requests' });
    await vi.waitFor(() => expect(dialog.textContent).toContain(en['errors.rate_limited']));

    dialog.querySelector<HTMLElement>('.button-primary')!.click();
    (await next(`${MESSAGES}/message-2`)).flush(deletedMessage(2, 'sara'));

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 1']));
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement?.textContent).toContain(en['messages.deleted']);
    expect(document.activeElement?.querySelector('button')).toBeNull();
    expect(page.querySelector('app-conversation-list li')?.textContent).toContain(
      en['messages.deleted'],
    );
  });

  it('removes a deleted message from replies, and from what the user is writing', async () => {
    const original = {
      id: 'message-1',
      number: 1,
      senderId: 'id-omar',
      senderName: 'omar',
      attachment: null,
    };
    await open([
      message(2, 'sara', { replyTo: { ...original, body: 'Message 1' } }),
      message(1, 'omar'),
    ]);
    await choose(1, en['replies.reply']);
    await vi.waitFor(() =>
      expect(page.querySelector('app-composer app-message-quote')).not.toBeNull(),
    );

    hub.send('MessageDeleted', deletedMessage(1, 'omar'));

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 2']));
    expect(page.querySelector('app-composer app-message-quote')).toBeNull();
    expect(page.querySelector('app-message-list app-message-quote')?.textContent).toBe(
      en['replies.hidden'],
    );
  });

  it('does not count or announce an unread message after it was deleted', async () => {
    await open([]);
    hub.send('MessageSent', message(1, 'omar'));
    const unread = () => page.querySelector('app-conversation-list li')?.textContent;
    await vi.waitFor(() => expect(unread()).toContain('Unread: 1'));

    hub.send('MessageDeleted', deletedMessage(1, 'omar'));
    (await next('/api/conversations')).flush({
      items: [conversation(deletedMessage(1, 'omar'))],
      nextCursor: null,
    });

    await vi.waitFor(() => expect(unread()).not.toContain('Unread'));
    expect(page.querySelector('app-message-list [aria-live]')?.textContent).toBe('');
  });

  describe('menu of a message', () => {
    const own = [
      en['replies.reply'],
      en['message_menu.copy'],
      en['edits.edit'],
      en['deletion.delete'],
    ];
    const others = [en['replies.reply'], en['message_menu.copy'], en['reports.report']];

    const keydown = (key: string) =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

    it('only offers what the user may do', async () => {
      await open([deletedMessage(3, 'sara'), message(2, 'sara'), message(1, 'omar')]);
      expect(menuButton(3)).toBeNull();

      menuButton(1).click();
      await vi.waitFor(() => expect(labels()).toEqual(others));
      expect(menuButton(1).getAttribute('aria-expanded')).toBe('true');
      // A browser moves the focus before the click.
      menuButton(1).focus();
      menuButton(1).click();
      await vi.waitFor(() => expect(labels()).toEqual([]));

      menuButton(2).click();
      await vi.waitFor(() => expect(labels()).toEqual(own));
      page.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await vi.waitFor(() => expect(labels()).toEqual([]));
    });

    it('can be used with the keyboard', async () => {
      await open([message(1, 'sara')]);
      const active = () => document.activeElement?.textContent?.trim();

      menuButton(1).click();
      await vi.waitFor(() => expect(active()).toBe(own[0]));
      keydown('ArrowUp');
      expect(active()).toBe(own[3]);
      keydown('ArrowDown');
      keydown('ArrowDown');
      expect(active()).toBe(own[1]);

      keydown('Escape');
      await vi.waitFor(() => expect(labels()).toEqual([]));
      expect(document.activeElement).toBe(menuButton(1));
    });

    it('opens with a right click, except on links', async () => {
      await open([message(1, 'omar', { body: 'See https://a.example/x' })]);
      const rightClick = (selector: string) => {
        const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        page.querySelector(selector)!.dispatchEvent(event);
        return event.defaultPrevented;
      };

      expect(rightClick('app-message-text a')).toBe(false);
      expect(rightClick('app-message-text')).toBe(true);
      await vi.waitFor(() => expect(labels()).toEqual(others));
    });

    it('copies the text', async () => {
      const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(null);
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
      await open([message(1, 'omar')]);

      await choose(1, en['message_menu.copy']);
      await vi.waitFor(() => expect(labels()).toContain(en['message_menu.copy_failed']));
      items()[1].click();
      await vi.waitFor(() => expect(labels()).toContain(en['message_menu.copied']));

      expect(writeText).toHaveBeenLastCalledWith('Message 1');
      await vi.waitFor(() => expect(labels()).toEqual([]), 2000);
    });

    it('closes when the message is deleted', async () => {
      await open([message(1, 'omar')]);
      menuButton(1).click();
      await vi.waitFor(() => expect(labels()).toEqual(others));

      hub.send('MessageDeleted', deletedMessage(1, 'omar'));

      await vi.waitFor(() => expect(labels()).toEqual([]));
      expect(menuButton(1)).toBeNull();
    });
  });

  describe('reactions', () => {
    const reaction = (name: string, emoji: string) => ({
      userId: `id-${name}`,
      displayName: name,
      emoji,
    });
    const chips = () =>
      [...page.querySelectorAll('app-message-reactions button')].map((chip) => [
        chip.textContent?.replace(/\s+/g, ''),
        chip.getAttribute('aria-pressed'),
      ]);
    const picks = () => [...page.querySelectorAll<HTMLElement>('[role=menuitemradio]')];
    const openPicker = async () => {
      page
        .querySelector<HTMLElement>(`app-message-list [aria-label="${en['reactions.react']}"]`)!
        .click();
      await vi.waitFor(() => expect(picks()).toHaveLength(6));
    };

    it('are chosen next to the message, and removed by choosing them again', async () => {
      await open([message(1, 'omar')]);

      await openPicker();
      picks()[1].click();
      const request = await next(`${MESSAGES}/message-1/reaction`);
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ emoji: '❤️' });
      request.flush(message(1, 'omar', { reactions: [reaction('sara', '❤️')], changeNumber: 1 }));
      await vi.waitFor(() => expect(chips()).toEqual([['❤️', 'true']]));
      expect(picks()).toEqual([]);

      await openPicker();
      expect(picks().map((item) => item.getAttribute('aria-checked'))[1]).toBe('true');
      picks()[1].click();
      const removal = await next(`${MESSAGES}/message-1/reaction`);
      expect(removal.request.method).toBe('DELETE');
      removal.flush(message(1, 'omar', { changeNumber: 2 }));
      await vi.waitFor(() => expect(chips()).toEqual([]));
    });

    it('are counted, and can be joined', async () => {
      await open([message(1, 'sara')]);
      const reactions = [reaction('omar', '😂'), reaction('mona', '👍'), reaction('ali', '😂')];

      hub.send('ReactionsChanged', message(1, 'sara', { reactions, changeNumber: 3 }));

      await vi.waitFor(() =>
        expect(chips()).toEqual([
          ['😂2', 'false'],
          ['👍', 'false'],
        ]),
      );
      const chip = page.querySelector<HTMLElement>('app-message-reactions button')!;
      expect(chip.getAttribute('aria-label')).toBe('😂 2: omar and ali');

      chip.click();
      const request = await next(`${MESSAGES}/message-1/reaction`);
      expect(request.request.body).toEqual({ emoji: '😂' });
      request.flush({ code: 'rate_limited' }, { status: 429, statusText: 'Too Many Requests' });
      await vi.waitFor(() => expect(page.textContent).toContain(en['errors.rate_limited']));
    });
  });

  describe('attachments', () => {
    const photo: Attachment = {
      id: 'photo-1',
      kind: 'image',
      fileName: 'me.webp',
      size: 2048,
      width: 40,
      height: 30,
    };
    const paper: Attachment = {
      ...photo,
      id: 'file-1',
      kind: 'file',
      fileName: 'cv.pdf',
      width: null,
      height: null,
    };
    const tray = () => [...page.querySelectorAll<HTMLElement>('app-attachment-tray li')];
    const send = () => page.querySelector<HTMLElement>('app-composer [type=submit]')!.click();
    const file = (name: string, type = '', size = 4) => {
      const result = new File(['x'], name, { type });
      Object.defineProperty(result, 'size', { value: size });
      return result;
    };
    const choose = (...files: File[]) => {
      const input = page.querySelector<HTMLInputElement>('app-composer [type=file]')!;
      Object.defineProperty(input, 'files', { value: files, configurable: true });
      input.dispatchEvent(new Event('change'));
    };

    it('are uploaded while the user writes, and sent together', async () => {
      await open([]);
      choose(file('me.png', 'image/png'), file('cv.pdf', 'application/pdf'));
      const uploads = await vi.waitFor(() => {
        const requests = server.match('/api/attachments');
        expect(requests).toHaveLength(2);
        return requests;
      });
      expect((uploads[0].request.body as FormData).get('file')).toBeInstanceOf(File);
      uploads[0].event({ type: HttpEventType.UploadProgress, loaded: 1, total: 4 });
      await vi.waitFor(() => expect(tray()[0].querySelector('progress')?.value).toBe(0.25));
      expect(tray()[0].querySelector('img')?.src).toMatch(/^blob:/);

      uploads[0].flush(photo);
      send();
      server.expectNone(({ method }) => method === 'PUT');
      uploads[1].flush(paper);
      await vi.waitFor(() => expect(page.querySelector('app-composer progress')).toBeNull());

      send();
      const request = await nextSend();
      expect(request.request.body).toEqual({
        body: '',
        replyToId: null,
        attachmentIds: ['photo-1', 'file-1'],
      });
      await vi.waitFor(() => expect(tray()).toEqual([]));
      expect(sessionStorage.getItem('unsent-messages')).toContain('photo-1');
      const content = await next('/api/attachments/photo-1');
      request.flush(
        message(1, 'sara', {
          clientId: request.request.url.split('/').at(-1),
          body: '',
          attachments: [photo, paper],
        }),
      );
      await vi.waitFor(() => expect(list()).not.toContain('Sending'));
      content.flush(new Blob());

      await vi.waitFor(() =>
        expect(page.querySelector<HTMLImageElement>('app-message-list img')?.src).toMatch(/^blob:/),
      );
      expect(list()).toContain('cv.pdf');
      expect(page.querySelector('app-conversation-list li')?.textContent).toContain(
        en['attachments.photo'],
      );
    });

    it('are refused when they are too large, and can be tried again after a failure', async () => {
      await open([]);
      choose(file('big.zip', '', 21 * 1024 * 1024), file('empty.txt', '', 0), file('cv.pdf'));

      (await next('/api/attachments')).error(new ProgressEvent('error'));
      await vi.waitFor(() => expect(tray()[2].textContent).toContain(en['errors.network']));
      expect(tray()[0].textContent).toContain(en['errors.attachments.invalid_file']);
      expect(tray()[1].textContent).toContain(en['errors.attachments.invalid_file']);
      expect(tray()[0].textContent).not.toContain(en['attachments.retry']);

      button(en['attachments.retry'])!.click();
      const upload = await next('/api/attachments');
      page.querySelector<HTMLElement>(`[aria-label="Remove cv.pdf"]`)!.click();
      expect(upload.cancelled).toBe(true);
      await vi.waitFor(() => expect(tray()).toHaveLength(2));
      expect(document.activeElement).toBe(field());
    });

    it('are limited to ten, and uploaded three at a time', async () => {
      await open([]);
      choose(...Array.from({ length: 12 }, (_, index) => file(`${index}.txt`)));

      await vi.waitFor(() => expect(tray()).toHaveLength(10));
      expect(page.querySelector('app-composer')?.textContent).toContain('up to 10 files');
      const uploads = server.match('/api/attachments');
      expect(uploads).toHaveLength(3);
      uploads[0].flush({ ...paper, id: 'file-0' });
      await next('/api/attachments');
    });

    it('can be dropped on the conversation or pasted, but not while editing', async () => {
      await open([message(1, 'sara')]);
      const drop = (type: string) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        page
          .querySelector('app-message-list')!
          .dispatchEvent(
            Object.assign(event, { dataTransfer: { types: ['Files'], files: [file('a.txt')] } }),
          );
        return event.defaultPrevented;
      };

      expect(drop('dragover')).toBe(true);
      await vi.waitFor(() => expect(page.textContent).toContain(en['attachments.drop']));
      expect(drop('drop')).toBe(true);
      await next('/api/attachments');
      await vi.waitFor(() => expect(page.textContent).not.toContain(en['attachments.drop']));

      const paste = (types: string[]) =>
        field().dispatchEvent(
          Object.assign(new Event('paste', { cancelable: true }), {
            clipboardData: { types, files: [file('b.png', 'image/png')] },
          }),
        );
      expect(paste(['Files'])).toBe(false);
      await next('/api/attachments');
      expect(paste(['text/plain', 'Files'])).toBe(true);
      await vi.waitFor(() => expect(tray()).toHaveLength(2));

      menuButton(1).click();
      await vi.waitFor(() => expect(labels()).toContain(en['edits.edit']));
      items()
        .find((item) => item.textContent?.trim() === en['edits.edit'])!
        .click();
      await vi.waitFor(() => expect(tray()).toEqual([]));
      expect(drop('dragover')).toBe(false);
    });

    it('open in full size, and close when the message is deleted', async () => {
      const second = { ...photo, id: 'photo-2', fileName: 'you.webp' };
      await open([message(1, 'omar', { body: '', attachments: [photo, second] })]);
      (await next('/api/attachments/photo-1')).flush(new Blob());
      (await next('/api/attachments/photo-2')).flush(new Blob());
      const viewer = page.querySelector<HTMLDialogElement>('app-photo-viewer dialog')!;

      page.querySelector<HTMLElement>('app-message-attachments button')!.click();
      await vi.waitFor(() => expect(viewer.textContent).toContain('me.webp'));
      expect(viewer.hasAttribute('open')).toBe(true);
      (await next('/api/attachments/photo-1')).flush(new Blob());
      viewer.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await vi.waitFor(() => expect(viewer.textContent).toContain('2 / 2'));
      (await next('/api/attachments/photo-2')).flush(new Blob());

      hub.send('MessageDeleted', deletedMessage(1, 'omar'));
      await vi.waitFor(() => expect(viewer.hasAttribute('open')).toBe(false));
      expect(page.querySelector('app-message-attachments')).toBeNull();
    });

    it('are downloaded under their own name, or explain why not', async () => {
      await open([message(1, 'omar', { body: '', attachments: [paper] })]);
      const names: string[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        names.push(this.download);
      });
      const download = () => page.querySelector<HTMLElement>('app-attachment-file button')!.click();

      download();
      (await next('/api/attachments/file-1')).flush(new Blob());
      await vi.waitFor(() => expect(names).toEqual(['cv.pdf']));
      vi.mocked(HTMLAnchorElement.prototype.click).mockRestore();

      await vi.waitFor(() => expect(list()).not.toContain(en['attachments.downloading']));
      download();
      (await next('/api/attachments/file-1')).flush(new Blob(), {
        status: 404,
        statusText: 'Not Found',
      });
      await vi.waitFor(() => expect(list()).toContain(en['errors.not_found']));
    });

    it('are named in quotes, and cannot be copied as text', async () => {
      await open([message(1, 'omar', { body: '', attachments: [paper] })]);
      menuButton(1).click();
      await vi.waitFor(() => expect(labels()).toEqual([en['replies.reply'], en['reports.report']]));
      items()[0].click();

      await vi.waitFor(() =>
        expect(page.querySelector('app-composer app-message-quote')?.textContent).toContain(
          'cv.pdf',
        ),
      );
    });
  });

  describe('search', () => {
    const range = (from: number, to: number) =>
      Array.from({ length: from - to + 1 }, (_, index) => message(from - index, 'omar'));
    const found = (item: Message) => ({ message: item, groupName: null, partner: person('omar') });
    const label = (name: string) => page.querySelector<HTMLElement>(`[aria-label="${name}"]`)!;
    const searchFor = (text: string, id = 'message-search') => {
      const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
    };
    const results = (area = 'app-conversation-list') => [
      ...page.querySelectorAll<HTMLButtonElement>(`${area} app-message-search li button`),
    ];

    beforeEach(() => {
      HTMLElement.prototype.scrollIntoView = () => undefined;
    });

    /** Opens the messages 100 to 99, and leads to number 50 with 49 and 51 around it. */
    async function openHistory() {
      await open(range(100, 99), '99');
      searchFor('message');
      (await next('/api/messages?query=message')).flush({
        items: [found(message(50, 'omar'))],
        nextCursor: null,
      });
      await vi.waitFor(() => expect(results()).toHaveLength(1));
      results()[0].click();
      (await next(`${MESSAGES}?cursor=71`)).flush({ items: range(51, 49), nextCursor: '49' });
      await vi.waitFor(() => expect(bodies()).toEqual(['Message 49', 'Message 50', 'Message 51']));
    }

    it('replaces the conversations with the messages that were found', async () => {
      await open([message(1, 'omar')]);
      const pane = page.querySelector('app-conversation-list')!;

      searchFor(' m ');
      await vi.waitFor(() => expect(pane.textContent).toContain('at least 2'));
      expect(pane.querySelector('a[href="/chats/with-omar"]')).toBeNull();

      searchFor('Hello');
      (await next('/api/messages?query=Hello')).flush({
        items: [found(message(9, 'sara', { body: 'Say hello <b>now</b>' }))],
        nextCursor: 'more',
      });
      await vi.waitFor(() => expect(results()).toHaveLength(1));
      expect(results()[0].textContent).toContain(en['chats.you']);
      expect(results()[0].textContent).toContain('Say hello <b>now</b>');
      expect(results()[0].querySelector('mark')?.textContent).toBe('hello');

      button(en['chats.more'])!.click();
      (await next('/api/messages?query=Hello&cursor=more')).flush({
        items: [
          {
            message: message(2, 'mona', { body: 'hello' }),
            groupName: 'Friends',
            partner: null,
          },
        ],
        nextCursor: null,
      });
      await vi.waitFor(() => expect(results()).toHaveLength(2));
      expect(results()[1].textContent).toContain('Friends');
      expect(results()[1].textContent).toContain('mona:');
      expect(button(en['chats.more'])).toBeUndefined();

      searchFor('');
      await vi.waitFor(() =>
        expect(pane.querySelector('a[href="/chats/with-omar"]')).not.toBeNull(),
      );
    });

    it('says when nothing was found, or the search failed', async () => {
      await open([]);
      const pane = page.querySelector('app-conversation-list')!;

      searchFor('zebra');
      (await next('/api/messages?query=zebra')).flush({ items: [], nextCursor: null });
      await vi.waitFor(() => expect(pane.textContent).toContain(en['search.nothing']));

      searchFor('zebras');
      (await next('/api/messages?query=zebras')).flush(
        { code: 'rate_limited' },
        { status: 429, statusText: 'Too Many Requests' },
      );
      await vi.waitFor(() => expect(pane.textContent).toContain(en['errors.rate_limited']));
    });

    it('leads to an old message without loading everything in between', async () => {
      await openHistory();

      expect(document.activeElement?.getAttribute('data-number')).toBe('50');
      hub.send('MessageSent', message(101, 'omar'));
      hub.send('MessageEdited', message(50, 'omar', { body: 'Edited', changeNumber: 1 }));
      await vi.waitFor(() => expect(bodies()).toEqual(['Message 49', 'Edited', 'Message 51']));

      label(en['messages.to_newest']).click();
      await vi.waitFor(() =>
        expect(bodies()).toEqual(['Message 99', 'Message 100', 'Message 101']),
      );
      expect(label(en['messages.to_newest'])).toBeNull();
    });

    it('continues in both directions until it reaches the newest messages', async () => {
      await openHistory();

      button(en['messages.older'])!.click();
      (await next(`${MESSAGES}?cursor=49`)).flush({ items: range(48, 48), nextCursor: null });
      await vi.waitFor(() => expect(bodies()).toHaveLength(4));
      expect(button(en['messages.older'])).toBeUndefined();

      button(en['messages.newer'])!.click();
      (await next(`${MESSAGES}/missed?after=51`)).flush({
        items: range(60, 52).reverse(),
        nextCursor: '60',
      });
      await vi.waitFor(() => expect(bodies()).toHaveLength(13));

      button(en['messages.newer'])!.click();
      (await next(`${MESSAGES}/missed?after=60`)).flush({
        items: range(98, 61).reverse(),
        nextCursor: '98',
      });
      await vi.waitFor(() => expect(bodies()).toHaveLength(53));
      expect(bodies().at(-1)).toBe('Message 100');
      expect(button(en['messages.newer'])).toBeUndefined();
      expect(button(en['messages.older'])).toBeUndefined();
    });

    it('returns to the newest messages when the user sends one', async () => {
      await openHistory();
      type('Hi');
      press();

      const request = await nextSend();
      await vi.waitFor(() => expect(bodies()).toEqual(['Message 99', 'Message 100', 'Hi']));
      request.flush(
        message(101, 'sara', { clientId: request.request.url.split('/').at(-1), body: 'Hi' }),
      );
      await vi.waitFor(() => expect(list()).not.toContain('Sending'));
    });

    it('does not mark new messages as read while the user looks at old ones', async () => {
      vi.mocked(document.hasFocus).mockReturnValue(true);
      await openHistory();
      server.match((request) => request.url.endsWith('/receipt'));

      hub.send('MessageSent', message(101, 'omar'));
      await vi.waitFor(() =>
        expect(page.querySelector('app-message-list [aria-live]')?.textContent).toContain('101'),
      );
      const reads = server
        .match((request) => request.url.endsWith('/receipt'))
        .filter(({ request }) => (request.body as Receipt).readNumber >= 101);
      expect(reads).toEqual([]);
    });

    it('can try again when the old message could not be loaded', async () => {
      await open(range(100, 99), '99');
      searchFor('message');
      (await next('/api/messages?query=message')).flush({
        items: [found(message(50, 'omar'))],
        nextCursor: null,
      });
      await vi.waitFor(() => expect(results()).toHaveLength(1));
      results()[0].click();
      (await next(`${MESSAGES}?cursor=71`)).error(new ProgressEvent('error'));

      await vi.waitFor(() => expect(button(en['chats.retry'])).toBeDefined());
      button(en['chats.retry'])!.click();
      (await next(`${MESSAGES}?cursor=71`)).flush({ items: range(51, 49), nextCursor: '49' });
      await vi.waitFor(() =>
        expect(document.activeElement?.getAttribute('data-number')).toBe('50'),
      );
    });

    it('covers one conversation, and remembers the text there', async () => {
      await open([message(2, 'omar'), message(1, 'sara', { body: 'Hello' })]);
      label(en['search.in_conversation']).click();
      const area = 'app-conversation-search';
      await vi.waitFor(() => expect(document.activeElement?.id).toBe('conversation-search'));

      searchFor('hello', 'conversation-search');
      const url = '/api/messages?query=hello&conversationId=with-omar';
      (await next(url)).flush({
        items: [found(message(1, 'sara', { body: 'Hello' }))],
        nextCursor: null,
      });
      await vi.waitFor(() => expect(results(area)).toHaveLength(1));
      expect(results(area)[0].querySelector('app-avatar')).toBeNull();

      // The messages stay loaded behind the search.
      results(area)[0].click();
      await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Hello'));
      expect(document.activeElement?.getAttribute('data-number')).toBe('1');

      label(en['search.in_conversation']).click();
      await next(url);
      expect(page.querySelector<HTMLInputElement>('#conversation-search')!.value).toBe('hello');
    });

    it('stays open next to the messages on wide screens', async () => {
      await open([message(2, 'omar'), message(1, 'sara', { body: 'Hello' })]);
      label(en['search.in_conversation']).click();
      await vi.waitFor(() => expect(document.activeElement?.id).toBe('conversation-search'));
      searchFor('hello', 'conversation-search');
      (await next('/api/messages?query=hello&conversationId=with-omar')).flush({
        items: [found(message(1, 'sara', { body: 'Hello' }))],
        nextCursor: null,
      });
      const area = 'app-conversation-search';
      await vi.waitFor(() => expect(results(area)).toHaveLength(1));

      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      results(area)[0].click();
      await vi.waitFor(() => expect(document.activeElement?.getAttribute('data-number')).toBe('1'));
      expect(results(area)).toHaveLength(1);

      label(en['search.close']).click();
      await vi.waitFor(() => expect(page.querySelector(area)).toBeNull());
    });

    it('also leads to the original of a reply that is not loaded', async () => {
      const replyTo = {
        id: 'message-50',
        number: 50,
        senderId: 'id-omar',
        senderName: 'omar',
        body: 'Message 50',
        attachment: null,
      };
      await open([message(100, 'sara', { replyTo })], '100');

      page.querySelector<HTMLElement>('button:has(app-message-quote)')!.click();
      (await next(`${MESSAGES}?cursor=71`)).flush({ items: range(51, 49), nextCursor: '49' });
      await vi.waitFor(() =>
        expect(document.activeElement?.getAttribute('data-number')).toBe('50'),
      );
    });
  });

  it('asks for changes that were missed', async () => {
    await open([message(2, 'omar', { changeNumber: 4 }), message(1, 'omar')]);
    const changed = message(1, 'omar', { body: 'Changed', changeNumber: 5 });

    hub.connect();
    (await next('/api/conversations/with-omar')).flush(conversation(null));
    (await next('/api/conversations')).flush({ items: [conversation(null)], nextCursor: null });
    (await next(`${MESSAGES}/missed?after=2`)).flush({ items: [], nextCursor: null });
    (await next(`${MESSAGES}/changes?after=4&from=1`)).flush({
      items: [changed],
      nextCursor: null,
    });

    await vi.waitFor(() => expect(bodies()).toEqual(['Changed', 'Message 2']));
  });

  it('adds older messages above', async () => {
    await open([message(3, 'omar'), message(2, 'omar')], '2');

    button(en['messages.older'])!.click();
    (await next(`${MESSAGES}?cursor=2`)).flush({ items: [message(1, 'omar')], nextCursor: null });

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 1', 'Message 2', 'Message 3']));
    expect(button(en['messages.older'])).toBeUndefined();
  });

  it('shows a message while it is being sent, and in the list afterwards', async () => {
    await open([message(1, 'omar')]);

    type('  أهلا\nيا عمر ');
    press();
    await vi.waitFor(() => expect(list()).toContain(en['messages.sending']));
    expect(bodies()).toEqual(['Message 1', 'أهلا\nيا عمر']);
    expect(field().value).toBe('');

    const request = await nextSend();
    expect(request.request.body).toEqual({
      body: 'أهلا\nيا عمر',
      replyToId: null,
      attachmentIds: [],
    });
    const clientId = request.request.url.split('/').at(-1);
    request.flush(message(2, 'sara', { clientId, body: 'أهلا\nيا عمر' }));

    await vi.waitFor(() => expect(list()).not.toContain(en['messages.sending']));
    expect(bodies()).toHaveLength(2);
    await vi.waitFor(() =>
      expect(page.querySelector('app-conversation-list li')?.textContent).toContain('يا عمر'),
    );
  });

  it('sends messages one after the other', async () => {
    await open([]);
    type('one');
    press();
    type('two');
    press();

    const first = await nextSend();
    expect(first.request.body).toEqual({ body: 'one', replyToId: null, attachmentIds: [] });
    first.flush(message(1, 'sara', { clientId: first.request.url.split('/').at(-1), body: 'one' }));
    const second = await nextSend();
    expect(second.request.body).toEqual({ body: 'two', replyToId: null, attachmentIds: [] });
    second.flush(
      message(2, 'sara', { clientId: second.request.url.split('/').at(-1), body: 'two' }),
    );

    await vi.waitFor(() => expect(list()).not.toContain(en['messages.sending']));
    expect(bodies()).toEqual(['one', 'two']);
  });

  it('sends a refused message again under the same id', async () => {
    await open([message(1, 'omar')]);
    type('Hello');
    press();
    const failed = await nextSend();
    failed.flush(null, { status: 500, statusText: 'Error' });
    await vi.waitFor(() => expect(list()).toContain(en['errors.server']));

    button(en['messages.retry'])!.click();
    const repeated = await nextSend();

    expect(repeated.request.url).toBe(failed.request.url);
    repeated.flush(
      message(2, 'sara', { clientId: repeated.request.url.split('/').at(-1), body: 'Hello' }),
    );
    await vi.waitFor(() => expect(list()).not.toContain(en['errors.server']));
    expect(bodies()).toEqual(['Message 1', 'Hello']);
  });

  it('removes a refused message', async () => {
    await open([]);
    type('Hello');
    press();
    (await nextSend()).flush(null, { status: 500, statusText: 'Error' });
    await vi.waitFor(() => expect(button(en['messages.discard'])).toBeDefined());

    button(en['messages.discard'])!.click();

    await vi.waitFor(() => expect(list()).toContain(en['messages.empty']));
  });

  it('loads what others wrote in between', async () => {
    await open([message(1, 'omar')]);
    type('Mine');
    press();
    const request = await nextSend();
    const mine = message(3, 'sara', {
      clientId: request.request.url.split('/').at(-1),
      body: 'Mine',
    });
    request.flush(mine);

    (await next(`${MESSAGES}/missed?after=1`)).flush({
      items: [message(2, 'omar'), mine],
      nextCursor: null,
    });
    // The list cannot know by itself whether the message in between is unread.
    (await next('/api/conversations')).flush({ items: [conversation(mine)], nextCursor: null });

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 1', 'Message 2', 'Mine']));
  });

  it('shows and announces a message that arrives', async () => {
    await open([message(1, 'omar')]);

    hub.send('MessageSent', message(2, 'omar', { body: 'Live' }));

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 1', 'Live']));
    expect(page.querySelector('app-message-list [aria-live]')?.textContent).toBe('omar: Live');
    expect(page.querySelector('app-conversation-list li')?.textContent).toContain('Live');
  });

  it('shows its own message once when the event comes before the response', async () => {
    await open([message(1, 'omar')]);
    type('Mine');
    press();
    const request = await nextSend();
    const mine = message(2, 'sara', {
      clientId: request.request.url.split('/').at(-1),
      body: 'Mine',
    });

    hub.send('MessageSent', mine);
    await vi.waitFor(() => expect(list()).not.toContain(en['messages.sending']));
    request.flush(mine);

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 1', 'Mine']));
    expect(page.querySelector('app-message-list [aria-live]')?.textContent).toBe('');
  });

  it('loads a conversation that starts while the list is open', async () => {
    await open([message(1, 'omar')]);
    const started = message(1, 'mona', { conversationId: 'with-mona', body: 'Hi Sara' });

    hub.send('MessageSent', started);
    (await next('/api/conversations')).flush({
      items: [
        {
          ...conversation(started),
          id: 'with-mona',
          partner: person('mona'),
          lastActivityAt: '2020-01-02T10:00:00Z',
        },
        conversation(message(1, 'omar')),
      ],
      nextCursor: null,
    });

    await vi.waitFor(() =>
      expect(page.querySelector('app-conversation-list li')?.textContent).toContain('Hi Sara'),
    );
  });

  it('says when there is no connection, and disconnects after signing out', async () => {
    hub.start.mockRejectedValueOnce(new Error('offline'));
    await open([]);
    await vi.waitFor(() => expect(page.textContent).toContain(en['shell.interrupted']));

    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(hub.start).toHaveBeenCalledTimes(2));
    await reconnect([]);
    await vi.waitFor(() => expect(page.textContent).not.toContain(en['shell.interrupted']));

    const logout = TestBed.inject(AuthStore).logout();
    (await next('/api/auth/logout')).flush(null);
    await logout;
    await vi.waitFor(() => expect(hub.stop).toHaveBeenCalled());
  });

  it('catches up on what was missed after connecting again', async () => {
    await open([message(1, 'omar')]);

    await reconnect([message(2, 'omar'), message(3, 'omar')], 1, '3');
    (await next(`${MESSAGES}/missed?after=3`)).flush({
      items: [message(4, 'omar')],
      nextCursor: null,
    });
    (await next(/\/messages\/changes\?/)).flush({ items: [], nextCursor: null });

    await vi.waitFor(() =>
      expect(bodies()).toEqual(['Message 1', 'Message 2', 'Message 3', 'Message 4']),
    );
  });

  it('continues with the newest messages when too much was missed', async () => {
    await open([message(1, 'omar')]);

    await reconnect([message(2, 'omar')], 1, '2');
    for (let number = 3; number <= 6; number++) {
      (await next(`${MESSAGES}/missed?after=${number - 1}`)).flush({
        items: [message(number, 'omar')],
        nextCursor: String(number),
      });
    }
    (await next(MESSAGES)).flush({
      items: [message(500, 'omar'), message(499, 'omar')],
      nextCursor: '499',
    });

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 499', 'Message 500']));
    expect(button(en['messages.older'])).toBeDefined();
  });

  it('sends waiting messages in order when the connection is back', async () => {
    await open([message(1, 'omar')]);
    type('one');
    press();
    type('two');
    press();
    const lost = await nextSend();
    lost.error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(list()).toContain(en['messages.waiting']));
    expect(list()).not.toContain(en['errors.network']);

    await reconnect([], 1);
    for (const [index, body] of ['one', 'two'].entries()) {
      const request = await nextSend();
      expect(request.request.body).toEqual({ body, replyToId: null, attachmentIds: [] });
      if (index === 0) {
        expect(request.request.url).toBe(lost.request.url);
      }
      request.flush(
        message(index + 2, 'sara', { clientId: request.request.url.split('/').at(-1), body }),
      );
    }

    await vi.waitFor(() => expect(list()).not.toMatch(/Waiting|Sending/));
    expect(bodies()).toEqual(['Message 1', 'one', 'two']);
    expect(sessionStorage).toHaveLength(0);
  });

  it('sends messages from before the page was reloaded', async () => {
    const waiting = {
      conversationId: 'with-omar',
      clientId: '00000000-0000-4000-8000-000000000001',
      body: 'Before',
      replyTo: null,
      createdAt: '2020-01-01T10:00:00Z',
    };
    sessionStorage.setItem(
      'unsent-messages',
      JSON.stringify({ userId: 'id-sara', messages: [waiting] }),
    );

    await open([message(1, 'omar')]);
    expect(bodies()).toEqual(['Message 1', 'Before']);
    const request = await nextSend();
    expect(request.request.url).toContain(waiting.clientId);
    request.flush(message(2, 'sara', { clientId: waiting.clientId, body: 'Before' }));

    await vi.waitFor(() => expect(sessionStorage).toHaveLength(0));
  });

  it('leaves no unsent messages behind for the next user', async () => {
    sessionStorage.setItem(
      'unsent-messages',
      JSON.stringify({
        userId: 'id-somebody-else',
        messages: [{ conversationId: 'with-omar', clientId: 'x', body: 'Secret', createdAt: '' }],
      }),
    );
    await open([]);
    expect(bodies()).toEqual([]);
    type('Mine');
    press();
    (await nextSend()).error(new ProgressEvent('error'));
    expect(sessionStorage.getItem('unsent-messages')).toContain('Mine');
    expect(sessionStorage.getItem('unsent-messages')).not.toContain('Secret');

    const logout = TestBed.inject(AuthStore).logout();
    (await next('/api/auth/logout')).flush(null);
    await logout;

    await vi.waitFor(() => expect(sessionStorage).toHaveLength(0));
  });

  it('shows whether the partner is online', async () => {
    const status = () => page.querySelector('app-presence-text')?.textContent?.trim();
    const dot = () => page.querySelector('app-conversation-list [aria-label=Online]');
    const change = (presence: Presence) =>
      hub.send('PresenceChanged', { userId: 'id-omar', presence });
    await open([message(1, 'omar')]);
    expect(status()).toBe('');
    expect(dot()).toBeNull();

    change({ isOnline: true, lastSeenAt: null });
    await vi.waitFor(() => expect(status()).toBe(en['presence.online']));
    expect(dot()).not.toBeNull();

    change({ isOnline: false, lastSeenAt: new Date().toISOString() });
    await vi.waitFor(() => expect(status()).toMatch(/^Last seen today at \d/));
    expect(dot()).toBeNull();

    change({ isOnline: false, lastSeenAt: '2020-01-05T12:00:00Z' });
    await vi.waitFor(() => expect(status()).toBe('Last seen on 1/5/2020'));
  });

  it('corrects the presence after connecting again', async () => {
    await open([]);

    await reconnect([], 0, null, { isOnline: true, lastSeenAt: null });

    await vi.waitFor(() =>
      expect(page.querySelector('app-presence-text')?.textContent?.trim()).toBe(
        en['presence.online'],
      ),
    );
  });

  it('does not claim that somebody is online without a connection', async () => {
    hub.start.mockRejectedValueOnce(new Error('offline'));
    await open([message(1, 'omar')]);
    hub.send('PresenceChanged', {
      userId: 'id-omar',
      presence: { isOnline: true, lastSeenAt: null },
    });

    await vi.waitFor(() => expect(page.textContent).toContain(en['shell.interrupted']));
    expect(page.querySelector('app-presence-text')?.textContent?.trim()).toBe('');
    expect(page.querySelector('app-conversation-list [aria-label=Online]')).toBeNull();
  });

  describe('unread messages', () => {
    const RECEIPT = '/api/conversations/with-omar/receipt';
    const badge = () =>
      /Unread: (\d+)/.exec(page.querySelector('app-conversation-list li')?.textContent ?? '')?.[1];
    const navigationDot = () => page.querySelector(`nav [aria-label="${en['shell.unread']}"]`);
    const look = () => window.dispatchEvent(new Event('focus'));
    const lookAway = () => window.dispatchEvent(new Event('blur'));

    async function expectRead(readNumber: number, deliveredNumber = readNumber) {
      const request = await next(RECEIPT);
      expect(request.request.body).toEqual({ deliveredNumber, readNumber });
      return request;
    }

    it('are counted until the user looks at them', async () => {
      await open([message(1, 'omar')]);
      expect(badge()).toBeUndefined();

      hub.send('MessageSent', message(2, 'omar'));
      hub.send('MessageSent', message(3, 'omar'));
      await vi.waitFor(() => expect(badge()).toBe('2'));
      expect(navigationDot()).not.toBeNull();

      // They have reached the device, but nobody has read them.
      (await expectRead(0, 3)).flush(nothing);

      look();
      (await expectRead(3)).flush(nothing);
      await vi.waitFor(() => expect(badge()).toBeUndefined());
      expect(navigationDot()).toBeNull();
    });

    it('stay unread while the user reads older messages', async () => {
      await open([message(1, 'omar')]);
      look();
      (await expectRead(1)).flush(nothing);
      const scroller = page.querySelector('app-message-list')!;

      scroller.scrollTop = -500;
      scroller.dispatchEvent(new Event('scroll'));
      hub.send('MessageSent', message(2, 'omar'));
      await vi.waitFor(() => expect(badge()).toBe('1'));
      (await expectRead(1, 2)).flush(nothing);

      scroller.scrollTop = 0;
      scroller.dispatchEvent(new Event('scroll'));
      (await expectRead(2)).flush(nothing);
      await vi.waitFor(() => expect(badge()).toBeUndefined());
    });

    it('do not include own messages', async () => {
      await open([message(1, 'sara')]);
      look();

      hub.send('MessageSent', message(2, 'sara'));

      await vi.waitFor(() => expect(bodies()).toHaveLength(2));
      expect(badge()).toBeUndefined();
    });

    it('need one request when they are read at once', async () => {
      await open([message(1, 'omar')]);
      look();
      (await expectRead(1)).flush(nothing);

      hub.send('MessageSent', message(2, 'omar'));

      (await expectRead(2)).flush(nothing);
    });

    it('are reported again after a lost connection', async () => {
      await open([message(1, 'omar')]);
      look();
      (await expectRead(1)).error(new ProgressEvent('error'));

      await reconnect([], 1);

      (await expectRead(1)).flush(nothing);
    });

    it('disappear when they are read on another device', async () => {
      await open([message(1, 'omar')]);
      hub.send('MessageSent', message(2, 'omar'));
      await vi.waitFor(() => expect(badge()).toBe('1'));
      const change = (userId: string) => ({
        conversationId: 'with-omar',
        userId,
        receipt: { deliveredNumber: 2, readNumber: 2 },
      });

      hub.send('ReceiptChanged', change('id-omar'));
      lookAway();
      expect(badge()).toBe('1');
      hub.send('ReceiptChanged', change('id-sara'));

      await vi.waitFor(() => expect(badge()).toBeUndefined());
    });

    it('stay read when an older list arrives', async () => {
      await open([message(1, 'omar')]);
      hub.connect();
      (await next('/api/conversations/with-omar')).flush(conversation(null));
      (await next(`${MESSAGES}/missed?after=1`)).flush({ items: [], nextCursor: null });
      (await next(/\/messages\/changes\?/)).flush({ items: [], nextCursor: null });
      const older = await next('/api/conversations');

      look();
      (await expectRead(1)).flush(nothing);
      older.flush({
        items: [{ ...conversation(message(1, 'omar')), unreadCount: 1 }],
        nextCursor: null,
      });
      await vi.waitFor(() => expect(page.querySelector('app-conversation-list button')).toBeNull());

      expect(badge()).toBeUndefined();
    });
  });

  it('shows whether own messages were delivered and read', async () => {
    const icons = (place: string) =>
      [...page.querySelectorAll(`${place} app-message-status-icon svg`)].map((icon) =>
        icon.getAttribute('aria-label'),
      );
    const receive = (deliveredNumber: number, readNumber: number) =>
      hub.send('ReceiptChanged', {
        conversationId: 'with-omar',
        userId: 'id-omar',
        receipt: { deliveredNumber, readNumber },
      });
    await open([message(3, 'sara'), message(2, 'omar'), message(1, 'sara')]);
    expect(icons('app-message-list')).toEqual(['Sent', 'Sent']);
    expect(icons('app-conversation-list')).toEqual(['Sent']);

    receive(3, 1);
    await vi.waitFor(() => expect(icons('app-message-list')).toEqual(['Read', 'Delivered']));
    expect(icons('app-conversation-list')).toEqual(['Delivered']);

    receive(3, 3);
    await vi.waitFor(() => expect(icons('app-message-list')).toEqual(['Read', 'Read']));
    expect(icons('app-conversation-list')).toEqual(['Read']);
  });

  it('shows that the partner is typing until the message arrives', async () => {
    const shown = () => page.textContent?.split(en['chats.typing']).length;
    await open([message(1, 'omar')]);

    hub.send('Typing', { conversationId: 'with-omar', userId: 'id-omar' });
    // Once in the header and once in the list.
    await vi.waitFor(() => expect(shown()).toBe(3));

    hub.send('MessageSent', message(2, 'omar'));
    await vi.waitFor(() => expect(shown()).toBe(1));
  });

  it('announces typing, but not with every key', async () => {
    await open([message(1, 'omar')]);

    type('   ');
    expect(hub.invoke).not.toHaveBeenCalled();
    type('H');
    type('He');
    expect(hub.invoke.mock.calls).toEqual([['Typing', 'with-omar']]);

    press();
    type('N');
    expect(hub.invoke).toHaveBeenCalledTimes(2);
    server.match((request) => request.method === 'PUT');
  });

  it('only sends when Enter is meant to send', async () => {
    await open([]);

    type('Hello');
    expect(press({ isComposing: true }).defaultPrevented).toBe(false);
    expect(press({ shiftKey: true }).defaultPrevented).toBe(false);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(press().defaultPrevented).toBe(false);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    type('   ');
    press();
    type('x'.repeat(4001));
    press();

    await vi.waitFor(() => expect(page.textContent).toContain('4001 of 4000'));
    expect(field().value).toHaveLength(4001);
    expect(bodies()).toEqual([]);
  });

  it('keeps the draft while another page is open', async () => {
    await open([message(1, 'omar')]);
    type('Not finished');

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/settings');
    await router.navigateByUrl('/chats/with-omar');
    (await next('/api/conversations')).flush({ items: [], nextCursor: null });
    (await next('/api/conversations/with-omar')).flush(conversation(null));
    (await next(MESSAGES)).flush({ items: [message(1, 'omar')], nextCursor: null });

    await vi.waitFor(() => expect(field()?.value).toBe('Not finished'));
  });

  it('can load the messages again after a failure', async () => {
    await open([message(2, 'omar')], '2');
    button(en['messages.older'])!.click();
    (await next(`${MESSAGES}?cursor=2`)).error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(button(en['chats.retry'])).toBeDefined());

    button(en['chats.retry'])!.click();
    (await next(`${MESSAGES}?cursor=2`)).flush({ items: [message(1, 'omar')], nextCursor: null });

    await vi.waitFor(() => expect(bodies()).toEqual(['Message 1', 'Message 2']));
    expect(button(en['chats.retry'])).toBeUndefined();
  });
});
