import { Language } from '../../core/i18n/i18n.service';

// The rest of the interface uses Latin digits in Arabic too.
const LOCALES: Readonly<Record<Language, string>> = { en: 'en', ar: 'ar-u-nu-latn' };

/** The time for today, the day for this year, and the full date for anything older. */
export function shortTime(isoDate: string, language: Language, now = new Date()): string {
  const date = new Date(isoDate);
  const thisYear = date.getFullYear() === now.getFullYear();

  const options: Intl.DateTimeFormatOptions =
    date.toDateString() === now.toDateString()
      ? { hour: 'numeric', minute: '2-digit' }
      : thisYear
        ? { day: 'numeric', month: 'short' }
        : { day: 'numeric', month: 'numeric', year: 'numeric' };

  return new Intl.DateTimeFormat(LOCALES[language], options).format(date);
}
