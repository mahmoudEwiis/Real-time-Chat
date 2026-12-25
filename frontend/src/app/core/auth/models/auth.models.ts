export interface User {
  readonly id: string;
  readonly userName: string;
  readonly displayName: string;
  readonly email: string;
  readonly bio: string | null;
  readonly avatarUrl: string | null;
}

export interface Session {
  readonly accessToken: string;
  readonly user: User;
}

export interface LoginRequest {
  /** The user name or the email. */
  readonly login: string;
  readonly password: string;
}

export interface RegisterRequest {
  readonly userName: string;
  readonly displayName: string;
  readonly email: string;
  readonly password: string;
}
