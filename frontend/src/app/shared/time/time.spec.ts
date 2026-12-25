import { dayName, shortTime } from './time';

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

describe('dayName', () => {
  const now = new Date('2030-01-01T08:00:00');

  it.each([
    ['2030-01-01T00:00:00', 'today'],
    ['2029-12-31T23:59:00', 'yesterday'],
    ['2029-12-30T12:00:00', 'Sunday, December 30, 2029'],
    ['2030-03-05T12:00:00', 'Tuesday, March 5'],
  ])('names the day of %s', (date, expected) => {
    expect(dayName(date, 'en', now)).toBe(expected);
  });
});
