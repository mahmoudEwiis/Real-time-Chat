/** A piece of a text. Matches are what the user has searched for. */
export interface TextPart {
  readonly text: string;
  readonly isMatch: boolean;
}

/** About as much as fits before the match in one line. */
const LEAD = 30;
const MAX_LENGTH = 200;

// The same rules as in the database function normalize_for_search.
const LETTERS = 'آأإٱةىیک٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
const REPLACEMENTS = 'اااا\u0647\u064A\u064A\u064301234567890123456789';
/** Tatweel, which stretches words, and the marks above and below letters. */
const IGNORED = /\u0640|[\u064B-\u0655]|\u0670/;

/** Removes differences that do not matter in a search: case, Arabic marks and similar letters. */
export function normalizeForSearch(text: string): string {
  return [...text.normalize('NFC')].map(normalizeCharacter).join('');
}

/** The part of a text around the first match, divided into matches and what is between them. */
export function searchSnippet(original: string, query: string): readonly TextPart[] {
  const text = original.normalize('NFC');
  const matches = findMatches(text, query);
  const start = snippetStart(text, matches[0]?.start ?? 0);
  const end = Math.min(text.length, start + MAX_LENGTH);

  const parts: TextPart[] = [];
  const add = (from: number, to: number, isMatch: boolean) => {
    if (from < to) {
      parts.push({ text: text.slice(from, to), isMatch });
    }
  };
  let position = start;
  for (const match of matches.filter((item) => item.start < end)) {
    add(position, match.start, false);
    add(match.start, match.end, true);
    position = match.end;
  }
  add(position, end, false);

  return start === 0 ? parts : [{ text: '…', isMatch: false }, ...parts];
}

function normalizeCharacter(character: string): string {
  const index = LETTERS.indexOf(character);
  return index >= 0 ? REPLACEMENTS[index] : IGNORED.test(character) ? '' : character.toLowerCase();
}

/** Every place where one of the words is, in order and without overlaps. */
function findMatches(text: string, query: string): readonly { start: number; end: number }[] {
  // Characters can disappear, so remember where each one of the result comes from.
  let normalized = '';
  const origins: number[] = [];
  let position = 0;
  for (const character of text) {
    const replacement = normalizeCharacter(character);
    normalized += replacement;
    origins.push(...Array<number>(replacement.length).fill(position));
    position += character.length;
  }

  const found: { start: number; end: number }[] = [];
  for (const word of normalizeForSearch(query).split(/\s+/).filter(Boolean)) {
    let index = normalized.indexOf(word);
    while (index >= 0) {
      const next = index + word.length;
      found.push({ start: origins[index], end: origins[next] ?? text.length });
      index = normalized.indexOf(word, next);
    }
  }

  const merged: { start: number; end: number }[] = [];
  for (const match of found.sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && match.start <= last.end) {
      last.end = Math.max(last.end, match.end);
    } else {
      merged.push(match);
    }
  }
  return merged;
}

/** A little before the match, and at the beginning of a word if there is one nearby. */
function snippetStart(text: string, match: number): number {
  if (match <= LEAD) {
    return 0;
  }

  const lead = text.slice(match - LEAD, match);
  const space = lead.search(/\s/);
  return space >= 0 ? match - LEAD + space + 1 : match;
}
