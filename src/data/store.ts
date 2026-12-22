import { useSyncExternalStore } from 'react';
import { Preferences } from '@capacitor/preferences';
import { UsageStats, decode, type AppInfo } from '../native/usage';
import { addDays, dayKey, startOfDay, summarize, type DaySummary } from '../tracking/engine';
import { DEFAULT_SECTIONS, type Section } from '../tracking/sections';
import { freeDaysLeft, withLimitChange, type LimitChange } from '../tracking/streaks';

/* Saved history. Android only keeps its raw usage records for about a week, so every finished
   day is summarised and stored here; that's what streaks and long-term stats will build on. */

export const STORAGE_KEY = 'screentime.data';
/** How many days back (including today) we recompute from Android's raw records each refresh. */
export const LOOKBACK_DAYS = 10;
/** Extra time queried before the first day so we know what was on screen at midnight. */
const LEAD_IN_MS = 12 * 3600_000;

export interface Health {
  refreshedAt: number;
  /** Earliest moment Android still had records for */
  firstAny: number;
  eventCount: number;
  queryMs: number;
  homePackages: string[];
  error?: string;
}

export interface Settings {
  /** Daily screen time limit in minutes (what the gauge measures against) */
  limitMin: number;
  sections: Section[];
  /** When the limit was changed, so past days keep the limit they had (for streaks) */
  limitHistory: LimitChange[];
  /** Day keys marked as free days (no limit, streak paused) */
  freeDays: string[];
  /** Package → its own daily limit in minutes (shown on Today; not part of the streak) */
  appLimits: Record<string, number>;
}

export const DEFAULT_SETTINGS: Settings = { limitMin: 4 * 60, sections: DEFAULT_SECTIONS, limitHistory: [], freeDays: [], appLimits: {} };

export interface StoredData {
  schemaVersion: 1;
  days: Record<string, DaySummary>;
  /** Package → app name, kept so old days still show names after an app is uninstalled */
  labels: Record<string, string>;
  firstOpened: string;
  health: Health | null;
  settings: Settings;
}

const empty = (): StoredData => ({ schemaVersion: 1, days: {}, labels: {}, firstOpened: dayKey(Date.now()), health: null, settings: DEFAULT_SETTINGS });

/**
 * Merge a fresh computation into saved history. A fresh result wins unless Android's records no
 * longer reach back to the start of that day (then the older, complete copy is kept).
 */
export function mergeDays(saved: Record<string, DaySummary>, fresh: Iterable<DaySummary>): Record<string, DaySummary> {
  const out = { ...saved };
  for (const day of fresh) {
    const old = out[day.key];
    if (!old || day.covered || (!old.covered && day.total >= old.total)) out[day.key] = day;
  }
  return out;
}

/* ───── tiny reactive store ───── */

let state: StoredData = empty();
let loaded = false;
const listeners = new Set<() => void>();
const icons = new Map<string, string | null>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

export function useData(): StoredData {
  return useSyncExternalStore(subscribe, () => state);
}
export const getData = () => state;
export const iconFor = (pkg: string) => icons.get(pkg) ?? null;

export async function load(): Promise<StoredData> {
  if (loaded) return state;
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (value) {
      const parsed = JSON.parse(value) as StoredData;
      if (parsed && parsed.schemaVersion === 1 && parsed.days) state = { ...empty(), ...parsed, settings: { ...DEFAULT_SETTINGS, ...parsed.settings } };
    }
  } catch {
    // corrupt or missing: start fresh (raw records will refill the last ~week)
  }
  loaded = true;
  emit();
  return state;
}

async function save() {
  await Preferences.set({ key: STORAGE_KEY, value: JSON.stringify(state) });
}

export async function updateSettings(patch: Partial<Settings>) {
  const old = state.settings;
  if (patch.limitMin !== undefined && patch.limitMin !== old.limitMin) {
    patch = { ...patch, limitHistory: withLimitChange(old.limitHistory, old.limitMin, patch.limitMin, dayKey(Date.now())) };
  }
  state = { ...state, settings: { ...old, ...patch } };
  emit();
  await save();
}

/** Mark or unmark a free day. Does nothing if that week's free days are all used. */
export async function setFreeDay(key: string, on: boolean) {
  const rest = state.settings.freeDays.filter((k) => k !== key);
  if (on && !freeDaysLeft(rest, key)) return;
  await updateSettings({ freeDays: on ? [...rest, key].sort() : rest });
}

/** Give an app its own daily limit (0 removes it). */
export async function setAppLimit(pkg: string, minutes: number) {
  const { [pkg]: _, ...rest } = state.settings.appLimits;
  await updateSettings({ appLimits: minutes > 0 ? { ...rest, [pkg]: minutes } : rest });
}

let running: Promise<void> | null = null;

/** Re-read Android's records for the last LOOKBACK_DAYS days and update history. */
export function refresh(): Promise<void> {
  running ??= doRefresh().finally(() => (running = null));
  return running;
}

async function doRefresh() {
  await load();
  const now = Date.now();
  const from = addDays(startOfDay(now), -(LOOKBACK_DAYS - 1));
  const t0 = performance.now();
  try {
    const [raw, home] = await Promise.all([UsageStats.queryEvents({ start: from - LEAD_IN_MS, end: now }), UsageStats.getHomePackages()]);
    const events = decode(raw);
    const days = summarize(events, { from, now, exclude: home.packages, firstAny: raw.firstAny >= 0 ? raw.firstAny : undefined });
    const merged = mergeDays(state.days, days.values());

    // Names + icons for any app we haven't seen this session.
    const pkgs = new Set<string>();
    for (const d of days.values()) for (const p of Object.keys(d.apps)) pkgs.add(p);
    const missing = [...pkgs].filter((p) => !icons.has(p));
    let labels = state.labels;
    if (missing.length) {
      const { apps } = await UsageStats.getAppInfo({ packages: missing, iconSize: 96 });
      labels = { ...labels };
      for (const [p, info] of Object.entries(apps) as [string, AppInfo][]) {
        if (info.installed || !labels[p]) labels[p] = info.label;
        icons.set(p, info.icon ?? null);
      }
    }
    state = {
      ...state,
      days: merged,
      labels,
      health: { refreshedAt: now, firstAny: raw.firstAny, eventCount: raw.count, queryMs: Math.round(performance.now() - t0), homePackages: home.packages },
    };
  } catch (err) {
    state = { ...state, health: { ...(state.health ?? { firstAny: -1, eventCount: 0, queryMs: 0, homePackages: [] }), refreshedAt: now, error: String((err as Error)?.message ?? err) } };
  }
  emit();
  await save();
}

/** App name for a package (falls back to the last part of the package name). */
export function labelFor(pkg: string): string {
  return state.labels[pkg] ?? pkg.split('.').pop() ?? pkg;
}
