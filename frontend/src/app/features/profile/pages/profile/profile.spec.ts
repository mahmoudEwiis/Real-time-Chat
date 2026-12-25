import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiErrorInterceptor } from '../../../../core/api/interceptors/api-error.interceptor';
import { User } from '../../../../core/auth/models/auth.models';
import { AuthStore } from '../../../../core/auth/stores/auth.store';
import en from '../../../../core/i18n/translations/en.json';
import { Profile } from './profile';

describe('Profile', () => {
  let server: HttpTestingController;
  const sara: User = {
    id: '1',
    userName: 'sara',
    displayName: 'sara',
    email: 'sara@example.test',
    bio: null,
    avatarUrl: null,
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => server.verify());

  async function open(user: User = sara) {
    const auth = TestBed.inject(AuthStore);
    const login = auth.login({ login: 'sara', password: 'test' });
    (await vi.waitFor(() => server.expectOne('/api/auth/login'))).flush({ accessToken: 't', user });
    await login;

    const fixture = TestBed.createComponent(Profile);
    const page = fixture.nativeElement as HTMLElement;
    document.body.append(page);
    await fixture.whenStable();

    return {
      auth,
      page,
      stable: () => fixture.whenStable(),
      button: (label: string) =>
        [...page.querySelectorAll('button')].find((item) => item.textContent?.trim() === label),
      async type(id: string, value: string) {
        const field = page.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await fixture.whenStable();
      },
      async choose(file: File) {
        const input = page.querySelector<HTMLInputElement>('input[type=file]')!;
        Object.defineProperty(input, 'files', { configurable: true, value: [file] });
        input.dispatchEvent(new Event('change'));
        await fixture.whenStable();
      },
    };
  }

  it('saves the details and shows what the server stored', async () => {
    const { auth, page, stable, button, type } = await open();
    await type('display-name', '  Sara Ali ');
    await type('bio', 'مرحبا');
    button(en['profile.save'])!.click();

    const request = server.expectOne({ method: 'PUT', url: '/api/users/me' });
    expect(request.request.body).toEqual({ displayName: '  Sara Ali ', bio: 'مرحبا' });
    request.flush({ ...sara, displayName: 'Sara Ali', bio: 'مرحبا' });

    await vi.waitFor(() => expect(page.textContent).toContain(en['profile.saved']));
    expect(page.querySelector<HTMLInputElement>('#display-name')!.value).toBe('Sara Ali');
    expect(auth.user()?.displayName).toBe('Sara Ali');

    await type('bio', 'مرحبا!');
    await stable();
    expect(page.textContent).not.toContain(en['profile.saved']);
  });

  it('does not save an empty name', async () => {
    const { page, stable, button, type } = await open();
    await type('display-name', '   ');
    button(en['profile.save'])!.click();
    await stable();

    expect(page.querySelector('#display-name-message')?.textContent).toContain(
      en['validation.required'],
    );
  });

  it('uploads and removes a photo', async () => {
    const { auth, page, button, choose } = await open();
    expect(page.querySelector('app-avatar')?.textContent?.trim()).toBe('S');
    expect(button(en['avatar.remove'])).toBeUndefined();

    const photo = new File(['image'], 'me.png', { type: 'image/png' });
    await choose(photo);
    const upload = server.expectOne({ method: 'PUT', url: '/api/users/me/avatar' });
    expect((upload.request.body as FormData).get('file')).toBeInstanceOf(File);
    upload.flush({ ...sara, avatarUrl: '/api/avatars/7' });
    await vi.waitFor(() =>
      expect(page.querySelector('app-avatar img')?.getAttribute('src')).toBe('/api/avatars/7'),
    );

    button(en['avatar.remove'])!.click();
    server.expectOne({ method: 'DELETE', url: '/api/users/me/avatar' }).flush(sara);
    await vi.waitFor(() => expect(auth.user()?.avatarUrl).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(page.querySelector('[type=file]')));
  });

  it.each([
    ['another type', new File(['x'], 'me.gif', { type: 'image/gif' })],
    ['a large file', new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'x', { type: 'image/png' })],
  ])('rejects %s without uploading it', async (_name, file) => {
    const { page, choose } = await open();

    await choose(file);

    expect(page.textContent).toContain(en['errors.users.invalid_avatar']);
  });

  it('explains a failed upload', async () => {
    const { page, choose } = await open();
    await choose(new File(['not an image'], 'me.png', { type: 'image/png' }));

    server
      .expectOne('/api/users/me/avatar')
      .flush({ code: 'users.invalid_avatar' }, { status: 400, statusText: 'Bad Request' });

    await vi.waitFor(() => expect(page.textContent).toContain(en['errors.users.invalid_avatar']));
    expect(page.textContent).not.toContain(en['avatar.uploading']);
  });
});
