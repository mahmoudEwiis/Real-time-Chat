import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { apiErrorInterceptor } from '../../api/interceptors/api-error.interceptor';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { Session } from '../models/auth.models';
import { AuthStore } from './auth.store';

describe('Authentication', () => {
  let auth: AuthStore;
  let http: HttpClient;
  let server: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(AuthStore);
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    server.verify();
  });

  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  function session(accessToken: string, userId = 'sara'): Session {
    const user = { id: userId, userName: userId, displayName: userId, email: `${userId}@test` };
    return { accessToken, isAdministrator: false, user: { ...user, bio: null, avatarUrl: null } };
  }

  /** Lets promise chains continue until they send their next request. */
  async function next(url: string) {
    return vi.waitFor(() => server.expectOne(url));
  }

  async function signIn(accessToken = 'first', userId = 'sara') {
    const login = auth.login({ login: userId, password: 'test' });
    (await next('/api/auth/login')).flush(session(accessToken, userId));
    await login;
  }

  function token(request: { request: { headers: { get(name: string): string | null } } }) {
    return request.request.headers.get('Authorization');
  }

  it('signs in and keeps the access token out of storage', async () => {
    await signIn('secret');

    expect(auth.isSignedIn()).toBe(true);
    expect(auth.user()?.userName).toBe('sara');
    expect(JSON.stringify({ ...localStorage })).not.toContain('secret');
  });

  it('signs in after registering', async () => {
    const registration = auth.register({
      userName: 'sara',
      displayName: 'Sara',
      email: 'sara@test',
      password: 'test',
    });
    (await next('/api/auth/register')).flush({}, { status: 201, statusText: 'Created' });
    const login = await next('/api/auth/login');
    expect(login.request.body).toEqual({ login: 'sara', password: 'test' });
    login.flush(session('first'));
    await registration;

    expect(auth.isSignedIn()).toBe(true);
  });

  it('sends the token to our API only', async () => {
    await signIn();

    http.get('/api/users/me').subscribe();
    http.get('https://example.com/api/').subscribe();
    http.get('//example.com/api/').subscribe();

    expect(token(server.expectOne('/api/users/me'))).toBe('Bearer first');
    expect(token(server.expectOne('https://example.com/api/'))).toBeNull();
    expect(token(server.expectOne('//example.com/api/'))).toBeNull();
  });

  it('refreshes once for requests that fail together, then repeats them', async () => {
    await signIn();
    const results = Promise.all([
      firstValueFrom(http.get('/api/a')),
      firstValueFrom(http.get('/api/b')),
    ]);
    server.expectOne('/api/a').flush(null, unauthorized);
    server.expectOne('/api/b').flush(null, unauthorized);

    (await next('/api/auth/refresh')).flush(session('second'));

    const a = await next('/api/a');
    const b = await next('/api/b');
    expect([token(a), token(b)]).toEqual(['Bearer second', 'Bearer second']);
    a.flush('a');
    b.flush('b');
    expect(await results).toEqual(['a', 'b']);
  });

  it('repeats a late failure without another refresh', async () => {
    await signIn('first');
    const result = firstValueFrom(http.get('/api/slow'));
    const slow = server.expectOne('/api/slow');
    await signIn('second');

    slow.flush(null, unauthorized);

    const repeated = await next('/api/slow');
    expect(token(repeated)).toBe('Bearer second');
    repeated.flush('done');
    expect(await result).toBe('done');
  });

  it('never repeats a request as a different user', async () => {
    await signIn('first', 'sara');
    const result = firstValueFrom(http.put('/api/users/me', {}));
    const update = server.expectOne('/api/users/me');
    await signIn('second', 'omar');

    update.flush(null, unauthorized);

    await expect(result).rejects.toMatchObject({ status: 401 });
  });

  it('gives up when the new token is rejected as well', async () => {
    await signIn();
    const result = firstValueFrom(http.get('/api/a'));
    server.expectOne('/api/a').flush(null, unauthorized);
    (await next('/api/auth/refresh')).flush(session('second'));
    (await next('/api/a')).flush(null, unauthorized);

    await expect(result).rejects.toMatchObject({ code: 'unauthorized' });
  });

  it('signs out when the session has ended', async () => {
    await signIn();
    const result = firstValueFrom(http.get('/api/a'));
    server.expectOne('/api/a').flush(null, unauthorized);
    (await next('/api/auth/refresh')).flush({ code: 'auth.invalid_refresh_token' }, unauthorized);

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(auth.isSignedIn()).toBe(false);
    expect(localStorage.getItem('signed-in-user')).toBeNull();
  });

  it('stays signed in when the refresh cannot reach the server', async () => {
    await signIn();
    const result = firstValueFrom(http.get('/api/a'));
    server.expectOne('/api/a').flush(null, unauthorized);
    (await next('/api/auth/refresh')).error(new ProgressEvent('error'));

    await expect(result).rejects.toMatchObject({ code: 'network' });
    expect(auth.isSignedIn()).toBe(true);
  });

  it('does not contact the server on a first visit', async () => {
    await auth.restore();

    expect(auth.isSignedIn()).toBe(false);
  });

  it('restores the session of an earlier visit', async () => {
    localStorage.setItem('signed-in-user', 'sara');
    const restored = auth.restore();
    (await next('/api/auth/refresh')).flush(session('first'));
    await restored;

    expect(auth.user()?.id).toBe('sara');
  });

  it('tries again when another request was refreshing the same session', async () => {
    localStorage.setItem('signed-in-user', 'sara');
    const restored = auth.restore();
    const conflict = { status: 409, statusText: 'Conflict' };
    (await next('/api/auth/refresh')).flush({ code: 'auth.refresh_in_progress' }, conflict);
    (await next('/api/auth/refresh')).flush(session('first'));
    await restored;

    expect(auth.isSignedIn()).toBe(true);
  });

  it('only signs out once the server has ended the session', async () => {
    await signIn();
    const failed = auth.logout();
    (await next('/api/auth/logout')).error(new ProgressEvent('error'));
    await expect(failed).rejects.toMatchObject({ code: 'network' });
    expect(auth.isSignedIn()).toBe(true);

    const logout = auth.logout();
    (await next('/api/auth/logout')).flush(null, { status: 204, statusText: 'No Content' });
    await logout;
    expect(auth.isSignedIn()).toBe(false);
  });

  it('follows another tab that signs out or changes the user', async () => {
    await signIn('first', 'sara');
    const change = (newValue: string | null) =>
      window.dispatchEvent(new StorageEvent('storage', { key: 'signed-in-user', newValue }));

    localStorage.setItem('signed-in-user', 'omar');
    change('omar');
    expect(auth.isSignedIn()).toBe(false);
    (await next('/api/auth/refresh')).flush(session('second', 'omar'));
    await vi.waitFor(() => expect(auth.user()?.id).toBe('omar'));

    change(null);
    expect(auth.isSignedIn()).toBe(false);
  });
});
