import en from '../translations/en.json';

/** The English file is the reference: its keys are the only ones the application can use. */
export type TranslationKey = keyof typeof en;
export type Translations = Readonly<Record<TranslationKey, string>>;
