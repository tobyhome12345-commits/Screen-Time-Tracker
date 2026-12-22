import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { StoredData } from '../data/store';
import { addDays, fmtDur } from '../tracking/engine';
import { weekRecap, type Recap } from '../tracking/insights';
import { AppIcon, nameOf } from './charts';
import { useStreaks } from './colors';
import { CountUp, Reveal, vars } from './motion';
import { useBackCloses } from './Sheet';

const KEY = 'pd.wrapped';
const hourName = (h: number) => `${h % 12 || 12}${h % 24 < 12 ? 'am' : 'pm'}`;
const dayName = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long' });
const seen = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/** Opens last week's story. With `onlyNew` it disappears once that week has been watched. */
export function WrappedCard({ data, onlyNew }: { data: StoredData; onlyNew?: boolean }) {
  const recap = useMemo(() => weekRecap(data.days, data.settings, Date.now()), [data.days, data.settings]);
  const [open, setOpen] = useState(false);
  const [watched, setWatched] = useState(seen);
  if (!recap) return null;
  const close = () => {
    setOpen(false);
    setWatched(recap.key);
    try {
      localStorage.setItem(KEY, recap.key);
    } catch {
      /* no storage: the card just stays */
    }
  };
  return (
    <>
      {!(onlyNew && watched === recap.key) && (
        <Reveal as="button" className="card wrapped-card" onClick={() => setOpen(true)}>
          <span className="wrapped-emoji" aria-hidden>
            🎁
          </span>
          <span className="free-main">
            <b>Week Wrapped</b>
            <span>{watched === recap.key ? 'Watch last week again' : 'Last week is ready to open'}</span>
          </span>
          <ChevronRight size={20} />
        </Reveal>
      )}
      {open && <Story recap={recap} data={data} onClose={close} />}
    </>
  );
}

function Story({ recap: r, data, onClose }: { recap: Recap; data: StoredData; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const downAt = useRef(0);
  const streak = useStreaks(data).current;
  useBackCloses(true, onClose);
  const d = (ts: number) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const monday = r.week[0].ts;
  const pct = r.change === null ? 0 : Math.round(r.change * 100);
  const films = Math.round(r.total / (2 * 3600_000));
  const top = r.apps[0];
  const max = Math.max(...r.week.map((x) => x.day?.total ?? 0), 1);

  const slides: ReactNode[] = [
    <>
      <span className="story-emoji">🎁</span>
      <h2>Your week, wrapped</h2>
      <p>
        {d(monday)} – {d(addDays(monday, 6))}
        {r.tracked < 7 && ` · ${r.tracked} days tracked`}
      </p>
    </>,
    <>
      <p>You spent</p>
      <b className="story-big tnum">
        <CountUp value={r.total} format={fmtDur} dur={1600} />
      </b>
      <p>
        on your phone. That’s {fmtDur(r.avg)} a day{films >= 2 && `, or about ${films} movies 🍿`}
      </p>
      {r.change !== null && (
        <p className="story-tag">
          {pct === 0 ? 'Same as the week before' : `${Math.abs(pct)}% ${pct > 0 ? 'more' : 'less'} a day than the week before ${pct > 0 ? '📈' : '📉'}`}
        </p>
      )}
    </>,
    ...(top
      ? [
          <>
            <p>Your number one app</p>
            <span className="story-icon">
              <AppIcon pkg={top[0]} size={116} />
            </span>
            <h2>{nameOf(top[0])}</h2>
            <p>{fmtDur(top[1])} last week</p>
            <div className="story-next stagger">
              {r.apps.slice(1, 3).map(([p, ms], i) => (
                <span key={p}>
                  <i>#{i + 2}</i> <AppIcon pkg={p} size={30} /> <b>{nameOf(p)}</b> {fmtDur(ms)}
                </span>
              ))}
            </div>
          </>,
        ]
      : []),
    <>
      <p>Lightest day</p>
      <h2>{dayName(r.lightest.key)}</h2>
      <p>Just {fmtDur(r.lightest.total)} 👏</p>
      <div className="story-bars" aria-hidden>
        {r.week.map(({ ts, day }, i) => (
          <span key={ts} className={day?.key === r.lightest.key ? 'best' : ''} style={vars({ '--i': i })}>
            <i style={{ height: `calc((100% - 26px) * ${(day?.total ?? 0) / max})` }} />
            {new Date(ts).toLocaleDateString(undefined, { weekday: 'narrow' })}
          </span>
        ))}
      </div>
      <p>
        Busiest was {dayName(r.busiest.key)} with {fmtDur(r.busiest.total)}
      </p>
    </>,
    <>
      <p>Your scroll o’clock</p>
      <b className="story-big">{hourName(r.peakHour)}</b>
      <p>
        Between {hourName(r.peakHour)} and {hourName(r.peakHour + 1)} is when you used your phone most
      </p>
      <p className="story-tag">
        🔓 <CountUp value={r.unlocks} dur={1400} /> unlocks all week
      </p>
    </>,
    <>
      <p>Under your limit</p>
      <b className="story-big tnum">
        <CountUp value={r.under} />/{r.judged}
      </b>
      <p>
        {r.judged === 0
          ? 'All free days!'
          : r.under === r.judged
            ? 'A perfect week. Unreal! 🏆'
            : r.under > r.judged / 2
              ? 'More good days than not 💪'
              : 'New week, fresh start 💪'}
      </p>
      {streak > 0 && <p className="story-tag">🔥 {streak} day streak right now</p>}
    </>,
  ];
  const go = (n: number) => (n >= slides.length ? onClose() : setAt(Math.max(0, n)));
  // A quick tap moves on; holding a finger down pauses instead.
  const tap = (n: number) => performance.now() - downAt.current < 350 && go(n);

  return createPortal(
    <div
      className={`story${at % 2 ? ' lit' : ''}${held ? ' held' : ''}`}
      role="dialog"
      aria-label="Week Wrapped"
      onPointerDown={() => {
        downAt.current = performance.now();
        setHeld(true);
      }}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="story-top" aria-hidden>
        {slides.map((_, i) => (
          <span key={i} className={i < at ? 'done' : i === at ? 'now' : ''}>
            <i onAnimationEnd={() => i === at && go(at + 1)} />
          </span>
        ))}
      </div>
      <div key={at} className="story-slide stagger" aria-live="polite">
        {slides[at]}
      </div>
      <button className="story-back" aria-label="Back" onClick={(e) => (e.detail === 0 ? go(at - 1) : tap(at - 1))} />
      <button className="story-fwd" aria-label={at === slides.length - 1 ? 'Finish' : 'Next'} onClick={(e) => (e.detail === 0 ? go(at + 1) : tap(at + 1))} />
      <button className="story-x" aria-label="Close" onClick={onClose}>
        <X size={26} />
      </button>
    </div>,
    document.body,
  );
}
