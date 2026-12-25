import { Language } from '../../core/i18n/services/i18n.service';

// The rest of the interface uses Latin digits in Arabic too.
export const LOCALES: Readonly<Record<Language, string>> = { en: 'en', ar: 'ar-u-nu-latn' };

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

export function clockTime(isoDate: string, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoDate));
}

/** "Today" and "yesterday" in words, or null for any other day. */
export function relativeDay(isoDate: string, language: Language, now = new Date()): string | null {
  const day = new Date(isoDate).toDateString();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const offset = day === now.toDateString() ? 0 : day === yesterday.toDateString() ? -1 : undefined;

  return offset === undefined
    ? null
    : new Intl.RelativeTimeFormat(LOCALES[language], { numeric: 'auto' }).format(offset, 'day');
}

/** "Today" and "yesterday" in words, any other day as a date. */
export function dayName(isoDate: string, language: Language, now = new Date()): string {
  const date = new Date(isoDate);

  return (
    relativeDay(isoDate, language, now) ??
    new Intl.DateTimeFormat(LOCALES[language], {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    }).format(date)
  );
}
