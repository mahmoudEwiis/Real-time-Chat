import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { I18nService } from '../../i18n/services/i18n.service';
import en from '../../i18n/translations/en.json';
import { ApiError } from '../models/api-error';
import { apiErrorInterceptor } from './api-error.interceptor';
import { ErrorMessage, errorKey } from '../components/error-message/error-message';

describe('API errors', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
  });

  async function fail(status: number, body: object | string | null): Promise<ApiError> {
    const result = firstValueFrom(TestBed.inject(HttpClient).get('/api/test'));
    const request = TestBed.inject(HttpTestingController).expectOne('/api/test');
    if (status === 0) {
      request.error(new ProgressEvent('error'));
    } else {
      request.flush(body, { status, statusText: 'Failed' });
    }
    return result.then(
      () => Promise.reject(new Error('The request should fail.')),
      (error: ApiError) => error,
    );
  }

  it('keeps the code of the server', async () => {
    const error = await fail(409, { status: 409, code: 'auth.email_taken' });

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'auth.email_taken', invalidFields: [] });
  });

  it('lists the fields that failed validation', async () => {
    const error = await fail(400, { errors: { email: ['Invalid.'], password: ['Too short.'] } });

    expect(error).toMatchObject({ code: 'validation', invalidFields: ['email', 'password'] });
  });

  it.each([
    [0, 'network'],
    [401, 'unauthorized'],
    [418, 'unknown'],
    [429, 'rate_limited'],
    [502, 'server'],
  ])('derives a code from status %i without a problem body', async (status, code) => {
    expect((await fail(status, '<html>Bad gateway</html>')).code).toBe(code);
  });

  it.each([
    'auth.email_taken',
    'auth.invalid_credentials',
    'auth.invalid_refresh_token',
    'auth.locked_out',
    'auth.refresh_in_progress',
    'auth.session_not_found',
    'auth.suspended',
    'auth.user_name_taken',
    'rate_limited',
    'users.invalid_avatar',
    'users.not_found',
  ])('has a message for the server code %s', (code) => {
    expect(errorKey(new ApiError(400, code))).toBe(`errors.${code}`);
  });

  it.each([new ApiError(400, 'something.new'), new ApiError(400, 'constructor'), new Error('Bug')])(
    'uses the general message for anything else',
    (error) => {
      expect(errorKey(error)).toBe('errors.unknown');
    },
  );

  it('shows the message in the current language and removes it when solved', async () => {
    const fixture = TestBed.createComponent(ErrorMessage);
    const alert = () =>
      (fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent?.trim();
    fixture.componentRef.setInput('error', null);
    await fixture.whenStable();
    expect(alert()).toBe('');

    fixture.componentRef.setInput('error', new ApiError(0, 'network'));
    await fixture.whenStable();
    expect(alert()).toBe(en['errors.network']);

    await TestBed.inject(I18nService).select('ar');
    await fixture.whenStable();
    expect(alert()).toContain('الخادم');

    fixture.componentRef.setInput('error', null);
    await fixture.whenStable();
    expect(alert()).toBe('');
  });
});
