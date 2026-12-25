import { HttpClient } from '@angular/common/http';
import { InjectionToken, inject } from '@angular/core';
import {
  HttpRequest,
  HttpResponse,
  HubConnection,
  HubConnectionBuilder,
  LogLevel,
  HttpClient as SignalRHttpClient,
} from '@microsoft/signalr';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthStore } from '../../auth/stores/auth.store';

/** The parts of a connection that the application uses. */
export interface LiveHub extends Pick<HubConnection, 'on' | 'onclose' | 'start' | 'stop'> {
  invoke(method: string, ...args: unknown[]): Promise<unknown>;
}

export const CREATE_HUB = new InjectionToken<() => LiveHub>('CREATE_HUB', {
  providedIn: 'root',
  factory: () => {
    const auth = inject(AuthStore);
    const httpClient = new InterceptedHttpClient(inject(HttpClient));

    return () =>
      new HubConnectionBuilder()
        .withUrl(`${environment.hubUrl}/chat`, {
          httpClient,
          accessTokenFactory: () => auth.session()?.accessToken ?? '',
        })
        // Failures are expected while the device is offline, and the page shows them.
        .configureLogging(environment.logLiveConnection ? LogLevel.Warning : LogLevel.None)
        .build();
  },
});

/**
 * Sends the requests of the library through our interceptors. Every connection starts with
 * a request, so an expired access token is renewed there, before the WebSocket needs it.
 */
class InterceptedHttpClient extends SignalRHttpClient {
  constructor(private readonly http: HttpClient) {
    super();
  }

  override async send(request: HttpRequest): Promise<HttpResponse> {
    // The library makes addresses absolute, but the interceptors expect ours to be relative.
    const { pathname, search } = new URL(request.url ?? '', location.href);
    const response = await firstValueFrom(
      this.http.request(request.method ?? 'GET', pathname + search, {
        body: request.content,
        headers: request.headers,
        timeout: request.timeout,
        observe: 'response',
        responseType: 'text',
      }),
    );
    return new HttpResponse(response.status, response.statusText, response.body ?? '');
  }
}
