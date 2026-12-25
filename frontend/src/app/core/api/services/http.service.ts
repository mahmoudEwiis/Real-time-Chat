import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** The parts of a path below the API. Each one is encoded, so an id can never change the path. */
export type ApiPath = readonly [string, ...string[]];

export interface RequestOptions {
  /** Parameters without a value are left out. */
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  /** In milliseconds, for requests that need more or less time than usual. */
  readonly timeout?: number;
}

/**
 * The only way to call our API. The interceptors sign the requests, renew expired sessions, and
 * turn every failure into an ApiError, which ErrorMessage can explain to the user.
 */
@Injectable({ providedIn: 'root' })
export class HttpService {
  private readonly http = inject(HttpClient);

  get<T>(path: ApiPath, options?: RequestOptions): Observable<T> {
    return this.request<T>('GET', path, undefined, options);
  }

  post<T>(path: ApiPath, body: unknown = null, options?: RequestOptions): Observable<T> {
    return this.request<T>('POST', path, body, options);
  }

  put<T>(path: ApiPath, body: unknown = null, options?: RequestOptions): Observable<T> {
    return this.request<T>('PUT', path, body, options);
  }

  delete<T>(path: ApiPath, options?: RequestOptions): Observable<T> {
    return this.request<T>('DELETE', path, undefined, options);
  }

  private request<T>(
    method: string,
    path: ApiPath,
    body: unknown,
    { query = {}, timeout = environment.requestTimeout }: RequestOptions = {},
  ): Observable<T> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(query)) {
      if (value !== undefined) {
        params = params.set(name, value);
      }
    }

    const url = [environment.apiUrl, ...path.map(encodeURIComponent)].join('/');
    return this.http.request<T>(method, url, { body, params, timeout });
  }
}
