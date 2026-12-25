import { linkify } from './linkify';

describe('linkify', () => {
  const links = (text: string) =>
    linkify(text)
      .filter((part) => part.url !== null)
      .map((part) => [part.text, part.url]);

  it.each([
    ['https://a.example/x?y=1#z', 'https://a.example/x?y=1#z', 'https://a.example/x?y=1#z'],
    ['see www.a.example now', 'www.a.example', 'https://www.a.example/'],
    ['شوف https://a.example/x، تمام؟', 'https://a.example/x', 'https://a.example/x'],
    ['(https://a.example/x).', 'https://a.example/x', 'https://a.example/x'],
    ['https://a.example/x_(y)', 'https://a.example/x_(y)', 'https://a.example/x_(y)'],
  ])('finds the address in "%s"', (text, shown, url) => {
    expect(links(text)).toEqual([[shown, url]]);
  });

  it.each([
    'Hello',
    'javascript:alert(1)',
    'data:text/html,x',
    'https://',
    'https://bank.example@evil.example',
    'a.b',
  ])('leaves "%s" alone', (text) => {
    expect(linkify(text)).toEqual([{ text, url: null }]);
  });

  it('ends an address at an invisible character', () => {
    expect(links('https://a.example/\u202egnp.exe')).toEqual([
      ['https://a.example/', 'https://a.example/'],
    ]);
  });

  it('keeps the whole text', () => {
    const text = '  one https://a.example,\n\nwww.b.example two ';

    expect(
      linkify(text)
        .map((part) => part.text)
        .join(''),
    ).toBe(text);
  });
});
