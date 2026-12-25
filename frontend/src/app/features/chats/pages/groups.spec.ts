import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from '../../../app';
import { routes } from '../../../app.routes';
import { apiErrorInterceptor } from '../../../core/api/interceptors/api-error.interceptor';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import en from '../../../core/i18n/translations/en.json';
import { FakeHub, provideFakeHub } from '../../../../testing/fake-hub';
import { Conversation, Message, UserProfile } from '../models/chat.models';

describe('Groups', () => {
  let server: HttpTestingController;
  let page: HTMLElement;
  let hub: FakeHub;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    hub = new FakeHub().holdConnection();
    // Receipts have their own tests.
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideFakeHub(hub),
      ],
    });
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.mocked(document.hasFocus).mockRestore();
    server.match((request) => request.url.endsWith('/receipt'));
    server.verify();
  });

  const next = (url: string) =>
    vi.waitFor(() => server.expectOne((request) => request.urlWithParams === url));

  function person(name: string): UserProfile {
    return { id: `id-${name}`, userName: name, displayName: name, bio: null, avatarUrl: null };
  }

  function message(number: number, sender: string, values: Partial<Message> = {}): Message {
    return {
      id: `message-${number}`,
      conversationId: 'friends',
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

  const created = message(1, 'sara', { kind: 'groupCreated', body: 'Friends' });

  function group(lastMessage = created, name = 'Friends', memberCount = 3): Conversation {
    return {
      id: 'friends',
      group: { name, memberCount, role: 'owner' },
      partner: null,
      partnerPresence: null,
      receipt: { deliveredNumber: 0, readNumber: 0 },
      partnerReceipt: null,
      isPartnerBlocked: false,
      canWrite: true,
      unreadCount: 0,
      lastMessage,
      lastActivityAt: lastMessage.sentAt,
    };
  }

  async function open(url: string, conversations: Conversation[] = []) {
    const login = TestBed.inject(AuthStore).login({ login: 'sara', password: 'test' });
    (await next('/api/auth/login')).flush({ accessToken: 'token', user: person('sara') });
    await login;

    page = TestBed.createComponent(App).nativeElement as HTMLElement;
    document.body.append(page);
    await TestBed.inject(Router).navigateByUrl(url);
    (await next('/api/conversations')).flush({ items: conversations, nextCursor: null });
  }

  /** The messages are given from the newest to the oldest. */
  async function openGroup(messages: Message[]) {
    await open('/chats/friends', [group(messages[0])]);
    (await next('/api/conversations/friends')).flush(group(messages[0]));
    (await next('/api/conversations/friends/messages')).flush({
      items: messages,
      nextCursor: null,
    });
    await vi.waitFor(() => expect(page.querySelector('#message')).not.toBeNull());
  }

  const text = (selector: string) =>
    page
      .querySelector(selector)
      ?.textContent?.replace(/[\u2068\u2069]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const rows = () =>
    [...page.querySelectorAll('app-message-list li')].map((row) =>
      row.textContent
        ?.replace(/[\u2068\u2069]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );

  function type(selector: string, value: string) {
    const input = page.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function find(name: string) {
    type('#user-search', name);
    (await next(`/api/users?query=${name}`)).flush({ items: [person(name)], nextCursor: null });
    await vi.waitFor(() => expect(text('app-user-search li')).toContain(`${name}@${name}`));
    return page.querySelector<HTMLInputElement>('app-user-search li input')!;
  }

  const submit = () => page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
  const chosen = () =>
    [...page.querySelectorAll('fieldset > ul bdi')].map((item) => item.textContent);

  it('creates a group and opens it', async () => {
    await open('/chats/new-group');
    type('#group-name', 'Friends');
    (await find('omar')).click();
    (await find('mona')).click();
    await vi.waitFor(() => expect(chosen()).toEqual(['omar', 'mona']));

    submit();
    const request = await next('/api/groups');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Friends', memberIds: ['id-omar', 'id-mona'] });
    request.flush(group());

    (await next('/api/conversations/friends')).flush(group());
    (await next('/api/conversations/friends/messages')).flush({
      items: [created],
      nextCursor: null,
    });
    await vi.waitFor(() => expect(text('app-conversation-page h2')).toBe('Friends'));
    expect(TestBed.inject(Router).url).toBe('/chats/friends');
    expect(text('app-conversation-page header')).toContain('Members: 3');
    expect(text('app-conversation-list li')).toContain('You created the group “Friends”.');
    await vi.waitFor(() =>
      expect(rows()).toEqual([expect.stringMatching(/You created the group “Friends”\.$/)]),
    );
  });

  it('can take back a choice', async () => {
    await open('/chats/new-group');
    (await find('omar')).click();
    const mona = await find('mona');
    mona.click();
    await vi.waitFor(() => expect(chosen()).toEqual(['omar', 'mona']));

    mona.click();
    await vi.waitFor(() => expect(chosen()).toEqual(['omar']));
    page.querySelector<HTMLButtonElement>('button[aria-label="Remove omar"]')!.click();

    await vi.waitFor(() => expect(chosen()).toEqual([]));
    expect(document.activeElement?.id).toBe('user-search');
  });

  it('asks for a name and at least one person', async () => {
    await open('/chats/new-group');

    submit();
    await vi.waitFor(() =>
      expect(text('#group-name-message')).toContain(en['validation.required']),
    );
    expect(document.activeElement?.id).toBe('group-name');
    expect(text('#user-search-status')).toContain(en['new_group.nobody']);

    type('#group-name', 'Friends');
    submit();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('user-search'));
  });

  it('keeps the form when the group could not be created', async () => {
    await open('/chats/new-group');
    type('#group-name', 'Friends');
    (await find('omar')).click();
    submit();
    (await next('/api/groups')).flush(
      { code: 'users.not_found' },
      { status: 404, statusText: 'Not Found' },
    );

    await vi.waitFor(() => expect(page.textContent).toContain(en['errors.users.not_found']));
    expect(chosen()).toEqual(['omar']);
  });

  it('names the sender of the first of several messages', async () => {
    await openGroup([
      message(6, 'omar'),
      message(5, 'mona', { kind: 'memberLeft', body: '' }),
      message(4, 'sara'),
      message(3, 'omar'),
      message(2, 'omar'),
      created,
    ]);

    const names = [...page.querySelectorAll('app-message-list li')].map((row) =>
      row.querySelector('span:not(.sr-only) > bdi')?.textContent?.trim(),
    );
    expect(names).toEqual([undefined, 'omar', undefined, undefined, undefined, 'omar']);
    expect(rows()[4]).toBe('mona left.');
  });

  it('does not claim that everybody read a message when one member did', async () => {
    await openGroup([message(2, 'sara'), created]);

    hub.send('ReceiptChanged', {
      conversationId: 'friends',
      userId: 'id-omar',
      receipt: { deliveredNumber: 2, readNumber: 2 },
    });
    await Promise.resolve();
    TestBed.tick();

    const status = page.querySelector('app-message-list app-message-status-icon');
    expect(status?.outerHTML).toContain(en['messages.sent']);
    expect(status?.outerHTML).not.toContain(en['messages.read']);
  });

  it('shows changes to the group as they happen', async () => {
    await openGroup([created]);

    const renamed = message(2, 'omar', { kind: 'groupRenamed', body: 'Family' });
    hub.send('ConversationChanged', { conversationId: 'friends' });
    (await next('/api/conversations')).flush({
      items: [group(renamed, 'Family', 4)],
      nextCursor: null,
    });
    hub.send('MessageSent', renamed);

    await vi.waitFor(() => expect(text('app-conversation-page h2')).toBe('Family'));
    expect(text('app-conversation-page header')).toContain('Members: 4');
    await vi.waitFor(() => expect(rows()[1]).toBe('omar renamed the group to “Family”.'));
    expect(text('app-message-list [aria-live]')).toBe('omar renamed the group to “Family”.');
  });

  it('keeps a change to the group when a message overtakes the updated list', async () => {
    await openGroup([created]);

    const left = message(2, 'mona', { kind: 'memberLeft', body: '' });
    hub.send('ConversationChanged', { conversationId: 'friends' });
    const list = await next('/api/conversations');
    hub.send('MessageSent', left);
    hub.send('MessageSent', message(3, 'omar', { body: 'See you' }));
    list.flush({ items: [group(left, 'Friends', 2)], nextCursor: null });

    await vi.waitFor(() => expect(text('app-conversation-page header')).toContain('Members: 2'));
    expect(text('app-conversation-list li')).toContain('See you');
  });

  it('lists a group as soon as somebody adds the user, without anything unread', async () => {
    await open('/chats');

    hub.send('ConversationAdded', { conversationId: 'friends' });
    const added = message(5, 'omar', {
      kind: 'membersAdded',
      body: '',
      affectedUsers: [{ id: 'id-sara', displayName: 'sara' }],
      replyTo: null,
    });
    (await next('/api/conversations')).flush({ items: [group(added)], nextCursor: null });
    await vi.waitFor(() => expect(text('app-conversation-list li')).toContain('omar added you.'));

    hub.send('MessageSent', message(6, 'mona', { kind: 'memberLeft', body: '' }));
    await vi.waitFor(() => expect(text('app-conversation-list li')).toContain('mona left.'));
    expect(text('app-conversation-list li')).not.toContain('Unread');

    hub.send('MessageSent', message(7, 'omar', { body: 'Hello' }));
    await vi.waitFor(() => expect(text('app-conversation-list li')).toContain('omar:Hello'));
    expect(text('app-conversation-list li')).toContain('Unread: 1');
  });

  it('shows that somebody is typing', async () => {
    await openGroup([created]);

    hub.send('Typing', { conversationId: 'friends', userId: 'id-mona' });

    await vi.waitFor(() =>
      expect(text('app-conversation-page header')).toContain(en['chats.someone_typing']),
    );
  });
});
