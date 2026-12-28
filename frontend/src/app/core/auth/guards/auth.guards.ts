import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AuthStore } from '../stores/auth.store';

const START_PAGE = '/chats';

/** Sends visitors to the login page, which brings them back afterwards. */
export const signedInGuard: CanActivateFn = (_route, state) =>
  inject(AuthStore).isSignedIn() || loginUrl(inject(Router), state.url);

/** Everybody else could open the page, but would only see errors. */
export const administratorGuard: CanActivateFn = () =>
  inject(AuthStore).isAdministrator() || inject(Router).parseUrl(START_PAGE);

/** Keeps signed-in users away from the login and registration pages. */
export const signedOutGuard: CanActivateFn = (route) =>
  !inject(AuthStore).isSignedIn() ||
  inject(Router).parseUrl(returnUrl(route.queryParamMap.get('returnUrl')));

export function loginUrl(router: Router, returnTo: string): UrlTree {
  return router.createUrlTree(['/login'], {
    queryParams: returnTo === START_PAGE ? {} : { returnUrl: returnTo },
  });
}

/** The address comes from the URL, so anything that is not a path in this application is ignored. */
export function returnUrl(requested: string | null): string {
  return requested !== null && /^\/(?![/\\])/.test(requested) ? requested : START_PAGE;
}
