import { normalizeForSearch, searchSnippet } from './search-text';

describe('search text', () => {
  const marked = (text: string, query: string) =>
    searchSnippet(text, query)
      .map((part) => (part.isMatch ? `[${part.text}]` : part.text))
      .join('');

  it('ignores differences that do not matter', () => {
    expect(normalizeForSearch('أَحْمَد')).toBe(normalizeForSearch('احمد'));
    expect(normalizeForSearch('المدرســـة')).toBe(normalizeForSearch('المدرسه'));
    expect(normalizeForSearch('على ٢٠٢٦ CAFÉ')).toBe(normalizeForSearch('علي 2026 cafe\u0301'));
  });

  it('marks what was found in the original text', () => {
    expect(marked('Lunch? No lunch.', 'LUNCH')).toBe('[Lunch]? No [lunch].');
    expect(marked('وصل أَحْمَدُ إلى المدرسة', 'مدرسه احمد')).toBe('وصل [أَحْمَدُ] إلى ال[مدرسة]');
    expect(marked('abcd', 'bc ab')).toBe('[abc]d');
    expect(marked('😀 İzmir', 'zmir')).toBe('😀 İ[zmir]');
    expect(marked('Nothing', 'x')).toBe('Nothing');
  });

  it('starts near the first match of a long text', () => {
    const text = `${'word '.repeat(50)}the target ${'more '.repeat(100)}`;
    const snippet = marked(text, 'target');

    expect(snippet).toMatch(/^…word .*the \[target\] more/);
    expect(snippet.length).toBeLessThan(210);
    expect(marked(`${'x'.repeat(100)}target`, 'target')).toBe('…[target]');
  });
});
