import { useCallback, useEffect, useMemo, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { UsageStats } from './native/usage';
import { getData, iconFor, labelFor, load, refresh, useData } from './data/store';
import { addDays, dayKey, fmtDur, startOfDay, topApps, type DaySummary } from './tracking/engine';
import { HealthSheet } from './screens/HealthSheet';
import { Setup } from './screens/Setup';

type Status = 'loading' | 'setup' | 'ready';

export function App() {
  const data = useData();
  const [status, setStatus] = useState<Status>('loading');
  const [dayTs, setDayTs] = useState(() => startOfDay(Date.now()));
  const [health, setHealth] = useState(false);

  const check = useCallback(async () => {
    await load();
    const { granted } = await UsageStats.checkPermission();
    if (!granted) {
      // History is still saved, but there's nothing new to read until access is back on.
      setStatus(Object.keys(getData().days).length ? 'ready' : 'setup');
      if (!Object.keys(getData().days).length) return;
    } else {
      setStatus('ready');
    }
    if (granted) await refresh();
  }, []);

  useEffect(() => {
    void check();
    // Re-check whenever the app comes back to the front (e.g. back from Settings).
    const sub = CapApp.addListener('resume', () => void check());
    // Keep "today" live while the app is open.
    const id = setInterval(() => document.visibilityState === 'visible' && void refresh(), 60_000);
    return () => {
      void sub.then((s) => s.remove());
      clearInterval(id);
    };
  }, [check]);

  if (status === 'loading') return <main className="screen" />;
  if (status === 'setup') return <Setup onCheck={check} />;

  const today = startOfDay(Date.now());
  const key = dayKey(dayTs);
  const day = data.days[key];
  const keys = Object.keys(data.days).sort();
  const oldest = keys.length ? new Date(keys[0] + 'T00:00:00').getTime() : today;

  return (
    <main className="screen">
      <header className="head">
        <h1 className="head-title">{dayTs === today ? 'Today' : dayTs === addDays(today, -1) ? 'Yesterday' : new Date(dayTs).toLocaleDateString(undefined, { weekday: 'long' })}</h1>
        <div className="head-bar">
          <p className="head-date">{new Date(dayTs).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <div className="row">
            {dayTs !== today && (
              <button className="btn btn-soft" style={{ minHeight: 44 }} onClick={() => setDayTs(today)}>
                Today
              </button>
            )}
            <button className="icon-btn" aria-label="Previous day" disabled={dayTs <= oldest} onClick={() => setDayTs(addDays(dayTs, -1))}>
              <ChevronLeft size={22} />
            </button>
            <button className="icon-btn" aria-label="Next day" disabled={dayTs >= today} onClick={() => setDayTs(addDays(dayTs, 1))}>
              <ChevronRight size={22} />
            </button>
          </div>
        </div>
      </header>

      <div className="stack">
        <DayHero day={day} isToday={dayTs === today} />
        {day && <HourChart day={day} />}
        <h2 className="section-title">Last 7 days</h2>
        <WeekStrip days={data.days} selected={dayTs} onPick={setDayTs} />
        <h2 className="section-title">Apps</h2>
        <AppList day={day} />
        <button className="footer-link" onClick={() => setHealth(true)}>
          <ShieldCheck size={16} style={{ verticalAlign: '-3px' }} /> Data check
        </button>
      </div>
      {health && <HealthSheet onClose={() => setHealth(false)} />}
    </main>
  );
}

function DayHero({ day, isToday }: { day?: DaySummary; isToday: boolean }) {
  if (!day) {
    return (
      <section className="card">
        <div className="total-label">Screen time</div>
        <div className="total">–</div>
        <p className="muted">No records for this day. Android only keeps about a week of detail, and this app saves days from when it was installed.</p>
      </section>
    );
  }
  const appsUsed = topApps(day).length;
  return (
    <section className="card" aria-label="Screen time">
      <div className="total-label">{isToday ? 'Screen time so far' : 'Screen time'}</div>
      <div className="total tnum">{fmtDur(day.total)}</div>
      <div className="mini-stats">
        <div className="mini">
          <b className="tnum">{day.unlocks}</b>
          <span>Unlocks</span>
        </div>
        <div className="mini">
          <b className="tnum">{day.firstUnlock ? new Date(day.firstUnlock).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '–'}</b>
          <span>First unlock</span>
        </div>
        <div className="mini">
          <b className="tnum">{appsUsed}</b>
          <span>Apps used</span>
        </div>
      </div>
      {!day.covered && <p className="notice">Android’s records for this day were already partly cleared when it was read, so these numbers may be a bit low.</p>}
    </section>
  );
}

function HourChart({ day }: { day: DaySummary }) {
  const W = 340;
  const H = 110;
  const max = Math.max(...day.hourly, 15 * 60_000);
  const bw = W / 24;
  return (
    <section className="card hours" aria-label="Screen time by hour">
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`Busiest hour: ${day.hourly.indexOf(Math.max(...day.hourly))}:00`}>
        <line className="base" x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} />
        {day.hourly.map((ms, h) => {
          const bh = ms ? Math.max(2, (ms / max) * (H - 6)) : 0;
          return <rect key={h} className="bar" x={h * bw + 2} width={bw - 4} y={H - bh} height={bh} rx={2} />;
        })}
        {[0, 6, 12, 18].map((h) => (
          <text key={h} className="axis" x={h * bw + 2} y={H + 14}>
            {h === 0 ? '12am' : h === 12 ? '12pm' : h < 12 ? `${h}am` : `${h - 12}pm`}
          </text>
        ))}
      </svg>
    </section>
  );
}

