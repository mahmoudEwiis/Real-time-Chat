import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Session } from '../models/auth.models';
import { AuthStore } from '../stores/auth.store';

/** Signs requests to our API, and repeats them once with a new access token when theirs expired. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  // Other origins must never receive the token, and the auth endpoints work without it.
  const { apiUrl, hubUrl } = environment;
  const isOurs = request.url.startsWith(`${apiUrl}/`) || request.url.startsWith(`${hubUrl}/`);
  if (!isOurs || request.url.startsWith(`${apiUrl}/auth/`)) {
    return next(request);
  }

  const auth = inject(AuthStore);
  const session = auth.session();
  if (session === null) {
    return next(request);
  }

  return next(sign(request, session)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }

      return from(auth.renew(session)).pipe(
        switchMap((renewed) =>
          renewed === null ? throwError(() => error) : next(sign(request, renewed)),
        ),
      );
    }),
  );
};

function sign(request: HttpRequest<unknown>, session: Session): HttpRequest<unknown> {
  return request.clone({ setHeaders: { Authorization: `Bearer ${session.accessToken}` } });
}
