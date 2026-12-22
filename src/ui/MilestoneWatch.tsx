import { useEffect, useState } from 'react';
import { useData } from '../data/store';
import { MILESTONES } from '../tracking/streaks';
import { useStreaks } from './colors';
import { Celebrate } from './motion';

const KEY = 'pd.celebrated';

/** Throws confetti once, the first time a milestone is unlocked. */
export function MilestoneWatch() {
  const { best } = useStreaks(useData());
  const reached = MILESTONES.filter((m) => m.days <= best).at(-1);
  const days = reached?.days ?? 0;
  const [party, setParty] = useState(false);
  useEffect(() => {
    try {
      const seen = localStorage.getItem(KEY);
      // First run with this feature: milestones from before are already old news.
      if (seen === null || days > Number(seen)) localStorage.setItem(KEY, String(days));
      if (seen !== null && days > Number(seen)) setParty(true);
    } catch {
      /* no storage: skip the confetti */
    }
  }, [days]);
  return party && reached ? <Celebrate emoji={reached.emoji} title={reached.name} onDone={() => setParty(false)} /> : null;
}
