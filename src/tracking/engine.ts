/* Turns Android's raw usage events into screen time per day, per app and per hour.
 *
 * Model (kept deliberately simple, because simple = predictable):
 * - One app is "on screen" at a time: the last app whose activity RESUMED. It stays on screen
 *   until all of its resumed activities PAUSE/STOP, or another app resumes.
 * - Time only counts while the screen is ON and UNLOCKED (screen off or sitting on the lock
 *   screen never counts, even if an app forgot to report a pause).
 * - Home-screen launchers (and System UI) are not apps you "use", so their time isn't counted.
 * - Intervals are split at local midnight and at every local quarter hour (DST-safe), so time
 *   sections like "School 8:30–3:30" can be worked out later.
 */

export const EV = {
  RESUMED: 1,
  PAUSED: 2,
  SCREEN_ON: 15,
  SCREEN_OFF: 16,
  KEYGUARD_SHOWN: 17,
  KEYGUARD_HIDDEN: 18,
  STOPPED: 23,
  SHUTDOWN: 26,
  STARTUP: 27,
} as const;

export interface RawEvent {
  t: number;
  type: number;
  pkg: string;
  cls: string;
}

export interface AppUsage {
  ms: number;
  /** Times the app came to the screen from another app / the home screen */
  opens: number;
  /** Time per local quarter-hour slot (key = hour*4 + quarter, only slots that were used) */
  q?: Record<number, number>;
}

export interface DaySummary {
  key: string;
  /** Total screen time (ms): time any counted app was on screen, screen on + unlocked */
  total: number;
  apps: Record<string, AppUsage>;
  /** Times the phone was unlocked */
  unlocks: number;
  /** First unlock of the day (ms timestamp) */
  firstUnlock: number | null;
  /** Screen time per local hour (index = hour of day) */
  hourly: number[];
  /** False while the day is still going */
  complete: boolean;
  /** False when Android's records don't reach back to the start of this day (numbers may be too low) */
  covered: boolean;
  computedAt: number;
}

/** A pause → resume of the same app within this gap is one visit (moving between its screens). */
const SAME_APP_HOP_MS = 2000;

/** Packages never counted as app time, besides home-screen launchers passed in by the caller. */
export const ALWAYS_EXCLUDED = ['android', 'com.android.systemui'];

export const dayKey = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const startOfDay = (ts: number) => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

export const addDays = (dayStart: number, n: number) => {
  const d = new Date(dayStart);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
};

const nextQuarter = (ts: number) => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), Math.floor(d.getMinutes() / 15) * 15 + 15).getTime();
};

/** Quarter-hour slot of the day (0–95) for a timestamp, in local time. */
export const slotOf = (ts: number) => {
  const d = new Date(ts);
  return d.getHours() * 4 + Math.floor(d.getMinutes() / 15);
};

function emptyDay(key: string, complete: boolean, covered: boolean, now: number): DaySummary {
  return { key, total: 0, apps: {}, unlocks: 0, firstUnlock: null, hourly: Array(24).fill(0), complete, covered, computedAt: now };
}

export interface SummarizeOptions {
  /** First day to report (any time within it) */
  from: number;
  /** Current time: nothing is counted after it */
  now: number;
  /** Extra packages to ignore (home-screen launchers) */
  exclude?: Iterable<string>;
  /** Earliest timestamp Android had any record for (from the native query); used for `covered` */
  firstAny?: number;
}

/**
 * Summarise every day from `from` up to `now`. `events` should start a while before `from`
 * (the caller queries ~12h earlier) so we know what was on screen when the first day began.
 */
