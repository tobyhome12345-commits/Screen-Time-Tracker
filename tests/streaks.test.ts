import { describe, expect, it } from 'vitest';
import { computeStreaks, freeDaysLeft, limitOn, nextMilestone, withLimitChange } from '../src/tracking/streaks';
import type { DaySummary } from '../src/tracking/engine';

const H = 3600_000;
const NOW = new Date('2026-12-21T15:00:00').getTime();

const day = (key: string, hours: number, complete = true): DaySummary => ({
  key,
  total: hours * H,
  apps: {},
  unlocks: 0,
  firstUnlock: null,
  hourly: Array(24).fill(0),
  complete,
  covered: true,
  computedAt: 0,
});

const days = (list: [string, number][]) => Object.fromEntries(list.map(([k, h]) => [k, day(k, h, k !== '2026-12-21')]));

describe('streaks (limit 4h)', () => {
  it('counts days in a row under the limit, including today while it is still under', () => {
    const st = computeStreaks(
      days([
        ['2026-12-16', 5],
        ['2026-12-17', 3],
        ['2026-12-18', 2],
        ['2026-12-19', 4], // exactly on the limit still counts
        ['2026-12-20', 1],
        ['2026-12-21', 2],
      ]),
      [],
      240,
      NOW,
    );
    expect(st.current).toBe(5);
    expect(st.todayCounts).toBe(true);
    expect(st.best).toBe(5);
    expect(st.status.get('2026-12-16')).toBe('over');
    expect(st.status.get('2026-12-21')).toBe('live');
  });

  it('going over today breaks it, but best keeps the old run', () => {
    const st = computeStreaks(
      days([
        ['2026-12-18', 2],
        ['2026-12-19', 2],
        ['2026-12-20', 2],
        ['2026-12-21', 4.5],
      ]),
      [],
      240,
      NOW,
    );
    expect(st.current).toBe(0);
    expect(st.todayOver).toBe(true);
    expect(st.best).toBe(3);
  });

  it('a missing day breaks the streak', () => {
    const st = computeStreaks(
      days([
        ['2026-12-17', 1],
        ['2026-12-18', 1],
        // 19th missing
        ['2026-12-20', 1],
        ['2026-12-21', 1],
      ]),
      [],
      240,
      NOW,
    );
    expect(st.status.get('2026-12-19')).toBe('none');
    expect(st.current).toBe(2);
    expect(st.best).toBe(2);
  });

  it('changing the limit only applies from that day on', () => {
    // Limit was 2h, then changed to 4h on the 20th.
    const history = withLimitChange([], 120, 240, '2026-12-20');
    expect(limitOn('2026-12-19', history, 240)).toBe(120);
    expect(limitOn('2026-12-20', history, 240)).toBe(240);
    const st = computeStreaks(
      days([
        ['2026-12-19', 3], // over the 2h limit it had then
        ['2026-12-20', 3],
        ['2026-12-21', 3],
      ]),
      history,
      240,
      NOW,
    );
    expect(st.status.get('2026-12-19')).toBe('over');
    expect(st.current).toBe(2);
  });

  it('changing the limit twice in a day keeps just the last one', () => {
    let h = withLimitChange([], 240, 180, '2026-12-21');
    h = withLimitChange(h, 180, 120, '2026-12-21');
    expect(h).toEqual([
      { from: '', limitMin: 240 },
      { from: '2026-12-21', limitMin: 120 },
    ]);
  });

  it('next milestone', () => {
    expect(nextMilestone(0)?.days).toBe(3);
    expect(nextMilestone(7)?.days).toBe(14);
    expect(nextMilestone(400)).toBeNull();
  });
});

describe('free days', () => {
  const list: [string, number][] = [
    ['2026-12-17', 2],
    ['2026-12-18', 2],
    ['2026-12-19', 9], // road trip
    ['2026-12-20', 2],
    ['2026-12-21', 2],
  ];

  it('pauses the streak: a big day neither breaks it nor adds to it', () => {
    expect(computeStreaks(days(list), [], 240, NOW).current).toBe(2);
    const st = computeStreaks(days(list), [], 240, NOW, ['2026-12-19']);
    expect(st.status.get('2026-12-19')).toBe('free');
    expect(st.current).toBe(4);
    expect(st.best).toBe(4);
  });

  it('covers a day with no records too', () => {
    const st = computeStreaks(days(list.filter(([k]) => k !== '2026-12-19')), [], 240, NOW, ['2026-12-19']);
    expect(st.current).toBe(4);
  });

  it('today: going way over keeps the streak', () => {
    const today: [string, number][] = [...list.slice(3, 4), ['2026-12-21', 11]];
    expect(computeStreaks(days(today), [], 240, NOW).current).toBe(0);
    const st = computeStreaks(days(today), [], 240, NOW, ['2026-12-21']);
    expect(st).toMatchObject({ current: 1, todayFree: true, todayOver: false, todayCounts: false });
  });

  it('does not rescue a streak that a different day broke', () => {
    const st = computeStreaks(
      days([
        ['2026-12-18', 2],
        ['2026-12-19', 9],
        ['2026-12-20', 9],
        ['2026-12-21', 2],
      ]),
      [],
      240,
      NOW,
      ['2026-12-19'],
    );
    expect(st.current).toBe(1);
  });

  it('two per Monday-Sunday week, fresh ones every Monday', () => {
    const used = ['2026-12-14', '2026-12-20']; // Monday and Sunday of the same week
    expect(freeDaysLeft([], '2026-12-16')).toBe(2);
    expect(freeDaysLeft(used, '2026-12-16')).toBe(0);
    expect(freeDaysLeft(used, '2026-12-20')).toBe(1); // its own slot doesn't count against it
    expect(freeDaysLeft(used, '2026-12-21')).toBe(2);
    expect(freeDaysLeft(used, '2026-12-13')).toBe(2);
    // Weeks across a month end and a clock change (UK clocks go back on Sun 25 Oct 2026)
    expect(freeDaysLeft(['2026-10-19', '2026-10-25'], '2026-10-24')).toBe(0);
    expect(freeDaysLeft(['2026-10-19', '2026-10-25'], '2026-10-26')).toBe(2);
    expect(freeDaysLeft(['2026-11-30'], '2026-12-06')).toBe(1);
  });
});
