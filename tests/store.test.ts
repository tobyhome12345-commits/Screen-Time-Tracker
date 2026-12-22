import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/preferences', () => ({ Preferences: { get: async () => ({ value: null }), set: async () => {} } }));

import { DEFAULT_SETTINGS, getData, mergeDays, setAppLimit, setFreeDay, updateSettings } from '../src/data/store';
import type { DaySummary } from '../src/tracking/engine';

const day = (key: string, total: number, covered = true): DaySummary => ({
  key,
  total,
  apps: {},
  unlocks: 0,
  firstUnlock: null,
  hourly: Array(24).fill(0),
  complete: true,
  covered,
  computedAt: 0,
});

describe('mergeDays', () => {
  it('saves new days and updates days Android still has full records for', () => {
    const out = mergeDays({ '2026-12-19': day('2026-12-19', 100) }, [day('2026-12-19', 120), day('2026-12-20', 50)]);
    expect(out['2026-12-19'].total).toBe(120);
    expect(out['2026-12-20'].total).toBe(50);
  });

  it('keeps the saved copy once Android has started forgetting that day', () => {
    const out = mergeDays({ '2026-12-10': day('2026-12-10', 300) }, [day('2026-12-10', 40, false)]);
    expect(out['2026-12-10'].total).toBe(300);
  });

  it('days nobody saved before are kept even if partial (better than nothing)', () => {
    const out = mergeDays({}, [day('2026-12-10', 40, false)]);
    expect(out['2026-12-10'].covered).toBe(false);
  });
});

describe('setFreeDay', () => {
  it('allows two a week, refuses a third, and undo gives one back', async () => {
    await updateSettings(DEFAULT_SETTINGS);
    for (const k of ['2026-12-16', '2026-12-14', '2026-12-14', '2026-12-18']) await setFreeDay(k, true);
    expect(getData().settings.freeDays).toEqual(['2026-12-14', '2026-12-16']);
    await setFreeDay('2026-12-14', false);
    await setFreeDay('2026-12-18', true);
    await setFreeDay('2026-12-21', true); // next week
    expect(getData().settings.freeDays).toEqual(['2026-12-16', '2026-12-18', '2026-12-21']);
  });
});

describe('setAppLimit', () => {
  it('sets, changes and removes one app without touching the others', async () => {
    await updateSettings(DEFAULT_SETTINGS);
    await setAppLimit('a', 30);
    await setAppLimit('b', 60);
    await setAppLimit('a', 45);
    expect(getData().settings.appLimits).toEqual({ a: 45, b: 60 });
    await setAppLimit('a', 0);
    expect(getData().settings.appLimits).toEqual({ b: 60 });
    expect(getData().settings.limitHistory).toEqual([]);
  });
});