export function summarize(input: RawEvent[], opts: SummarizeOptions): Map<string, DaySummary> {
  const { now } = opts;
  const exclude = new Set([...ALWAYS_EXCLUDED, ...(opts.exclude ?? [])]);
  const events = input.slice().sort((a, b) => a.t - b.t);
  const firstDay = startOfDay(opts.from);
  const firstData = Math.min(opts.firstAny ?? Infinity, events.length ? events[0].t : Infinity);

  const days = new Map<string, DaySummary>();
  for (let d = firstDay; d <= now; d = addDays(d, 1)) {
    const end = addDays(d, 1);
    days.set(dayKey(d), emptyDay(dayKey(d), end <= now, firstData <= d, now));
  }

  // Starting state, inferred from the first event of each kind we see.
  const firstScreen = events.find((e) => e.type === EV.SCREEN_ON || e.type === EV.SCREEN_OFF);
  const firstLock = events.find((e) => e.type === EV.KEYGUARD_SHOWN || e.type === EV.KEYGUARD_HIDDEN);
  const hasLockEvents = !!firstLock;
  let screenOn = firstScreen ? firstScreen.type === EV.SCREEN_OFF : true;
  let locked = firstLock ? firstLock.type === EV.KEYGUARD_HIDDEN : false;
  let current: { pkg: string; classes: Set<string> } | null = null;
  // Inside one app, Android pauses the old screen just before resuming the new one.
  // Remember who just left so that hop isn't counted as a fresh "open".
  let lastLeft: { pkg: string; t: number } | null = null;
  let segStart = events.length ? events[0].t : now;

  const credit = (pkg: string, a: number, b: number) => {
    const lo = Math.max(a, firstDay);
    const hi = Math.min(b, now);
    for (let s = lo; s < hi; ) {
      const e = Math.min(nextQuarter(s), hi);
      const day = days.get(dayKey(s));
      if (day) {
        const ms = e - s;
        const slot = slotOf(s);
        day.total += ms;
        day.hourly[slot >> 2] += ms;
        const app = (day.apps[pkg] ??= { ms: 0, opens: 0 });
        app.ms += ms;
        const q = (app.q ??= {});
        q[slot] = (q[slot] ?? 0) + ms;
      }
      s = e;
    }
  };

  const flush = (t: number) => {
    if (t > segStart && current && screenOn && !locked && !exclude.has(current.pkg)) credit(current.pkg, segStart, t);
    segStart = Math.max(segStart, t);
  };

  for (const ev of events) {
    if (ev.t > now) break;
    flush(ev.t);
    switch (ev.type) {
      case EV.RESUMED: {
        if (current && current.pkg === ev.pkg) {
          current.classes.add(ev.cls);
        } else {
          const sameAppHop = lastLeft !== null && lastLeft.pkg === ev.pkg && ev.t - lastLeft.t <= SAME_APP_HOP_MS;
          current = { pkg: ev.pkg, classes: new Set([ev.cls]) };
          if (!sameAppHop && !exclude.has(ev.pkg) && ev.t >= firstDay) {
            const day = days.get(dayKey(ev.t));
            if (day) (day.apps[ev.pkg] ??= { ms: 0, opens: 0 }).opens++;
          }
        }
        break;
      }
      case EV.PAUSED:
      case EV.STOPPED: {
        if (current && current.pkg === ev.pkg) {
          current.classes.delete(ev.cls);
          if (current.classes.size === 0) {
            lastLeft = { pkg: current.pkg, t: ev.t };
            current = null;
          }
        }
        break;
      }
      case EV.SCREEN_ON:
        screenOn = true;
        break;
      case EV.SCREEN_OFF:
        screenOn = false;
        break;
      case EV.KEYGUARD_SHOWN:
        locked = true;
        break;
      case EV.KEYGUARD_HIDDEN: {
        locked = false;
        const day = ev.t >= firstDay ? days.get(dayKey(ev.t)) : undefined;
        if (day) {
          day.unlocks++;
          if (day.firstUnlock === null) day.firstUnlock = ev.t;
        }
        break;
      }
      case EV.SHUTDOWN:
        current = null;
        screenOn = false;
        break;
      case EV.STARTUP:
        current = null;
        screenOn = true;
        locked = hasLockEvents;
        break;
    }
  }
  flush(now);

  // Drop apps that were opened but got no measurable time (e.g. resumed then instantly left).
  for (const day of days.values()) {
    for (const [pkg, u] of Object.entries(day.apps)) if (u.ms < 1000 && u.opens === 0) delete day.apps[pkg];
  }
  return days;
}

/** Apps sorted by time, most used first. */
export function topApps(day: DaySummary): [string, AppUsage][] {
  return Object.entries(day.apps)
    .filter(([, u]) => u.ms >= 1000)
    .sort((a, b) => b[1].ms - a[1].ms);
}

/** "3h 12m", "45m", "<1m" */
export function fmtDur(ms: number): string {
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return ms > 0 ? '<1m' : '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
