import type { DaySummary } from './engine';

/* Time sections: named parts of the day ("School", "Bedtime"…). Each one runs from its start
   time until the next section starts, wrapping round midnight, so together they always cover
   the whole day. Times are in minutes after midnight, on a 15-minute grid (that's how finely
   the tracker records when each app was used). */

export interface Section {
  id: string;
  name: string;
  emoji: string;
  /** Minutes after midnight, multiple of 15 */
  start: number;
}

export const DEFAULT_SECTIONS: Section[] = [
  { id: 'night', name: 'Night', emoji: '🌙', start: 0 },
  { id: 'morning', name: 'Morning', emoji: '🌅', start: 7 * 60 },
  { id: 'school', name: 'School', emoji: '🏫', start: 8 * 60 + 30 },
  { id: 'after', name: 'After school', emoji: '🎒', start: 15 * 60 + 30 },
  { id: 'evening', name: 'Evening', emoji: '🍕', start: 18 * 60 },
  { id: 'bedtime', name: 'Bedtime', emoji: '🛏️', start: 21 * 60 + 30 },
];

export const SECTION_EMOJIS = ['🌙', '🌅', '☀️', '🏫', '📚', '🎒', '⚽', '🍕', '🎮', '📺', '🛏️', '🚌', '🏠', '🎧', '💤', '⭐'];

/** Sections in time order with their end (minutes; may be > 1440 when wrapping past midnight). */
export function withEnds(sections: Section[]): (Section & { end: number })[] {
  const list = sections.slice().sort((a, b) => a.start - b.start);
  return list.map((s, i) => ({ ...s, end: i + 1 < list.length ? list[i + 1].start : list[0].start + 1440 }));
}

/** Is a quarter-hour slot (0–95) inside a section? */
export const slotIn = (slot: number, s: { start: number; end: number }) => {
  const m = slot * 15;
  return (m >= s.start && m < s.end) || (s.end > 1440 && m < s.end - 1440);
};

export interface SectionUsage {
  section: Section & { end: number };
  total: number;
  apps: [string, number][];
}

/** Screen time and apps per section for a day (days saved before sections existed show nothing). */
export function sectionUsage(day: DaySummary | undefined, sections: Section[]): SectionUsage[] {
  const list = withEnds(sections);
  const out: SectionUsage[] = list.map((section) => ({ section, total: 0, apps: [] }));
  if (!day) return out;
  const perApp = out.map(() => new Map<string, number>());
  for (const [pkg, u] of Object.entries(day.apps)) {
    if (!u.q) continue;
    for (const [k, ms] of Object.entries(u.q)) {
      const i = list.findIndex((s) => slotIn(Number(k), s));
      if (i < 0) continue;
      out[i].total += ms;
      perApp[i].set(pkg, (perApp[i].get(pkg) ?? 0) + ms);
    }
  }
  out.forEach((o, i) => (o.apps = [...perApp[i]].filter(([, ms]) => ms >= 1000).sort((a, b) => b[1] - a[1])));
  return out;
}

/** Which section a moment falls in. */
export function sectionAt(ts: number, sections: Section[]) {
  const d = new Date(ts);
  const slot = d.getHours() * 4 + Math.floor(d.getMinutes() / 15);
  return withEnds(sections).find((s) => slotIn(slot, s));
}

/** "8:30am" style clock for minutes after midnight. */
export function fmtClock(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 || 12;
  return `${h12}${mm ? ':' + String(mm).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`;
}
