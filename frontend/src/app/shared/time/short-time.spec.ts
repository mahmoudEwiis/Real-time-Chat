import { shortTime } from './short-time';

describe('shortTime', () => {
  // Without a zone, so these are local times wherever the tests run.
  const now = new Date('2030-06-15T18:00:00');

  it.each([
    ['2030-06-15T09:05:00', /^9:05\sAM$/],
    ['2030-06-14T23:59:00', /^Jun 14$/],
    ['2029-12-31T12:00:00', /^12\/31\/2029$/],
  ])('shortens %s', (date, expected) => {
    expect(shortTime(date, 'en', now)).toMatch(expected);
  });

  it('uses Arabic words with Latin digits', () => {
    expect(shortTime('2030-06-14T12:00:00', 'ar', now)).toBe('14 يونيو');
  });
});
