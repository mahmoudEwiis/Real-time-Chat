import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { provideFakeHub } from '../../../../../testing/fake-hub';
import { stubTopLayer } from '../../../../../testing/top-layer';
import { App } from '../../../../app';
import { routes } from '../../../../app.routes';
import { apiErrorInterceptor } from '../../../../core/api/interceptors/api-error.interceptor';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import en from '../../../../core/i18n/translations/en.json';
import { Conversation, UserProfile } from '../../models/chat.models';

describe('Contact details', () => {
  let server: HttpTestingController;
  let page: HTMLElement;

  const omar: UserProfile = {
    id: 'id-omar',
    userName: 'omar',
    displayName: 'Omar',
    bio: 'Likes tea.',
    avatarUrl: null,
  };
  const conversation: Conversation = {
    id: 'with-omar',
    group: null,
    partner: omar,
    partnerPresence: { isOnline: true, lastSeenAt: null },
    receipt: { deliveredNumber: 0, readNumber: 0 },
    partnerReceipt: { deliveredNumber: 0, readNumber: 0 },
    isPartnerBlocked: false,
    canWrite: true,
    unreadCount: 0,
    lastMessage: null,
    lastActivityAt: '2020-01-01T10:00:00Z',
  };
  const blocked: Conversation = {
    ...conversation,
    partnerPresence: null,
    isPartnerBlocked: true,
    canWrite: false,
  };

  beforeEach(async () => {
    stubTopLayer();
    localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideFakeHub(),
      ],
    });
    server = TestBed.inject(HttpTestingController);

    const login = TestBed.inject(AuthStore).login({ login: 'sara', password: 'test' });
    const user = { ...omar, id: 'id-sara', userName: 'sara' };
    (await next('/api/auth/login')).flush({ accessToken: 'token', user });
    await login;
    page = TestBed.createComponent(App).nativeElement as HTMLElement;
    document.body.append(page);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    server.verify();
  });

  const next = (url: string) => vi.waitFor(() => server.expectOne(url));
  const buttons = (label: string) =>
    [...page.querySelectorAll('button')].filter((item) => item.textContent?.trim() === label);
  const done = { status: 204, statusText: 'No Content' };

  async function open(loaded: Conversation) {
    await TestBed.inject(Router).navigateByUrl('/chats/with-omar/contact');
    (await next('/api/conversations')).flush({ items: [loaded], nextCursor: null });
    (await next('/api/conversations/with-omar')).flush(loaded);
    await vi.waitFor(() => expect(details()).toContain('@omar'));
  }
  const details = () => page.querySelector('app-contact-details')?.textContent;

  it('shows who the person is, and blocks them after a question', async () => {
    await open(conversation);
    expect(details()).toContain('Likes tea.');
    await vi.waitFor(() => expect(details()).toContain(en['presence.online']));

    const [ask, confirm] = buttons(en['blocks.block']);
    ask.click();
    expect(document.activeElement?.textContent?.trim()).toBe(en['blocks.cancel']);

    confirm.click();
    const failed = await next('/api/blocks/id-omar');
    expect(failed.request.method).toBe('PUT');
    failed.error(new ProgressEvent('error'));
    await vi.waitFor(() =>
      expect(page.querySelector('dialog')?.textContent).toContain(en['errors.network']),
    );
    expect(page.querySelector('dialog')?.open).toBe(true);

    confirm.click();
    (await next('/api/blocks/id-omar')).flush(null, done);
    (await next('/api/conversations/with-omar')).flush(blocked);

    await vi.waitFor(() => expect(details()).toContain(en['blocks.blocked']));
    expect(details()).not.toContain(en['presence.online']);
    expect(document.activeElement?.id).toBe('contact-details');
  });

  it('reports a person who is blocked', async () => {
    await open(blocked);

    buttons(en['reports.report'])[0].click();
    await vi.waitFor(() =>
      expect(page.querySelector('dialog[open] h1')?.textContent).toBe(
        en['reports.user'].replace('{name}', 'Omar'),
      ),
    );
    const ids = [...page.querySelectorAll('dialog')].map((item) =>
      item.getAttribute('aria-labelledby'),
    );
    expect(new Set(ids).size).toBe(ids.length);
    page.querySelector<HTMLInputElement>('dialog[open] [value=other]')!.click();
    buttons(en['reports.send'])[0].click();

    (await next('/api/reports/users/id-omar')).flush(null, done);
    await vi.waitFor(() =>
      expect(page.querySelector('dialog[open]')?.textContent).toContain(en['reports.sent']),
    );
  });

  it('unblocks a person', async () => {
    await open(blocked);

    buttons(en['blocks.unblock'])[0].click();
    const request = await next('/api/blocks/id-omar');
    expect(request.request.method).toBe('DELETE');
    request.flush(null, done);
    (await next('/api/conversations/with-omar')).flush(conversation);

    await vi.waitFor(() => expect(details()).not.toContain(en['blocks.blocked']));
  });
});
