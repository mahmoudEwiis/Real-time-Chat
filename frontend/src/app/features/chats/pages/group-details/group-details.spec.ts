import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from '../../../../app';
import { routes } from '../../../../app.routes';
import { apiErrorInterceptor } from '../../../../core/api/interceptors/api-error.interceptor';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import en from '../../../../core/i18n/translations/en.json';
import { stubTopLayer } from '../../../../../testing/top-layer';
import { FakeHub, provideFakeHub } from '../../../../../testing/fake-hub';
import { Conversation, GroupMember, MemberRole, UserProfile } from '../../models/chat.models';

const GROUP = '/api/groups/friends';

describe('Group details', () => {
  let server: HttpTestingController;
  let page: HTMLElement;
  let hub: FakeHub;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    stubTopLayer();
    hub = new FakeHub().holdConnection();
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

  afterEach(() => server.verify());

  const next = (url: string, method = 'GET') =>
    vi.waitFor(() =>
      server.expectOne((request) => request.urlWithParams === url && request.method === method),
    );

  function person(name: string): UserProfile {
    return { id: `id-${name}`, userName: name, displayName: name, bio: null, avatarUrl: null };
  }

  function member(name: string, role: MemberRole = 'member'): GroupMember {
    return { user: person(name), role, joinedAt: '2020-01-01T10:00:00Z' };
  }

  function group(role: MemberRole, memberCount = 3, name = 'Friends'): Conversation {
    return {
      id: 'friends',
      group: { name, memberCount, role },
      partner: null,
      partnerPresence: null,
      receipt: { deliveredNumber: 1, readNumber: 1 },
      partnerReceipt: null,
      isPartnerBlocked: false,
      canWrite: true,
      unreadCount: 0,
      lastMessage: {
        id: 'message',
        conversationId: 'friends',
        number: 1,
        kind: 'groupCreated',
        senderId: 'id-sara',
        senderName: 'sara',
        clientId: 'client',
        body: name,
        affectedUsers: [],
        replyTo: null,
        sentAt: '2020-01-01T10:00:00Z',
        attachments: [],
        reactions: [],
        editedAt: null,
        deletedAt: null,
        changeNumber: 0,
      },
      lastActivityAt: '2020-01-01T10:00:00Z',
    };
  }

  const list = (...items: Conversation[]) => ({ items, nextCursor: null });

  async function open(path: string, conversation: Conversation) {
    const login = TestBed.inject(AuthStore).login({ login: 'sara', password: 'test' });
    (await next('/api/auth/login', 'POST')).flush({ accessToken: 'token', user: person('sara') });
    await login;

    page = TestBed.createComponent(App).nativeElement as HTMLElement;
    document.body.append(page);
    await TestBed.inject(Router).navigateByUrl(`/chats/friends${path}`);
    (await next('/api/conversations')).flush(list(conversation));
  }

  async function openDetails(members: GroupMember[], conversation: Conversation) {
    await open('/details', conversation);
    (await next('/api/conversations/friends')).flush(conversation);
    (await next(`${GROUP}/members`)).flush(members);
    await vi.waitFor(() => expect(rows()).toHaveLength(members.length));
  }

  const rows = () =>
    [...page.querySelectorAll('app-group-details section > ul > li')].map((row) =>
      row.textContent?.replace(/\s+/g, ' ').trim(),
    );
  const dialog = () => page.querySelector('dialog')!;
  const button = (label: string, root: Element = page) =>
    [...root.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === label || item.ariaLabel === label,
    );
  const click = async (label: string, root?: Element) =>
    (
      await vi.waitFor(() => {
        const found = button(label, root);
        expect(found, label).toBeDefined();
        return found!;
      })
    ).click();

  const everybody = [member('sara', 'owner'), member('omar', 'admin'), member('mona')];

  it('lists the members with their roles, and lets the owner manage the others', async () => {
    await openDetails(everybody, group('owner'));

    expect(rows()[0]).toMatch(/sara ?\(you\).*Owner$/);
    expect(rows()[1]).toMatch(/omar.*Admin$/);
    expect(rows()[2]).toMatch(/mona ?@mona$/);
    expect(button('Manage sara')).toBeUndefined();
    expect(button('Manage omar')).toBeDefined();
    expect(button('Manage mona')).toBeDefined();
  });

  it('shows everybody else only what their role allows', async () => {
    const members = [member('omar', 'owner'), member('sara', 'admin'), member('mona')];
    await openDetails(members, group('admin'));
    expect(button('Manage omar')).toBeUndefined();

    await click('Manage mona');
    await vi.waitFor(() => expect(button(en['group.remove'], dialog())).toBeDefined());
    expect(button(en['group.make_admin'], dialog())).toBeUndefined();
    expect(button(en['group.make_owner'], dialog())).toBeUndefined();

    hub.send('ConversationChanged', { conversationId: 'friends' });
    (await next('/api/conversations')).flush(list(group('member')));
    (await next(`${GROUP}/members`)).flush([
      member('omar', 'owner'),
      member('mona'),
      member('sara'),
    ]);
    await vi.waitFor(() => expect(button('Manage mona')).toBeUndefined());
    expect(page.querySelector('app-group-name-form')).toBeNull();
    expect(page.querySelector(`[aria-label="${en['group.add']}"]`)).toBeNull();
  });

  it('makes a member an admin', async () => {
    await openDetails(everybody, group('owner'));

    await click('Manage mona');
    await click(en['group.make_admin'], dialog());
    const request = await next(`${GROUP}/members/id-mona/role`, 'PUT');
    expect(request.request.body).toEqual({ role: 'admin' });
    request.flush(null);

    (await next(`${GROUP}/members`)).flush([...everybody.slice(0, 2), member('mona', 'admin')]);
    (await next('/api/conversations')).flush(list(group('owner')));
    await vi.waitFor(() => expect(rows()[2]).toMatch(/Admin$/));
    expect(dialog().open).toBe(false);
  });

  it('asks before a member is removed, and explains a refusal', async () => {
    await openDetails(everybody, group('owner'));

    await click('Manage mona');
    await click(en['group.remove'], dialog());
    await vi.waitFor(() => expect(dialog().textContent).toContain('mona will not be able to read'));
    expect(document.activeElement?.textContent?.trim()).toBe(en['group.cancel']);
    server.expectNone(`${GROUP}/members/id-mona`);

    await click(en['group.remove'], dialog());
    (await next(`${GROUP}/members/id-mona`, 'DELETE')).flush(
      { code: 'groups.member_not_found' },
      { status: 404, statusText: 'Not Found' },
    );

    await vi.waitFor(() =>
      expect(dialog().textContent).toContain(en['errors.groups.member_not_found']),
    );
    expect(dialog().open).toBe(true);
  });

  it('hands over the group', async () => {
    await openDetails(everybody, group('owner'));

    await click('Manage omar');
    await click(en['group.make_owner'], dialog());
    await vi.waitFor(() => expect(dialog().textContent).toContain('omar will be the owner'));
    await click(en['group.make_owner'], dialog());
    const request = await next(`${GROUP}/owner`, 'PUT');
    expect(request.request.body).toEqual({ userId: 'id-omar' });
    request.flush(null);

    (await next(`${GROUP}/members`)).flush([
      member('omar', 'owner'),
      member('sara', 'admin'),
      member('mona'),
    ]);
    (await next('/api/conversations')).flush(list(group('admin')));
    await vi.waitFor(() => expect(button('Manage omar')).toBeUndefined());
    expect(button('Manage mona')).toBeDefined();
  });

  it('leaves the group', async () => {
    await openDetails([member('omar', 'owner'), member('sara')], group('member', 2));

    await click(en['group.leave']);
    await vi.waitFor(() => expect(dialog().textContent).toContain(en['group.leave_text']));
    await click(en['group.leave'], dialog());
    (await next(`${GROUP}/leave`, 'POST')).flush(null);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/chats'));
    // The list is asked for again whenever its page opens. This answer is from before the user left.
    server
      .match('/api/conversations')
      .forEach((request) => request.flush(list(group('member', 2))));
    await vi.waitFor(() => expect(page.querySelector('app-conversation-list li a')).toBeNull());
  });

  it('does not let the owner leave the others without one', async () => {
    await openDetails(everybody, group('owner'));

    await click(en['group.leave']);

    await vi.waitFor(() => expect(dialog().textContent).toContain(en['group.leave_owner']));
    expect(button(en['group.leave'], dialog())).toBeUndefined();
  });

  it('warns the last member that the group will be deleted', async () => {
    await openDetails([member('sara', 'owner')], group('owner', 1));

    await click(en['group.leave']);

    await vi.waitFor(() => expect(dialog().textContent).toContain(en['group.leave_last']));
    expect(button(en['group.leave'], dialog())).toBeDefined();
  });

  it('renames the group', async () => {
    await openDetails(everybody, group('owner'));
    const field = page.querySelector<HTMLInputElement>('#group-name')!;
    expect(field.value).toBe('Friends');

    field.value = ' Family ';
    field.dispatchEvent(new Event('input'));
    await click(en['group.rename']);
    const request = await next(GROUP, 'PUT');
    expect(request.request.body).toEqual({ name: ' Family ' });
    request.flush(group('owner', 3, 'Family'));

    await vi.waitFor(() => expect(page.textContent).toContain(en['group.renamed']));
    expect(field.value).toBe('Family');
    expect(page.querySelector('app-conversation-list li')?.textContent).toContain('Family');
  });

  it('adds people, and shares the history only on request', async () => {
    await open('/add-members', group('owner', 2));
    (await next(`${GROUP}/members`)).flush([member('sara', 'owner'), member('omar')]);
    const search = await vi.waitFor(() => {
      const field = page.querySelector<HTMLInputElement>('#user-search');
      expect(field).not.toBeNull();
      return field!;
    });
    const share = page.querySelector<HTMLInputElement>('#share-history')!;
    expect(share.checked).toBe(false);

    await click(en['group.add']);
    await vi.waitFor(() => expect(document.activeElement).toBe(search));

    search.value = 'test';
    search.dispatchEvent(new Event('input'));
    (await next('/api/users?query=test')).flush({
      items: [person('omar'), person('mona')],
      nextCursor: null,
    });
    const boxes = await vi.waitFor(() => {
      const found = page.querySelectorAll<HTMLInputElement>('app-user-search li input');
      expect(found).toHaveLength(2);
      return found;
    });
    expect([boxes[0].disabled, boxes[0].checked, boxes[1].disabled]).toEqual([true, true, false]);
    boxes[1].click();
    share.click();
    await click(en['group.add']);

    const request = await next(`${GROUP}/members`, 'POST');
    expect(request.request.body).toEqual({ memberIds: ['id-mona'], shareHistory: true });
    request.flush(null);
    (await next('/api/conversations/friends')).flush(group('owner', 3));
    (await next(`${GROUP}/members`)).flush(everybody);
    expect(TestBed.inject(Router).url).toBe('/chats/friends/details');
  });

  it('moves the focus when the focused button disappears', async () => {
    await openDetails(everybody, group('owner'));
    button('Manage mona')!.focus();

    hub.send('ConversationChanged', { conversationId: 'friends' });
    (await next('/api/conversations')).flush(list(group('owner', 2)));
    (await next(`${GROUP}/members`)).flush(everybody.slice(0, 2));

    await vi.waitFor(() => expect(document.activeElement?.tagName).toBe('H3'));
  });

  describe('when the user is removed', () => {
    async function openConversation() {
      await open('', group('member'));
      (await next('/api/conversations/friends')).flush(group('member'));
      (await next('/api/conversations/friends/messages')).flush({
        items: [group('member').lastMessage],
        nextCursor: null,
      });
      await vi.waitFor(() => expect(page.querySelector('#message')).not.toBeNull());
    }

    const says = () => page.querySelector('app-conversation-page')?.textContent;

    it('closes the open conversation, until they are added again', async () => {
      await openConversation();

      hub.send('ConversationRemoved', { conversationId: 'friends' });
      await vi.waitFor(() => expect(says()).toContain(en['group.no_longer_member']));
      expect(page.querySelector('#message')).toBeNull();
      expect(page.querySelector('app-conversation-list li a')).toBeNull();

      hub.send('ConversationAdded', { conversationId: 'friends' });
      (await next('/api/conversations')).flush(list(group('member')));
      (await next('/api/conversations/friends/messages')).flush({
        items: [group('member').lastMessage],
        nextCursor: null,
      });
      await vi.waitFor(() => expect(page.querySelector('#message')).not.toBeNull());
      expect(says()).not.toContain(en['group.no_longer_member']);
    });

    it('notices it after the connection was interrupted', async () => {
      await openConversation();

      hub.connect();
      const missing = { status: 404, statusText: 'Not Found' };
      (await next('/api/conversations/friends')).flush({}, missing);
      (await next('/api/conversations/friends/messages/missed?after=1')).flush({}, missing);
      (await next('/api/conversations')).flush(list());

      await vi.waitFor(() => expect(says()).toContain(en['group.no_longer_member']));
    });
  });
});