function WeekStrip({ days, selected, onPick }: { days: Record<string, DaySummary>; selected: number; onPick: (ts: number) => void }) {
  const today = startOfDay(Date.now());
  const list = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)), [today]);
  const max = Math.max(60 * 60_000, ...list.map((ts) => days[dayKey(ts)]?.total ?? 0));
  return (
    <section className="card week" aria-label="Last 7 days">
      {list.map((ts) => {
        const d = days[dayKey(ts)];
        return (
          <button key={ts} aria-pressed={ts === selected} onClick={() => onPick(ts)} aria-label={`${new Date(ts).toLocaleDateString(undefined, { weekday: 'long' })}: ${d ? fmtDur(d.total) : 'no data'}`}>
            <span className={`wval tnum${d && !d.covered ? ' wpartial' : ''}`}>{d ? fmtDur(d.total).replace(/ \d+m$/, '') : '–'}</span>
            <span className="wbar" style={{ height: `${d ? Math.max(3, (d.total / max) * 70) : 3}px` }} />
            <span className="wday">{new Date(ts).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
          </button>
        );
      })}
    </section>
  );
}

function AppList({ day }: { day?: DaySummary }) {
  if (!day) return null;
  const apps = topApps(day);
  if (!apps.length) return <div className="card muted">No app use recorded yet.</div>;
  const max = apps[0][1].ms;
  return (
    <ul className="card apps" style={{ padding: '4px 0' }}>
      {apps.map(([pkg, u]) => {
        const icon = iconFor(pkg);
        const name = labelFor(pkg);
        return (
          <li key={pkg} className="app">
            <span className="app-icon" aria-hidden>
              {icon ? <img src={icon} alt="" /> : name.slice(0, 1).toUpperCase()}
            </span>
            <span className="app-main">
              <span className="app-name">{name}</span>
              <span className="app-bar">
                <span style={{ width: `${(u.ms / max) * 100}%` }} />
              </span>
            </span>
            <span className="app-time tnum">
              {fmtDur(u.ms)}
              <small>
                {u.opens} {u.opens === 1 ? 'open' : 'opens'}
              </small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
