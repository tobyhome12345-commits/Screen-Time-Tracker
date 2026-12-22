import { addDays, dayKey, startOfDay, type DaySummary } from './engine';

/* Streak = days in a row under your daily limit.
   - Today counts while you're still under; going over breaks it (a new one starts tomorrow).
   - A day with no saved records breaks the streak (we can't know how it went).
   - Each day is judged against the limit that applied on that day, so changing your limit
     never rewrites past days.
   - A free day (road trip, day out…) pauses the streak: it neither breaks it nor adds to it. */

export interface LimitChange {
  /** Day key (YYYY-MM-DD) this limit applies from; '' = from the beginning */
  from: string;
  limitMin: number;
}

export type DayStatus = 'under' | 'over' | 'none' | 'live' | 'live-over' | 'free';

/** How many free days you can use per Monday-Sunday week. */
export const FREE_DAYS_PER_WEEK = 2;

/** Day key of the Monday that starts this day's week. */
export function weekOf(key: string): string {
  const d = new Date(`${key}T00:00:00`);
  return dayKey(addDays(d.getTime(), -((d.getDay() + 6) % 7)));
}

/** Free days still available in the week containing `key` (not counting `key` itself). */
export function freeDaysLeft(freeDays: string[], key: string): number {
  const week = weekOf(key);
  return Math.max(0, FREE_DAYS_PER_WEEK - freeDays.filter((k) => k !== key && weekOf(k) === week).length);
}

/** Limit (minutes) that applied on a given day. */
export function limitOn(key: string, history: LimitChange[], fallback: number): number {
  let out = fallback;
  let found = false;
  for (const h of history) {
    if (h.from <= key) {
      out = h.limitMin;
      found = true;
    }
  }
  return found ? out : (history[0]?.limitMin ?? fallback);
}

/** Record a new limit from `todayKey` on (replacing any change made earlier the same day). */
export function withLimitChange(history: LimitChange[], oldLimit: number, newLimit: number, todayKey: string): LimitChange[] {
  const base = history.length ? history : [{ from: '', limitMin: oldLimit }];
  return [...base.filter((h) => h.from < todayKey), { from: todayKey, limitMin: newLimit }];
}

export function statusOf(day: DaySummary | undefined, limitMin: number, isToday: boolean): DayStatus {
  if (!day) return 'none';
  const over = day.total > limitMin * 60_000;
  if (isToday) return over ? 'live-over' : 'live';
  return over ? 'over' : 'under';
}

export const MILESTONES: { days: number; emoji: string; name: string }[] = [
  { days: 3, emoji: '🌱', name: 'Getting going' },
  { days: 7, emoji: '🔥', name: 'One week' },
  { days: 14, emoji: '⚡', name: 'Two weeks' },
  { days: 30, emoji: '🏅', name: 'One month' },
  { days: 60, emoji: '💎', name: 'Two months' },
  { days: 100, emoji: '👑', name: '100 club' },
  { days: 365, emoji: '🚀', name: 'One year' },
];

export interface Streaks {
  /** Days in a row under the limit, including today while it's still under */
  current: number;
  /** True if today is (so far) part of the streak */
  todayCounts: boolean;
  /** Today is a free day: the streak is paused */
  todayFree: boolean;
  /** Today has gone over the limit */
  todayOver: boolean;
  /** Longest streak ever (including the current one) */
  best: number;
  /** Status of every day from the first saved day to today */
  status: Map<string, DayStatus>;
}

export function computeStreaks(days: Record<string, DaySummary>, history: LimitChange[], currentLimit: number, now = Date.now(), freeDays: string[] = []): Streaks {
  const today = startOfDay(now);
  const keys = Object.keys(days).sort();
  const status = new Map<string, DayStatus>();
  if (!keys.length) return { current: 0, todayCounts: false, todayFree: false, todayOver: false, best: 0, status };

  const free = new Set(freeDays);
  let run = 0;
  let best = 0;
  let d = new Date(keys[0] + 'T00:00:00').getTime();
  for (; d <= today; d = addDays(d, 1)) {
    const k = dayKey(d);
    const s = free.has(k) ? 'free' : statusOf(days[k], limitOn(k, history, currentLimit), d === today);
    status.set(k, s);
    if (s === 'under' || s === 'live') run++;
    else if (s !== 'live-over' && s !== 'free') run = 0;
    best = Math.max(best, run);
  }
  const todayStatus = status.get(dayKey(today)) ?? 'none';
  const todayOver = todayStatus === 'live-over';
  return { current: todayOver ? 0 : run, todayCounts: todayStatus === 'live', todayFree: todayStatus === 'free', todayOver, best, status };
}

/** Next milestone above `n` (or null when they're all done). */
export const nextMilestone = (n: number) => MILESTONES.find((m) => m.days > n) ?? null;
