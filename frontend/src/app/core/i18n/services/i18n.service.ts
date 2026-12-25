import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { TranslationKey, Translations } from '../models/translation.models';
import en from '../translations/en.json';

export type Language = 'en' | 'ar';
export type TranslationParams = Readonly<Record<string, string | number>>;

const STORAGE_KEY = 'language';

const DIRECTIONS: Readonly<Record<Language, 'ltr' | 'rtl'>> = { en: 'ltr', ar: 'rtl' };

/** English is bundled as the fallback; other languages are only downloaded when they are used. */
const LOADERS: Readonly<Record<Language, () => Promise<Translations>>> = {
  en: () => Promise.resolve(en),
  ar: () => import('../translations/ar.json').then((module) => module.default),
};

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<{ language: Language; translations: Translations }>({
    language: 'en',
    translations: en,
  });
  private latestRequest = 0;

  /** Translates a key. Reads a signal, so templates update when the language changes. */
  readonly t = (key: TranslationKey, params: TranslationParams = {}): string =>
    this.current().translations[key].replace(/\{(\w+)\}/g, (placeholder, name: string) =>
      String(params[name] ?? placeholder),
    );

  language(): Language {
    return this.current().language;
  }

  /** Runs before the application renders, so users never see the wrong language first. */
  async initialize(): Promise<void> {
    try {
      await this.use(this.preferred());
    } catch {
      // The dictionary could not be downloaded. English is already in place.
    }
  }

  async select(language: Language): Promise<void> {
    await this.use(language);

    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage is blocked: the language still applies until the page is closed.
    }
  }

  private async use(language: Language): Promise<void> {
    const request = ++this.latestRequest;
    const translations = await LOADERS[language]();

    // A slow download must not replace a language that was chosen after it.
    if (request !== this.latestRequest) {
      return;
    }

    this.document.documentElement.lang = language;
    this.document.documentElement.dir = DIRECTIONS[language];
    this.current.set({ language, translations });
  }

  private preferred(): Language {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage is blocked: use the browser's languages.
    }

    const candidates = [stored, ...(this.document.defaultView?.navigator.languages ?? [])];
    for (const candidate of candidates) {
      const language = candidate?.split('-')[0].toLowerCase();
      if (language === 'en' || language === 'ar') {
        return language;
      }
    }

    return 'en';
  }
}
