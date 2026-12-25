import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiError } from '../models/api-error';
import { apiErrorInterceptor } from '../interceptors/api-error.interceptor';
import { HttpService } from './http.service';

describe('HttpService', () => {
  let http: HttpService;
  let server: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpService);
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => server.verify());

  it('sends a body and returns the answer', async () => {
    const answer = firstValueFrom(http.put<string>(['users', 'me'], { bio: 'Hi' }));

    const { request, flush } = capture('/api/users/me');
    expect(request.method).toBe('PUT');
    expect(request.body).toEqual({ bio: 'Hi' });
    flush('saved');
    await expect(answer).resolves.toBe('saved');
  });

  it('encodes every part of the path', () => {
    http.get(['groups', '../users?x=1', 'members']).subscribe();

    capture('/api/groups/..%2Fusers%3Fx%3D1/members').flush([]);
  });

  it('leaves out query parameters without a value', () => {
    http.get(['conversations'], { query: { cursor: undefined, after: 0 } }).subscribe();

    capture('/api/conversations?after=0').flush([]);
  });

  it('never waits forever, unless a request needs its own limit', () => {
    http.get(['users']).subscribe();
    http.delete(['users', 'me'], { timeout: 5 }).subscribe();

    const usual = capture('/api/users');
    const special = capture('/api/users/me');
    expect(usual.request.timeout).toBe(environment.requestTimeout);
    expect(special.request.timeout).toBe(5);
    usual.flush([]);
    special.flush(null);
  });

  it('reports failures as an ApiError', async () => {
    const answer = firstValueFrom(http.post(['groups']));

    server
      .expectOne('/api/groups')
      .flush({ code: 'groups.full' }, { status: 409, statusText: 'Conflict' });

    const error: unknown = await answer.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'groups.full' });
    expect((error as ApiError).cause).toBeInstanceOf(HttpErrorResponse);
  });

  function capture(url: string) {
    const call = server.expectOne((request) => request.urlWithParams === url);
    return { request: call.request, flush: (body: string | object | null) => call.flush(body) };
  }
});
