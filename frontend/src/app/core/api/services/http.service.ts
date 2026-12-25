import { HttpClient, HttpEventType, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, filter, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** The parts of a path below the API. Each one is encoded, so an id can never change the path. */
export type ApiPath = readonly [string, ...string[]];

export interface RequestOptions {
  /** Parameters without a value are left out. */
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  /** In milliseconds, for requests that need more or less time than usual. */
  readonly timeout?: number;
}

export interface UploadProgress<T> {
  /** From 0 to 1. */
  readonly progress: number;
  /** The answer of the server, or null while the upload is running. */
  readonly result: T | null;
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

  getFile(path: ApiPath, { query, timeout }: RequestOptions = {}): Observable<Blob> {
    return this.http.get(toUrl(path), {
      params: toParams(query),
      responseType: 'blob',
      timeout: timeout ?? environment.requestTimeout,
    });
  }

  /** Sends a file, and tells how far it is. The last value has the result. */
  upload<T>(
    path: ApiPath,
    file: File,
    { query, timeout }: RequestOptions = {},
  ): Observable<UploadProgress<T>> {
    const body = new FormData();
    body.append('file', file);
    return this.http
      .post<T>(toUrl(path), body, {
        params: toParams(query),
        timeout: timeout ?? environment.requestTimeout,
        observe: 'events',
        reportUploadProgress: true,
      })
      .pipe(
        map((event) => {
          switch (event.type) {
            case HttpEventType.UploadProgress:
              return { progress: event.total ? event.loaded / event.total : 0, result: null };
            case HttpEventType.Response:
              return { progress: 1, result: event.body };
            default:
              return null;
          }
        }),
        filter((progress) => progress !== null),
      );
  }

  private request<T>(
    method: string,
    path: ApiPath,
    body: unknown,
    { query, timeout = environment.requestTimeout }: RequestOptions = {},
  ): Observable<T> {
    return this.http.request<T>(method, toUrl(path), { body, params: toParams(query), timeout });
  }
}

function toUrl(path: ApiPath): string {
  return [environment.apiUrl, ...path.map(encodeURIComponent)].join('/');
}

function toParams(query: RequestOptions['query'] = {}): HttpParams {
  let params = new HttpParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) {
      params = params.set(name, value);
    }
  }
  return params;
}
