import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { App } from './app';
import { routes } from './app.routes';
import { apiErrorInterceptor } from './core/api/interceptors/api-error.interceptor';
import { returnUrl } from './core/auth/guards/auth.guards';
import { AuthStore } from './core/auth/stores/auth.store';
import en from './core/i18n/translations/en.json';
import { BlockService } from './features/blocks/services/block.service';
import { provideFakeHub } from '../testing/fake-hub';

describe('App', () => {
  let server: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideFakeHub(),
        // The settings show a list that these tests are not about.
        { provide: BlockService, useValue: { list: () => of([]) } },
      ],
    });
    server = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    // The start page loads its list, which these tests are not about.
    server.match((request) => request.url === '/api/conversations');
    server.verify();
  });

  const next = (url: string) => vi.waitFor(() => server.expectOne(url));

  async function signIn(isAdministrator = false) {
    const login = TestBed.inject(AuthStore).login({ login: 'sara', password: 'test' });
    const user = { id: '1', userName: 'sara', displayName: 'سارة' };
    (await next('/api/auth/login')).flush({ accessToken: 'token', isAdministrator, user });
    await login;
  }

  async function open(url: string) {
    const fixture = TestBed.createComponent(App);
    const page = fixture.nativeElement as HTMLElement;
    document.body.append(page);
    await router.navigateByUrl(url);
    await fixture.whenStable();
    return { page, stable: () => fixture.whenStable() };
  }

  it.each([
    ['/', '/login'],
    ['/unknown', '/login'],
    ['/settings', '/login?returnUrl=%2Fsettings'],
    ['/register', '/register'],
  ])('takes a visitor from %s to %s', async (url, expected) => {
    await open(url);

    expect(router.url).toBe(expected);
  });

  it.each([
    ['/', '/chats'],
    ['/unknown', '/chats'],
    ['/login', '/chats'],
    ['/register?returnUrl=%2Fsettings', '/settings'],
    ['/administration', '/chats'],
  ])('takes a signed-in user from %s to %s', async (url, expected) => {
    await signIn();

    await open(url);

    expect(router.url).toBe(expected);
  });

  it('returns to the requested page after signing in', async () => {
    await open('/settings');

    await signIn();

    await vi.waitFor(() => expect(router.url).toBe('/settings'));
  });

  it.each([null, '', 'chats', '//evil.example', '/\\evil.example', 'https://evil.example'])(
    'does not return to %s',
    (requested) => {
      expect(returnUrl(requested)).toBe('/chats');
    },
  );

  it('marks the current page and moves the focus to its content', async () => {
    await signIn();
    const { page, stable } = await open('/chats');
    const current = () => page.querySelector('nav [aria-current=page]')?.textContent?.trim();
    expect(current()).toBe(en['chats.title']);

    page.querySelector<HTMLAnchorElement>('nav a[href="/settings"]')!.click();

    await vi.waitFor(() => expect(current()).toBe(en['settings.title']));
    await stable();
    expect(document.activeElement?.tagName).toBe('MAIN');
  });

  it('shows the administration to administrators only', async () => {
    const link = (page: HTMLElement) => page.querySelector('nav a[href="/administration"]');
    await signIn();
    const { page, stable } = await open('/settings');
    expect(link(page)).toBeNull();

    await signIn(true);
    await stable();
    expect(link(page)).not.toBeNull();
    await router.navigateByUrl('/administration');
    expect(router.url).toBe('/administration');
    (await next('/api/administration/reports?status=open')).flush({ items: [], nextCursor: null });
    await vi.waitFor(() =>
      expect(page.querySelector('main')?.textContent).toContain(en['administration.nothing_open']),
    );
  });

  function signOut(page: HTMLElement) {
    [...page.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === en['settings.sign_out'])!
      .click();
  }

  it('signs out to the login page', async () => {
    await signIn();
    const { page } = await open('/settings');

    signOut(page);
    (await next('/api/auth/logout')).flush(null, { status: 204, statusText: 'No Content' });

    await vi.waitFor(() => expect(router.url).toBe('/login'));
  });

  it('stays on the page when signing out fails', async () => {
    await signIn();
    const { page } = await open('/settings');

    signOut(page);
    (await next('/api/auth/logout')).error(new ProgressEvent('error'));

    await vi.waitFor(() =>
      expect(page.querySelector('main')?.textContent).toContain(en['errors.network']),
    );
    expect(router.url).toBe('/settings');
  });

  it('leaves the page when the session ends in another tab', async () => {
    await signIn();
    await open('/settings');

    window.dispatchEvent(new StorageEvent('storage', { key: 'signed-in-user', newValue: null }));

    await vi.waitFor(() => expect(router.url).toBe('/login?returnUrl=%2Fsettings'));
  });

  it('says why a session could not be continued', async () => {
    localStorage.setItem('signed-in-user', '1');
    const restored = TestBed.inject(AuthStore).restore();
    (await next('/api/auth/refresh')).error(new ProgressEvent('error'));
    await restored;

    const { page } = await open('/');

    expect(page.querySelector('[role=alert]')?.textContent).toContain(en['errors.network']);
  });
});
