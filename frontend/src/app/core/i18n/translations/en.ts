/** The reference dictionary: its keys are the only keys the application can use. */
export const en = {
  'app.name': 'Real-time Chat',
  'home.tagline': 'Conversations that keep up with you.',
  'language.label': 'Language',
  'theme.label': 'Theme',
  'theme.system': 'System',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
} as const;

export type TranslationKey = keyof typeof en;
export type Translations = Readonly<Record<TranslationKey, string>>;
