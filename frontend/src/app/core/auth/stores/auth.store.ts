import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, retry, throwError, timer } from 'rxjs';
import { ApiError } from '../../api/models/api-error';
import { HttpService } from '../../api/services/http.service';
import { LoginRequest, RegisterRequest, Session, User } from '../models/auth.models';

/**
 * Holds the id of the signed-in user. It is not a credential: it tells a new page whether
 * there is a session to restore, and tells other tabs when somebody signs in or out.
 */
const STORAGE_KEY = 'signed-in-user';

const REQUEST_TIMEOUT = 15_000;
const CONFLICT_RETRY_DELAY = 500;

/**
 * The signed-in user. The access token only lives in memory, and the refresh token is in
 * a cookie that scripts cannot read, so neither can be taken from storage.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly http = inject(HttpService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly current = signal<Session | null>(null);
  private refreshing: Promise<Session | null> | null = null;

  private readonly restoreFailure = signal<unknown>(null);

  readonly session = this.current.asReadonly();
  readonly user = computed(() => this.current()?.user ?? null);
  /** Why the session of an earlier visit could not be continued, although it may still exist. */
  readonly restoreError = this.restoreFailure.asReadonly();
  readonly isSignedIn = computed(() => this.current() !== null);
  readonly isAdministrator = computed(() => this.current()?.isAdministrator === true);

  constructor() {
    this.window?.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        void this.followOtherTab(event.newValue);
      }
    });
  }

  /** Continues the session of an earlier visit, if there is one. Never fails. */
  async restore(): Promise<void> {
    if (!this.hasRememberedUser()) {
      return;
    }

    try {
      await this.refresh();
    } catch (error) {
      // The server cannot be reached. The user stays remembered for the next attempt.
      this.restoreFailure.set(error);
    }
  }

  async login(request: LoginRequest): Promise<void> {
    await this.exclusively(async () => {
      this.start(await firstValueFrom(this.http.post<Session>(['auth', 'login'], request)));
    });
  }

  async register(request: RegisterRequest): Promise<void> {
    await firstValueFrom(this.http.post(['auth', 'register'], request));
    await this.login({ login: request.userName, password: request.password });
  }

  /** Fails when the server cannot be reached, because the session would still be active there. */
  async logout(): Promise<void> {
    await this.exclusively(async () => {
      await firstValueFrom(this.http.post(['auth', 'logout']));
      this.end();
    });
  }

  /** Replaces the user's details after they were edited. */
  updateUser(user: User): void {
    this.current.update((session) =>
      session?.user.id === user.id ? { ...session, user } : session,
    );
  }

  /**
   * Finds the session to repeat a request with after the server rejected its access token.
   * Returns null when the user is signed out, or when somebody else has signed in since.
   */
  async renew(rejected: Session): Promise<Session | null> {
    const session = this.current();
    const next =
      session?.accessToken === rejected.accessToken || session === null
        ? await this.refresh()
        : session;

    return next?.user.id === rejected.user.id ? next : null;
  }

  /** Requests that fail together share one refresh, since each refresh token works only once. */
  private refresh(): Promise<Session | null> {
    this.refreshing ??= this.exclusively(() => this.requestRefresh()).finally(() => {
      this.refreshing = null;
    });

    return this.refreshing;
  }

  private async requestRefresh(): Promise<Session | null> {
    try {
      const session = await firstValueFrom(
        this.http.post<Session>(['auth', 'refresh'], null, { timeout: REQUEST_TIMEOUT }).pipe(
          retry({
            count: 1,
            delay: (error: unknown) =>
              error instanceof ApiError && error.code === 'auth.refresh_in_progress'
                ? timer(CONFLICT_RETRY_DELAY)
                : throwError(() => error),
          }),
        ),
      );
      this.start(session);
      return session;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        this.end();
        return null;
      }
      throw error;
    }
  }

  /** All tabs share one refresh cookie, so only one of them may change it at a time. */
  private exclusively<T>(action: () => Promise<T>): Promise<T> {
    const locks = this.window?.navigator.locks as LockManager | undefined;
    return locks ? locks.request('auth-session', action) : action();
  }

  private async followOtherTab(userId: string | null): Promise<void> {
    if (userId === (this.user()?.id ?? null)) {
      return;
    }

    this.current.set(null);
    if (userId !== null) {
      await this.restore();
    }
  }

  private start(session: Session): void {
    this.restoreFailure.set(null);
    this.current.set(session);
    try {
      localStorage.setItem(STORAGE_KEY, session.user.id);
    } catch {
      // Storage is blocked: other tabs find out with their next request.
    }
  }

  private end(): void {
    this.current.set(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage is blocked, so there is nothing to remove.
    }
  }

  private hasRememberedUser(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) !== null;
    } catch {
      // Unknown, so let the server decide.
      return true;
    }
  }
}
