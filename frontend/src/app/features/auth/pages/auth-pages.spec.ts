import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { apiErrorInterceptor } from '../../../core/api/interceptors/api-error.interceptor';
import { AuthStore } from '../../../core/auth/stores/auth.store';
import { TranslationKey } from '../../../core/i18n/models/translation.models';
import en from '../../../core/i18n/translations/en.json';
import { provideFakeHub } from '../../../../testing/fake-hub';

describe('Authentication pages', () => {
  let server: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideFakeHub(),
      ],
    });
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // The start page loads its list, which these tests are not about.
    server.match((request) => request.url === '/api/conversations');
    server.verify();
  });

  const sara = {
    'display-name': 'سارة',
    'user-name': 'sara',
    email: 'sara@example.test',
    'new-password': 'long enough',
  };
  const session = { accessToken: 'token', user: { id: '1', displayName: 'سارة' } };

  async function open(url: string) {
    const { fixture } = await RouterTestingHarness.create(url);
    const page = fixture.nativeElement as HTMLElement;
    // Focus only moves to elements that are in the document.
    document.body.append(page);
    const input = (id: string) => page.querySelector<HTMLInputElement>(`#${id}`)!;

    return {
      page,
      input,
      stable: () => fixture.whenStable(),
      message: (id: string) => page.querySelector(`#${id}-message`)?.textContent?.trim() ?? '',
      async fill(values: Record<string, string>) {
        for (const [id, value] of Object.entries(values)) {
          input(id).value = value;
          input(id).dispatchEvent(new Event('input', { bubbles: true }));
          input(id).dispatchEvent(new Event('blur'));
        }
        await fixture.whenStable();
      },
      async submit() {
        page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
        await fixture.whenStable();
      },
    };
  }

  const text = (key: TranslationKey) => expect.stringContaining(en[key]) as string;
  const next = (url: string) => vi.waitFor(() => server.expectOne(url));
  const conflict = { status: 409, statusText: 'Conflict' };

  it('signs in and opens the chats', async () => {
    const form = await open('/login');
    await form.fill({ login: 'sara', 'current-password': 'secret' });
    await form.submit();

    const request = await next('/api/auth/login');
    expect(request.request.body).toEqual({ login: 'sara', password: 'secret' });
    expect(form.page.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled).toBe(true);
    request.flush(session);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/chats'));
    expect(TestBed.inject(AuthStore).isSignedIn()).toBe(true);
  });

  it('explains a rejected sign-in and allows another try', async () => {
    const form = await open('/login');
    await form.fill({ login: 'sara', 'current-password': 'wrong' });
    await form.submit();
    (await next('/api/auth/login')).flush(
      { code: 'auth.invalid_credentials' },
      { status: 401, statusText: 'Unauthorized' },
    );

    await vi.waitFor(() =>
      expect(form.page.querySelector('[role=alert]')?.textContent).toEqual(
        text('errors.auth.invalid_credentials'),
      ),
    );
    await form.submit();
    (await next('/api/auth/login')).flush(session);
  });

  it('sends nothing while fields are missing, and focuses the first of them', async () => {
    const form = await open('/register');
    await form.fill({ 'display-name': 'سارة' });
    await form.submit();

    expect(form.message('user-name')).toEqual(text('validation.required'));
    expect(form.message('display-name')).toEqual(text('field.display_name_hint'));
    expect(document.activeElement?.id).toBe('user-name');
    expect(form.input('user-name').getAttribute('aria-invalid')).toBe('true');
  });

  it('does not complain about a field that was only visited', async () => {
    const form = await open('/register');

    form.input('email').dispatchEvent(new Event('blur'));
    await form.stable();

    expect(form.message('email')).toBe('');
    expect(form.input('email').getAttribute('aria-invalid')).toBe('false');
  });

  it.each([
    ['display-name', '   ', 'This field is required.'],
    ['user-name', 'ab', 'Use at least 3 characters.'],
    ['user-name', 'سارة', en['validation.user_name']],
    ['email', 'sara', en['validation.email']],
    ['new-password', 'short', 'Use at least 8 characters.'],
  ])('rejects %s "%s"', async (id, value, message) => {
    const form = await open('/register');

    await form.fill({ [id]: value });

    expect(form.message(id)).toContain(message);
  });

  it('registers, signs in and opens the chats', async () => {
    const form = await open('/register');
    await form.fill(sara);
    await form.submit();

    const registration = await next('/api/auth/register');
    expect(registration.request.body).toEqual({
      displayName: 'سارة',
      userName: 'sara',
      email: 'sara@example.test',
      password: 'long enough',
    });
    registration.flush({}, { status: 201, statusText: 'Created' });
    (await next('/api/auth/login')).flush(session);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/chats'));
  });

  it('shows a taken user name at its field until it is changed', async () => {
    const form = await open('/register');
    await form.fill(sara);
    await form.submit();
    (await next('/api/auth/register')).flush({ code: 'auth.user_name_taken' }, conflict);

    await vi.waitFor(() =>
      expect(form.message('user-name')).toEqual(text('errors.auth.user_name_taken')),
    );
    expect(document.activeElement?.id).toBe('user-name');

    await form.fill({ 'user-name': 'sara.2' });
    expect(form.message('user-name')).toEqual(text('field.user_name_hint'));
  });

  it('can reveal the password', async () => {
    const form = await open('/login');
    const toggle = form.page.querySelector<HTMLButtonElement>('[aria-pressed]')!;
    expect(form.input('current-password').type).toBe('password');

    toggle.click();
    await form.stable();

    expect(form.input('current-password').type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });
});
