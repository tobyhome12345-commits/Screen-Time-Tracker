import { useContext } from 'react';
import type { StoredData } from '../data/store';
import { fmtDur, type DaySummary } from '../tracking/engine';
import { AppIcon, nameOf } from './charts';
import { Reveal } from './motion';
import { OpenApp } from './openApp';

/** Today's progress on every app that has its own limit, closest to (or furthest over) first. */
export function AppLimitsCard({ day, data, free }: { day: DaySummary; data: StoredData; free: boolean }) {
  const openApp = useContext(OpenApp);
  const rows = Object.entries(data.settings.appLimits)
    .map(([pkg, min]) => ({ pkg, limit: min * 60_000, ms: day.apps[pkg]?.ms ?? 0 }))
    .sort((a, b) => b.ms / b.limit - a.ms / a.limit);
  if (!rows.length) return null;
  return (
    <Reveal className="card">
      <div className="card-head">
        <h2 className="section-title">App limits</h2>
        <span className="card-hint">{free ? 'off, it’s a free day' : 'Tap to change'}</span>
      </div>
      <ul className="apps stagger">
        {rows.map(({ pkg, limit, ms }) => {
          const over = ms > limit && !free;
          return (
            <li key={pkg}>
              <button className={`app${over ? ' over' : ''}`} onClick={() => openApp(pkg)}>
                <AppIcon pkg={pkg} size={40} />
                <span className="app-main">
                  <span className="app-name">{nameOf(pkg)}</span>
                  <span className="app-bar">
                    <span style={{ width: `${Math.min(1, ms / limit) * 100}%`, background: over ? 'var(--bad)' : 'var(--active)' }} />
                  </span>
                </span>
                <span className="app-time tnum">
                  {fmtDur(ms)}
                  <small>{over ? `${fmtDur(ms - limit)} over` : `of ${fmtDur(limit)}`}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Reveal>
  );
}
