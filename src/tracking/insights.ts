import { addDays, dayKey, startOfDay, type DaySummary } from './engine';
import { limitOn, weekOf, type LimitChange } from './streaks';

/* Things worked out from saved days: how today compares with a usual day, and last week's recap. */

const HOUR = 3600_000;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** Finished days with full records; the only ones fair to compare with. */
const solid = (d?: DaySummary): d is DaySummary => !!d && d.complete && d.covered;

export interface Pace {
  /** Usual screen time by this time of day */
  usualNow: number;
  /** Where today ends up if the rest of it goes like a usual day */
  projected: number;
  /** Running total of a usual day at each hour mark (25 points, 0 to 24) */
  usual: number[];
  /** How many days "usual" is based on */
  basedOn: number;
}

/** Compares today with the last two weeks. Null until there are 3 full days to compare with. */
export function paceFor(days: Record<string, DaySummary>, freeDays: string[], now: number): Pace | null {
  const today = startOfDay(now);
  const past = Array.from({ length: 14 }, (_, i) => days[dayKey(addDays(today, -1 - i))]).filter((d) => solid(d) && !freeDays.includes(d.key)) as DaySummary[];
  if (past.length < 3) return null;
  const perHour = Array.from({ length: 24 }, (_, h) => sum(past.map((d) => d.hourly[h])) / past.length);
  const usual = [0];
  perHour.forEach((v, h) => usual.push(usual[h] + v));
  const at = new Date(now);
  const h = at.getHours();
  const usualNow = usual[h] + (perHour[h] * (at.getMinutes() * 60_000 + at.getSeconds() * 1000)) / HOUR;
  return { usualNow, projected: (days[dayKey(today)]?.total ?? 0) + usual[24] - usualNow, usual, basedOn: past.length };
}

export interface Recap {
  /** Monday of the week it covers */
  key: string;
  week: { ts: number; day?: DaySummary }[];
  /** How many days have data */
  tracked: number;
  total: number;
  avg: number;
  /** Change in daily average from the week before (0.1 = 10% more), if that week has enough days */
  change: number | null;
  apps: [string, number][];
  lightest: DaySummary;
  busiest: DaySummary;
  peakHour: number;
  unlocks: number;
  under: number;
  /** Days judged against the limit (free days aren't) */
  judged: number;
}

/** Last full Monday-Sunday week. Null if fewer than 3 of its days were saved. */
export function weekRecap(days: Record<string, DaySummary>, s: { limitMin: number; limitHistory: LimitChange[]; freeDays: string[] }, now: number): Recap | null {
  const monday = addDays(new Date(`${weekOf(dayKey(now))}T00:00:00`).getTime(), -7);
  const weekFrom = (start: number) => Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((ts) => ({ ts, day: days[dayKey(ts)] as DaySummary | undefined }));
  const finished = (week: { day?: DaySummary }[]) => week.map((d) => d.day).filter((d): d is DaySummary => !!d && d.complete);
  const week = weekFrom(monday);
  const list = finished(week);
  if (list.length < 3) return null;
  const before = finished(weekFrom(addDays(monday, -7))).filter(solid);
  const total = sum(list.map((d) => d.total));
  const avg = total / list.length;
  const beforeAvg = before.length >= 3 ? sum(before.map((d) => d.total)) / before.length : 0;
  const apps = new Map<string, number>();
  for (const d of list) for (const [p, u] of Object.entries(d.apps)) apps.set(p, (apps.get(p) ?? 0) + u.ms);
  const hours = Array.from({ length: 24 }, (_, h) => sum(list.map((d) => d.hourly[h])));
  const judged = list.filter((d) => !s.freeDays.includes(d.key));
  return {
    key: dayKey(monday),
    week,
    tracked: list.length,
    total,
    avg,
    change: beforeAvg ? (avg - beforeAvg) / beforeAvg : null,
    apps: [...apps].filter(([, v]) => v >= 60_000).sort((a, b) => b[1] - a[1]),
    lightest: list.reduce((a, b) => (b.total < a.total ? b : a)),
    busiest: list.reduce((a, b) => (b.total > a.total ? b : a)),
    peakHour: hours.indexOf(Math.max(...hours)),
    unlocks: sum(list.map((d) => d.unlocks)),
    under: judged.filter((d) => d.total <= limitOn(d.key, s.limitHistory, s.limitMin) * 60_000).length,
    judged: judged.length,
  };
}
