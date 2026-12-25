export interface TextPart {
  readonly text: string;
  /** Set when the text is an address. */
  readonly url: string | null;
}

// Invisible characters end an address, because they can make it look like another one.
const ADDRESS = /\b(?:https?:\/\/|www\.)[^\s<>"\p{Cc}\p{Cf}]+/giu;
const PUNCTUATION = /[.,:;!?'*_~،؛؟…»”’]$/u;

/** Splits a text at the web addresses in it. All parts together are the same text again. */
export function linkify(text: string): readonly TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const address = withoutEnding(match[0]);
    const url = toUrl(address);
    if (url === null) {
      continue;
    }

    if (match.index > end) {
      parts.push({ text: text.slice(end, match.index), url: null });
    }
    parts.push({ text: address, url });
    end = match.index + address.length;
  }

  if (end < text.length) {
    parts.push({ text: text.slice(end), url: null });
  }
  return parts;
}

/** Removes what belongs to the sentence, such as a full stop or the bracket around the address. */
function withoutEnding(address: string): string {
  let unopened = address.split(')').length - address.split('(').length;
  let result = address;
  for (;;) {
    if (result.endsWith(')') && unopened > 0) {
      unopened--;
    } else if (!PUNCTUATION.test(result)) {
      return result;
    }
    result = result.slice(0, -1);
  }
}

function toUrl(address: string): string | null {
  const url = URL.parse(/^www\./i.test(address) ? `https://${address}` : address);
  // In https://bank.example@evil.example, the part that people notice is only a user name.
  return url === null || url.username !== '' || url.password !== '' ? null : url.href;
}
