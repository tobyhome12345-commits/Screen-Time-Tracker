import { describe, expect, it } from 'vitest';
import { paceFor, weekRecap } from '../src/tracking/insights';
import type { DaySummary } from '../src/tracking/engine';

const MIN = 60_000;
const NOW = new Date('2026-12-22T15:30:00').getTime(); // a Tuesday

/** hours: { hour: minutes } */
const day = (key: string, hours: Record<number, number>, extra: Partial<DaySummary> = {}): DaySummary => {
  const hourly = Array.from({ length: 24 }, (_, h) => (hours[h] ?? 0) * MIN);
  const total = hourly.reduce((a, b) => a + b, 0);
  return {
    key,
    total,
    apps: { tube: { ms: total * 0.75, opens: 3 }, chat: { ms: total * 0.25, opens: 1 } },
    unlocks: 10,
    firstUnlock: null,
    hourly,
    complete: true,
    covered: true,
    computedAt: 0,
    ...extra,
  };
};
const map = (...list: DaySummary[]) => Object.fromEntries(list.map((d) => [d.key, d]));
const usual = { 9: 60, 15: 40, 20: 60 };

describe('paceFor', () => {
  const past = [day('2026-12-19', usual), day('2026-12-20', usual), day('2026-12-21', usual)];
  const today = day('2026-12-22', { 9: 30, 15: 10 }, { complete: false });

  it('compares with a usual day up to this minute, and adds the usual rest of the day', () => {
    const p = paceFor(map(...past, today), [], NOW)!;
    expect(p.usualNow).toBe(80 * MIN); // 9am hour + half of the 3pm hour
    expect(p.projected).toBe((40 + 80) * MIN);
    expect(p.usual).toHaveLength(25);
    expect(p.usual[24]).toBe(160 * MIN);
    expect(p.basedOn).toBe(3);
  });

  it('needs 3 full days, and skips free, partial and older days', () => {
    expect(paceFor(map(...past.slice(1), today), [], NOW)).toBeNull();
    expect(paceFor(map(...past, today), ['2026-12-20'], NOW)).toBeNull();
    expect(paceFor(map(...past.slice(1), day('2026-12-19', usual, { covered: false }), today), [], NOW)).toBeNull();
    expect(paceFor(map(...past.slice(1), day('2026-12-07', usual), today), [], NOW)).toBeNull();
    expect(paceFor(map(...past.slice(1), day('2026-12-08', usual), today), [], NOW)?.basedOn).toBe(3);
  });
});

describe('weekRecap', () => {
  const s = { limitMin: 180, limitHistory: [], freeDays: ['2026-12-19'] };
  const week = [
    day('2026-12-14', { 20: 60 }),
    day('2026-12-16', { 20: 50, 21: 200 }),
    day('2026-12-19', { 9: 90, 10: 90, 11: 90, 20: 30 }),
    day('2026-12-20', { 20: 120 }),
  ];

  it('covers last Monday to Sunday only', () => {
    const r = weekRecap(map(day('2026-12-13', { 1: 600 }), ...week, day('2026-12-21', { 1: 600 })), s, NOW)!;
    expect(r.key).toBe('2026-12-14');
    expect(r.week).toHaveLength(7);
    expect(r.tracked).toBe(4);
    expect(r.total).toBe((60 + 250 + 300 + 120) * MIN);
    expect(r.lightest.key).toBe('2026-12-14');
    expect(r.busiest.key).toBe('2026-12-19');
    expect(r.apps[0][0]).toBe('tube');
    expect(r.peakHour).toBe(20);
    expect(r.unlocks).toBe(40);
    // The free day isn't judged against the limit
    expect([r.under, r.judged]).toEqual([2, 3]);
    expect(r.change).toBeNull();
  });

  it('is still last week on a Sunday night, and moves on at midnight on Monday', () => {
    const days = map(...week);
    expect(weekRecap(days, s, new Date('2026-12-27T23:59:00').getTime())?.key).toBe('2026-12-14');
    expect(weekRecap(days, s, new Date('2026-12-28T00:01:00').getTime())).toBeNull();
    expect(weekRecap(days, s, new Date('2026-12-20T23:59:00').getTime())).toBeNull();
  });

  it('compares daily averages with the week before when that has 3 days', () => {
    const before = ['2026-12-08', '2026-12-09', '2026-12-10'].map((k) => day(k, { 12: 365 / 4 }));
    expect(weekRecap(map(...before, ...week), s, NOW)!.change).toBeCloseTo(1);
  });
});
