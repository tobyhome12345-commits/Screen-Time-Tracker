import { useMemo } from 'react';
import type { StoredData } from '../data/store';
import { computeStreaks, type Streaks } from '../tracking/streaks';

/* Every app keeps the same colour on every chart. The 8 colours (CSS vars --c1…--c8, stepped
   separately for light and dark) go to your most-used apps of all time, in order. An app outside
   that top 8 borrows a free colour only in charts where it shows up. Charts show at most 5 apps
   plus "Other", so two apps never share a colour on the same chart. */

export const SLOTS = 8;
export const OTHER = '__other__';
export const colorVar = (slot: number) => `var(--c${slot + 1})`;
export const OTHER_COLOR = 'var(--c-other)';

/** All saved apps, most used (all time) first. */
export function useRanking(data: StoredData): string[] {
  return useMemo(() => {
    const tot = new Map<string, number>();
    for (const d of Object.values(data.days)) for (const [p, u] of Object.entries(d.apps)) tot.set(p, (tot.get(p) ?? 0) + u.ms);
    return [...tot].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  }, [data.days]);
}

/** Colours for the apps shown on one chart (pass at most 8). */
export function colorsFor(pkgs: string[], ranking: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<number>();
  for (const p of pkgs) {
    const r = ranking.indexOf(p);
    if (r >= 0 && r < SLOTS) {
      out.set(p, colorVar(r));
      used.add(r);
    }
  }
  let free = 0;
  for (const p of pkgs) {
    if (out.has(p)) continue;
    while (used.has(free)) free++;
    out.set(p, free < SLOTS ? colorVar(free) : OTHER_COLOR);
    used.add(free);
  }
  out.set(OTHER, OTHER_COLOR);
  return out;
}

/** Top `n` entries plus one "Other" entry for the rest. */
export function withOther(list: [string, number][], n = 5): [string, number][] {
  if (list.length <= n + 1) return list;
  const rest = list.slice(n).reduce((s, [, v]) => s + v, 0);
  return [...list.slice(0, n), [OTHER, rest]];
}

/* ───── streaks hook (lives here to keep the hooks together) ───── */

export function useStreaks(data: StoredData): Streaks {
  const { days, settings } = data;
  // Re-check when the day rolls over too.
  const dayStamp = new Date().toDateString();
  return useMemo(
    () => computeStreaks(days, settings.limitHistory, settings.limitMin, Date.now(), settings.freeDays),
    [days, settings.limitHistory, settings.limitMin, settings.freeDays, dayStamp],
  );
}
