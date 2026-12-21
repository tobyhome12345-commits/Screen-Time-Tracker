import { describe, expect, it } from 'vitest';
import { mergeDays } from '../src/data/store';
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
