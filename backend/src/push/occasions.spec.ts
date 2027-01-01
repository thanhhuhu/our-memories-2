import { occasions } from './occasions.js';

const START = '2022-05-04';
const titles = (now: string, start = START) =>
  occasions(start, new Date(now)).map((o) => o.title);

describe('occasions', () => {
  it('counts down to the anniversary and celebrates it', () => {
    expect(titles('2026-04-27T01:00:00Z')).toEqual([
      '🗓 Your 4th anniversary is in a week',
    ]);
    expect(titles('2026-05-03T01:00:00Z')).toContain(
      '🗓 Your 4th anniversary is tomorrow',
    );
    expect(titles('2026-05-04T01:00:00Z')).toContain(
      '💕 Happy 4th anniversary!',
    );
  });

  it('uses the day in Vietnam, not in UTC', () => {
    expect(titles('2026-05-03T17:30:00Z')).toContain(
      '💕 Happy 4th anniversary!',
    );
  });

  it('notices every 100 days and the day before', () => {
    expect(titles('2022-08-11T01:00:00Z')).toEqual(['✨ Tomorrow is day 100']);
    expect(titles('2022-08-12T01:00:00Z')).toEqual([
      '🎉 100 days together today!',
    ]);
  });

  it('notices months, and stays quiet on other days and before the start', () => {
    expect(titles('2022-06-04T01:00:00Z')).toEqual([
      '💗 1 months together today',
    ]);
    expect(titles('2022-06-05T01:00:00Z')).toEqual([]);
    expect(titles('2022-05-01T01:00:00Z')).toEqual([]);
    expect(titles('2026-06-05T01:00:00Z', 'not a date')).toEqual([]);
  });

  it('celebrates Feb 29 on Feb 28 in other years', () => {
    expect(titles('2025-02-28T01:00:00Z', '2024-02-29')).toContain(
      '💕 Happy 1st anniversary!',
    );
  });
});
