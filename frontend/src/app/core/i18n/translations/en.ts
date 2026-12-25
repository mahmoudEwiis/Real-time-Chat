/** The reference dictionary: its keys are the only keys the application can use. */
export const en = {
  'app.name': 'Real-time Chat',
  'errors.auth.email_taken': 'This email is already registered.',
  'errors.auth.invalid_credentials': 'The user name, email or password is incorrect.',
  'errors.auth.invalid_refresh_token': 'Your session has ended. Sign in again.',
  'errors.auth.locked_out': 'Too many failed attempts. Try again in a few minutes.',
  'errors.auth.refresh_in_progress': 'Your session was just refreshed. Try again.',
  'errors.auth.session_not_found': 'This device is already signed out.',
  'errors.auth.user_name_taken': 'This user name is already taken.',
  'errors.forbidden': 'You are not allowed to do this.',
  'errors.network': 'Could not reach the server. Check your connection and try again.',
  'errors.not_found': 'This is no longer available.',
  'errors.rate_limited': 'Too many requests. Wait a moment and try again.',
  'errors.server': 'Something went wrong on our side. Try again later.',
  'errors.unauthorized': 'Sign in to continue.',
  'errors.unknown': 'Something went wrong. Try again.',
  'errors.users.invalid_avatar': 'Choose a JPEG, PNG or WebP image of up to 5 MB.',
  'errors.users.not_found': 'This user does not exist.',
  'errors.validation': 'Check the information you entered and try again.',
  'home.tagline': 'Conversations that keep up with you.',
  'language.label': 'Language',
  'theme.label': 'Theme',
  'theme.system': 'System',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
} as const;

export type TranslationKey = keyof typeof en;
export type Translations = Readonly<Record<TranslationKey, string>>;
