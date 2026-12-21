import { describe, expect, it } from 'vitest';
import { DEFAULT_SECTIONS, fmtClock, sectionAt, sectionUsage, withEnds, type Section } from '../src/tracking/sections';
import type { DaySummary } from '../src/tracking/engine';

const MIN = 60_000;
const slot = (h: number, m = 0) => h * 4 + Math.floor(m / 15);

const day = (apps: DaySummary['apps']): DaySummary => ({
  key: '2026-12-20',
  total: Object.values(apps).reduce((s, a) => s + a.ms, 0),
  apps,
  unlocks: 0,
  firstUnlock: null,
  hourly: Array(24).fill(0),
  complete: true,
  covered: true,
  computedAt: 0,
});

describe('time sections', () => {
  it('each section runs until the next one starts, and the last wraps past midnight', () => {
    const list = withEnds(DEFAULT_SECTIONS);
    expect(list.map((s) => [s.id, s.start, s.end])).toEqual([
      ['night', 0, 420],
      ['morning', 420, 510],
      ['school', 510, 930],
      ['after', 930, 1080],
      ['evening', 1080, 1290],
      ['bedtime', 1290, 1440],
    ]);
  });

  it('puts every app minute in the right section', () => {
    const d = day({
      yt: { ms: 45 * MIN, opens: 2, q: { [slot(8, 15)]: 15 * MIN, [slot(8, 30)]: 15 * MIN, [slot(22)]: 15 * MIN } },
      snap: { ms: 10 * MIN, opens: 1, q: { [slot(12)]: 10 * MIN } },
    });
    const u = Object.fromEntries(sectionUsage(d, DEFAULT_SECTIONS).map((s) => [s.section.id, s]));
    expect(u.morning.total).toBe(15 * MIN); // 8:15 slot
    expect(u.school.total).toBe(25 * MIN); // 8:30 slot + noon
    expect(u.school.apps).toEqual([
      ['yt', 15 * MIN],
      ['snap', 10 * MIN],
    ]);
    expect(u.bedtime.total).toBe(15 * MIN);
    expect(u.night.total).toBe(0);
    // Sections always add up to the whole day
    expect(Object.values(u).reduce((s, x) => s + x.total, 0)).toBe(d.total);
  });

  it('handles a section that wraps round midnight', () => {
    const sections: Section[] = [
      { id: 'day', name: 'Day', emoji: '☀️', start: 7 * 60 },
      { id: 'night', name: 'Night', emoji: '🌙', start: 22 * 60 },
    ];
    const d = day({ a: { ms: 30 * MIN, opens: 1, q: { [slot(23)]: 15 * MIN, [slot(2)]: 15 * MIN } } });
    const u = sectionUsage(d, sections);
    expect(u.find((s) => s.section.id === 'night')!.total).toBe(30 * MIN);
    expect(sectionAt(new Date(2026, 11, 20, 3, 0).getTime(), sections)!.id).toBe('night');
    expect(sectionAt(new Date(2026, 11, 20, 9, 0).getTime(), sections)!.id).toBe('day');
  });

  it('days saved before sections existed just show nothing', () => {
    const u = sectionUsage(day({ a: { ms: 30 * MIN, opens: 1 } }), DEFAULT_SECTIONS);
    expect(u.every((s) => s.total === 0)).toBe(true);
  });

  it('formats clock times', () => {
    expect([fmtClock(0), fmtClock(510), fmtClock(720), fmtClock(1290), fmtClock(1440)]).toEqual(['12am', '8:30am', '12pm', '9:30pm', '12am']);
  });
});
