import { useMemo, useState } from 'react';
import { setAppLimit, useData } from '../data/store';
import { addDays, dayKey, fmtDur, startOfDay } from '../tracking/engine';
import { AppIcon, StackedColumns, nameOf } from './charts';
import { colorsFor, useRanking } from './colors';
import { CountUp } from './motion';
import { Sheet } from './Sheet';

const CHOICES = [0, 15, 30, 45, 60, 90, 120, 180];

/** Everything about one app: that day, the week up to it, and its own limit. */
export function AppSheet({ pkg, ts, leaving, onClose }: { pkg: string; ts: number; leaving: boolean; onClose: () => void }) {
  const data = useData();
  const ranking = useRanking(data);
  const [sel, setSel] = useState<string | null>(null);
  const isToday = ts === startOfDay(Date.now());
  const use = data.days[dayKey(ts)]?.apps[pkg];
  const limit = data.settings.appLimits[pkg] ?? 0;
  const week = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(ts, i - 6)).map((t) => ({ ts: t, day: data.days[dayKey(t)], ms: data.days[dayKey(t)]?.apps[pkg]?.ms ?? 0 })),
    [data.days, pkg, ts],
  );
  const finished = week.filter((d) => d.day?.complete);
  const avg = finished.length ? finished.reduce((s, d) => s + d.ms, 0) / finished.length : 0;
  const picked = week.find((d) => String(d.ts) === sel);
  const dayName = isToday ? 'today' : new Date(ts).toLocaleDateString(undefined, { weekday: 'long' });

  return (
    <Sheet label={nameOf(pkg)} leaving={leaving} onClose={onClose} icon={<AppIcon pkg={pkg} size={52} />}>
      <div className="tiles stagger">
        <div className="tile">
          <span className="tile-label">Time</span>
          <b className="tile-value tnum">
            <CountUp value={use?.ms ?? 0} format={fmtDur} />
          </b>
          <span className="tile-foot">{dayName}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Opened</span>
          <b className="tile-value tnum">
            <CountUp value={use?.opens ?? 0} />
          </b>
          <span className="tile-foot">{use?.opens === 1 ? 'time' : 'times'}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Each go</span>
          <b className="tile-value tnum">{use?.opens ? fmtDur(use.ms / use.opens) : '–'}</b>
          <span className="tile-foot">on average</span>
        </div>
      </div>

      <div className="card-head app-week">
        <h3 className="section-title">7 days</h3>
        <span className="card-hint" aria-live="polite">
          {picked
            ? `${new Date(picked.ts).toLocaleDateString(undefined, { weekday: 'long' })}: ${picked.day ? fmtDur(picked.ms) : 'no data'}`
            : finished.length
              ? `${fmtDur(avg)} a day on average`
              : ''}
        </span>
      </div>
      <StackedColumns
        columns={week.map((d) => ({
          key: String(d.ts),
          label: new Date(d.ts).toLocaleDateString(undefined, { weekday: 'short' }),
          segments: [[pkg, d.ms]],
          total: d.ms,
          faded: !!d.day && !d.day.complete,
        }))}
        colors={colorsFor([pkg], ranking)}
        minMax={15 * 60_000}
        lines={limit ? [{ value: limit * 60_000, label: '', kind: 'limit' }] : []}
        selected={sel}
        onSelect={setSel}
        height={110}
      />

      <h3 className="section-title app-limit-title">Limit for this app</h3>
      <div className="limit-grid" role="group" aria-label="Limit for this app">
        {CHOICES.map((m) => (
          <button key={m} className="chip" aria-pressed={limit === m} onClick={() => void setAppLimit(pkg, m)}>
            {m ? fmtDur(m * 60_000) : 'Off'}
          </button>
        ))}
      </div>
      <p className="muted small limit-note">You’ll see it on Today and it turns red when you go over. It won’t block the app, and it doesn’t affect your streak.</p>
      <button className="btn btn-soft btn-block" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}
