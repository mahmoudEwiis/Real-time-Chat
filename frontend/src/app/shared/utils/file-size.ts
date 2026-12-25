import { Language } from '../../core/i18n/services/i18n.service';
import { LOCALES } from './time';

const UNITS = ['byte', 'kilobyte', 'megabyte'] as const;

/** A size that is easy to read, like "1.4 MB". */
export function fileSize(bytes: number, language: Language): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }

  return new Intl.NumberFormat(LOCALES[language], {
    style: 'unit',
    unit: UNITS[unit],
    // Few people know the Arabic abbreviations.
    unitDisplay: unit === 0 || language === 'ar' ? 'long' : 'short',
    maximumFractionDigits: value < 10 ? 1 : 0,
  }).format(value);
}
