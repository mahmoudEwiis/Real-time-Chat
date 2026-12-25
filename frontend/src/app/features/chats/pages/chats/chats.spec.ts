import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from '../../../../app';
import { routes } from '../../../../app.routes';
import { apiErrorInterceptor } from '../../../../core/api/interceptors/api-error.interceptor';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import en from '../../../../core/i18n/translations/en.json';
import { Conversation, UserProfile } from '../../models/chat.models';
import { provideFakeHub } from '../../../../../testing/fake-hub';

describe('Chats', () => {
  let server: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideFakeHub(),
      ],
    });
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Messages have their own tests.
    server.match((request) => request.url.endsWith('/messages'));
    server.verify();
  });

  const next = (url: string) =>
    vi.waitFor(() => server.expectOne((request) => request.urlWithParams === url));

  function person(name: string): UserProfile {
    return { id: `id-${name}`, userName: name, displayName: name, bio: null, avatarUrl: null };
  }

  function conversation(name: string, body: string, minute = 0, sender = name): Conversation {
    const at = `2020-01-01T10:${String(minute).padStart(2, '0')}:00Z`;
    return {
      id: `with-${name}`,
      group: null,
      partner: person(name),
      partnerPresence: { isOnline: false, lastSeenAt: null },
      receipt: { deliveredNumber: 0, readNumber: 0 },
      partnerReceipt: { deliveredNumber: 0, readNumber: 0 },
      isPartnerBlocked: false,
      canWrite: true,
      unreadCount: 0,
      lastActivityAt: at,
      lastMessage: {
        id: `message-${name}`,
        conversationId: `with-${name}`,
        number: 1,
        kind: 'text',
        senderId: `id-${sender}`,
        senderName: sender,
        clientId: 'client',
        body,
        affectedUsers: [],
        replyTo: null,
        sentAt: at,
        attachments: [],
        reactions: [],
        editedAt: null,
        deletedAt: null,
        changeNumber: 0,
      },
    };
  }

  async function open(url: string) {
    const login = TestBed.inject(AuthStore).login({ login: 'sara', password: 'test' });
    (await next('/api/auth/login')).flush({ accessToken: 'token', user: person('sara') });
    await login;

    const fixture = TestBed.createComponent(App);
    const page = fixture.nativeElement as HTMLElement;
    document.body.append(page);
    await TestBed.inject(Router).navigateByUrl(url);

    return {
      page,
      loaded: () =>
        vi.waitFor(() =>
          expect(
            page.querySelector('app-conversation-list > [role=status]')?.textContent?.trim(),
          ).toBe(''),
        ),
      rows: () =>
        [...page.querySelectorAll('app-conversation-list li a')].map((row) =>
          row.textContent?.replace(/\s+/g, ' ').trim(),
        ),
      button: (label: string) =>
        [...page.querySelectorAll('button')].find((item) => item.textContent?.trim() === label),
    };
  }

  it('lists conversations with their newest message', async () => {
    const { rows, loaded, page } = await open('/chats');
    (await next('/api/conversations')).flush({
      items: [conversation('omar', 'أهلا', 2, 'sara'), conversation('mona', 'Hello', 1)],
      nextCursor: null,
    });
    await loaded();

    expect(rows()).toEqual([
      expect.stringMatching(/omar.*You:أهلا$/),
      expect.stringMatching(/mona.*Hello$/),
    ]);
    expect(rows()[1]).not.toContain('You:');
    expect(page.textContent).toContain(en['chats.choose']);
  });

  it('shows the user names of people with the same name', async () => {
    const { rows, loaded } = await open('/chats');
    const named = (userName: string, displayName: string, minute: number) => {
      const item = conversation(userName, 'Hi', minute);
      return { ...item, partner: { ...item.partner!, displayName } };
    };
    (await next('/api/conversations')).flush({
      items: [named('omar1', 'Omar', 3), named('omar2', 'omar ', 2), named('mona', 'Mona', 1)],
      nextCursor: null,
    });
    await loaded();

    expect(rows()[0]).toContain('@omar1');
    expect(rows()[1]).toContain('@omar2');
    expect(rows()[2]).not.toContain('@');
  });

  it('says when there are no conversations', async () => {
    const { page, loaded } = await open('/chats');
    (await next('/api/conversations')).flush({ items: [], nextCursor: null });
    await loaded();

    const empty = page.querySelector('app-conversation-list app-empty-state')!;
    expect(empty.textContent).toContain(en['chats.empty_hint']);
    expect(empty.querySelector('a')?.getAttribute('href')).toBe('/chats/new');
  });

  it('loads more without repeating a conversation that moved', async () => {
    const { rows, loaded, button } = await open('/chats');
    (await next('/api/conversations')).flush({
      items: [conversation('omar', 'new', 5), conversation('mona', 'old', 3)],
      nextCursor: 'abc',
    });
    await loaded();

    button(en['chats.more'])!.click();
    (await next('/api/conversations?cursor=abc')).flush({
      items: [conversation('mona', 'old', 3), conversation('ali', 'oldest', 1)],
      nextCursor: null,
    });
    await vi.waitFor(() => expect(rows()).toHaveLength(3));

    expect(rows()[2]).toContain('ali');
    expect(button(en['chats.more'])).toBeUndefined();
  });

  it('can try again after a failure', async () => {
    const { page, rows, loaded, button } = await open('/chats');
    (await next('/api/conversations')).error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(page.textContent).toContain(en['errors.network']));
    await loaded();

    button(en['chats.retry'])!.click();
    (await next('/api/conversations')).flush({
      items: [conversation('omar', 'Hello')],
      nextCursor: null,
    });

    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    expect(page.textContent).not.toContain(en['errors.network']);
  });

  it('opens a conversation and marks it in the list', async () => {
    const { page, loaded } = await open('/chats');
    (await next('/api/conversations')).flush({
      items: [conversation('omar', 'Hello')],
      nextCursor: null,
    });
    await loaded();

    page.querySelector<HTMLAnchorElement>('app-conversation-list li a')!.click();
    (await next('/api/conversations/with-omar')).flush(conversation('omar', 'Hello'));

    await vi.waitFor(() =>
      expect(page.querySelector('app-conversation-page h2')?.textContent?.trim()).toBe('omar'),
    );
    expect(page.querySelector('app-conversation-list [aria-current=page]')).not.toBeNull();
    expect(document.activeElement?.tagName).toBe('SECTION');
  });

  it('explains that a conversation does not exist', async () => {
    const { page } = await open('/chats/unknown');
    (await next('/api/conversations')).flush({ items: [], nextCursor: null });
    (await next('/api/conversations/unknown')).flush(
      { code: 'conversations.not_found' },
      { status: 404, statusText: 'Not Found' },
    );

    await vi.waitFor(() =>
      expect(page.textContent).toContain(en['errors.conversations.not_found']),
    );
  });

  it('finds a person and opens the conversation', async () => {
    const { page } = await open('/chats/new');
    (await next('/api/conversations')).flush({ items: [], nextCursor: null });
    const search = page.querySelector<HTMLInputElement>('input#user-search')!;
    const type = (text: string) => {
      search.value = text;
      search.dispatchEvent(new Event('input'));
    };

    type('o');
    type('om');
    type('oma');
    // Only the last text is sent, because the others were replaced during the pause.
    (await next('/api/users?query=oma')).flush({ items: [person('omar')], nextCursor: null });
    await vi.waitFor(() => expect(page.textContent).toContain('People found: 1'));

    page.querySelector<HTMLButtonElement>('app-new-conversation li button')!.click();
    const opened = await next('/api/conversations/direct/id-omar');
    expect(opened.request.method).toBe('PUT');
    opened.flush({ ...conversation('omar', ''), lastMessage: null });

    (await next('/api/conversations/with-omar')).flush(conversation('omar', 'Hello'));
    expect(TestBed.inject(Router).url).toBe('/chats/with-omar');
  });

  it('does not go back to a form that has done its work', async () => {
    const { page } = await open('/chats');
    (await next('/api/conversations')).flush({ items: [], nextCursor: null });
    const router = TestBed.inject(Router);
    // Only starting the whole application does this by itself.
    router.setUpLocationChangeListener();
    await router.navigateByUrl('/chats/new');
    const link = () => page.querySelector<HTMLAnchorElement>('a[href="/chats/new-group"]');
    await vi.waitFor(() => expect(link()).not.toBeNull());
    link()!.click();
    await vi.waitFor(() => expect(router.url).toBe('/chats/new-group'));

    TestBed.inject(Location).back();

    await vi.waitFor(() => expect(router.url).toBe('/chats'));
  });

  it('says when nobody was found', async () => {
    const { page } = await open('/chats/new');
    (await next('/api/conversations')).flush({ items: [], nextCursor: null });
    const search = page.querySelector<HTMLInputElement>('input#user-search')!;
    search.value = 'nobody';
    search.dispatchEvent(new Event('input'));

    (await next('/api/users?query=nobody')).flush({ items: [], nextCursor: null });

    await vi.waitFor(() => expect(page.textContent).toContain(en['user_search.nobody']));
  });
});
