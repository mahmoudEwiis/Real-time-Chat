import { fileSize } from './file-size';

describe('fileSize', () => {
  it.each([
    [1, '1 byte'],
    [999, '999 bytes'],
    [1000, '1 kB'],
    [1536, '1.5 kB'],
    [1024 * 1023, '1 MB'],
    [20 * 1024 * 1024, '20 MB'],
  ])('describes %i bytes as %s', (bytes, expected) => {
    expect(fileSize(bytes, 'en')).toBe(expected);
  });

  it('uses the language of the interface with Latin digits', () => {
    expect(fileSize(1536, 'ar')).toMatch(/^1[.٫]5 /);
  });
});
