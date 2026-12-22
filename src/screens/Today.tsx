import { useContext, useMemo, useRef, useState } from 'react';
import { Car, ChevronDown, ChevronLeft, ChevronRight, Clock, Flame, LayoutGrid, Sunrise, TriangleAlert, Unlock } from 'lucide-react';
import { useData, type StoredData } from '../data/store';
import { addDays, fmtDur, startOfDay, topApps, dayKey, type DaySummary } from '../tracking/engine';
import { fmtClock, sectionAt, sectionUsage } from '../tracking/sections';
import { OTHER, colorsFor, useRanking, useStreaks, withOther } from '../ui/colors';
import { limitOn, nextMilestone } from '../tracking/streaks';
import { CountUp, Reveal, Seg, useDirection, useFlip, vars } from '../ui/motion';
import { AppLimitsCard } from '../ui/AppLimits';
import { OpenApp } from '../ui/openApp';
import { PaceCard } from '../ui/Pace';
import { WrappedCard } from '../ui/Wrapped';
import { FreeDayCard } from '../ui/FreeDay';
import { streakMessage } from './Streaks';
import { AppIcon, Bubbles, Donut, Gauge, Legend, StackedColumns, nameOf, type Column } from '../ui/charts';

const fmtTime = (ts: number) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const hourLabel = (h: number) => (h === 0 ? '12am' : h === 12 ? '12pm' : h < 12 ? `${h}am` : `${h - 12}pm`);

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Up late? 🌙' : h < 12 ? 'Good morning ☀️' : h < 18 ? 'Good afternoon 👋' : 'Good evening 🌆';
}

export function Today({ dayTs, setDayTs, openStreaks }: { dayTs: number; setDayTs: (ts: number) => void; openStreaks: () => void }) {
  const data = useData();
  const today = startOfDay(Date.now());
  const day = data.days[dayKey(dayTs)];
  const keys = Object.keys(data.days).sort();
  const oldest = keys.length ? new Date(keys[0] + 'T00:00:00').getTime() : today;
  const isToday = dayTs === today;
  const dir = useDirection(dayTs);
  const title = isToday ? 'Today' : dayTs === addDays(today, -1) ? 'Yesterday' : new Date(dayTs).toLocaleDateString(undefined, { weekday: 'long' });

  return (
    <>
      <header className="head">
        <div className="head-row">
          <p className="head-hello">{isToday ? greeting() : 'Looking back'}</p>
          <div className="row">
            {!isToday && (
              <button className="pill-btn" onClick={() => setDayTs(today)}>
                Today
              </button>
            )}
            <button className="icon-btn" aria-label="Previous day" disabled={dayTs <= oldest} onClick={() => setDayTs(addDays(dayTs, -1))}>
              <ChevronLeft size={22} />
            </button>
            <button className="icon-btn" aria-label="Next day" disabled={isToday} onClick={() => setDayTs(addDays(dayTs, 1))}>
              <ChevronRight size={22} />
            </button>
          </div>
        </div>
        <h1 key={title} className="head-title">
          {title}
        </h1>
        <p key={dayTs} className="head-date">
          {new Date(dayTs).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </header>

      {!day && isToday && !data.health ? (
        <section className="hero skeleton" role="status">
          <span className="hero-kicker">Reading your screen time…</span>
          <span className="skeleton-arc" />
        </section>
      ) : !day ? (
        <div key={dayTs} className="stack">
          <Reveal className="card empty">
            <b>No records for this day</b>
            <p className="muted">Android only keeps about a week of detail. This app saves every day from when it was installed.</p>
          </Reveal>
          {dayTs >= oldest && dayTs < today && <FreeDayCard dayKey={dayKey(dayTs)} data={data} />}
        </div>
      ) : (
        <DayView day={day} data={data} isToday={isToday} dir={dir} openStreaks={openStreaks} />
      )}
    </>
  );
}

function DayView({ day, data, isToday, dir, openStreaks }: { day: DaySummary; data: StoredData; isToday: boolean; dir: number; openStreaks: () => void }) {
  const ranking = useRanking(data);
  const apps = useMemo(() => topApps(day).map(([p, u]) => [p, u.ms] as [string, number]), [day]);
  const limitMin = limitOn(day.key, data.settings.limitHistory, data.settings.limitMin);
  const limit = limitMin * 60_000;
  const over = day.total - limit;
  const free = data.settings.freeDays.includes(day.key);

  return (
    <div className="stack">
      <Reveal className="hero" aria-label="Screen time">
        <div className="hero-top">
          <span className="hero-kicker">{isToday ? 'Screen time so far' : 'Screen time'}</span>
          <span className="hero-limit">
            {free ? (
              <>
                <Car size={15} /> Free day
              </>
            ) : (
              <>
                <Clock size={14} /> {fmtDur(limit)} limit
              </>
            )}
          </span>
        </div>
        <Gauge value={day.total} limit={limit} live={isToday} free={free}>
          {(shown) => (
            <>
              <b className="hero-total tnum">{fmtDur(shown)}</b>
              <span key={free ? 'free' : over > 0 ? 'over' : 'left'} className={`hero-sub${over > 0 && !free ? ' over' : ''}`}>
                {free ? (
                  `No limit ${isToday ? 'today' : 'that day'}`
                ) : over > 0 ? (
                  <>
                    <TriangleAlert size={14} /> {fmtDur(over)} over your limit
                  </>
                ) : (
                  `${fmtDur(-over)} left of ${fmtDur(limit)}`
                )}
              </span>
            </>
          )}
        </Gauge>
        {!day.covered && <p className="hero-note">Android had already cleared some records for this day, so it may read a bit low.</p>}
      </Reveal>

      {/* The gauge stays put and glides to the new day; everything below slides in from that side. */}
      <div key={day.key} className="stack" style={dir ? vars({ '--dx': `${dir * 44}px` }) : undefined}>
        {isToday && <WrappedCard data={data} onlyNew />}
        {isToday && <StreakCard data={data} used={day.total} limitMin={limitMin} onOpen={openStreaks} />}
        <FreeDayCard dayKey={day.key} data={data} />

        <Reveal as="div" className="tiles stagger">
          <Tile icon={<Unlock size={18} />} tone="t1" label="Unlocks" value={<CountUp value={day.unlocks} />} />
          <Tile icon={<Sunrise size={18} />} tone="t2" label="First unlock" value={day.firstUnlock ? fmtTime(day.firstUnlock) : '–'} />
          <Tile icon={<LayoutGrid size={18} />} tone="t3" label="Apps used" value={<CountUp value={apps.length} />} />
        </Reveal>

        {isToday && <PaceCard day={day} data={data} limitMin={limitMin} free={free} />}
        {isToday && <AppLimitsCard day={day} data={data} free={free} />}
        <Sections day={day} data={data} isToday={isToday} />

        {apps.length > 0 && (
          <>
            <HourChart day={day} ranking={ranking} />
            <Breakdown apps={apps} total={day.total} ranking={ranking} />
            <AppList day={day} ranking={ranking} />
          </>
        )}
      </div>
    </div>
  );
}

function StreakCard({ data, used, limitMin, onOpen }: { data: StoredData; used: number; limitMin: number; onOpen: () => void }) {
  const st = useStreaks(data);
  const today = startOfDay(Date.now());
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const next = nextMilestone(st.current);
  return (
    <Reveal as="button" className={`card streak-card${st.todayOver ? ' cold' : ''}`} onClick={onOpen} aria-label={`${st.current} day streak. Open streaks`}>
      <span className="streak-card-top">
        <span className="flame-chip" aria-hidden>
          <Flame size={26} strokeWidth={2.3} />
        </span>
        <span className="streak-card-main">
          <b className="tnum">
            <CountUp value={st.current} /> day streak
            {next && !st.todayOver && (
              <span className="streak-card-next">
                {' '}
                · {next.days - st.current} to {next.emoji}
              </span>
            )}
          </b>
          <span>{streakMessage(st, limitMin, used)}</span>
        </span>
        <ChevronRight size={20} className="streak-card-chev" />
      </span>
      <span className="week-dots stagger">
        {week.map((ts) => {
          const s = st.status.get(dayKey(ts)) ?? 'none';
          return (
            <span key={ts} className={`wd ${s}${ts === today ? ' today' : ''}`}>
              <span className="wd-dot">
                {s === 'under' || s === 'live' ? (
                  <Flame size={14} strokeWidth={2.5} />
                ) : s === 'free' ? (
                  <Car size={17} strokeWidth={2.4} />
                ) : s === 'over' || s === 'live-over' ? (
                  '×'
                ) : (
                  ''
                )}
              </span>
              <span className="wd-day">{new Date(ts).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
            </span>
          );
        })}
      </span>
    </Reveal>
  );
}

function Tile({ icon, tone, label, value }: { icon: React.ReactNode; tone: string; label: string; value: React.ReactNode }) {
  return (
    <div className="tile">
      <span className={`tile-icon ${tone}`}>{icon}</span>
      <span className="tile-label">{label}</span>
      <b className="tile-value tnum">{value}</b>
    </div>
  );
}

function Sections({ day, data, isToday }: { day: DaySummary; data: StoredData; isToday: boolean }) {
  const usage = useMemo(() => sectionUsage(day, data.settings.sections), [day, data.settings.sections]);
  const now = isToday ? sectionAt(Date.now(), data.settings.sections) : undefined;
  const [open, setOpen] = useState<string | null>(null);
  const max = Math.max(...usage.map((u) => u.total), 1);
  return (
    <Reveal className="card">
      <div className="card-head">
        <h2 className="section-title">Time sections</h2>
        <span className="card-hint">Edit in Settings</span>
      </div>
      <ul className="sections stagger">
        {usage.map(({ section: s, total, apps }) => {
          const isNow = now?.id === s.id;
          const expanded = open === s.id;
          return (
            <li key={s.id} className={`sec${isNow ? ' now' : ''}`}>
              <button className="sec-row" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : s.id)} disabled={!apps.length}>
                <span className="sec-emoji" aria-hidden>
                  {s.emoji}
                </span>
                <span className="sec-main">
                  <span className="sec-name">
                    {s.name}
                    {isNow && <span className="badge-now">Now</span>}
                  </span>
                  <span className="sec-range">
                    {fmtClock(s.start)} – {fmtClock(s.end)}
                  </span>
                  <span className="sec-bar">
                    <span style={{ width: `${(total / max) * 100}%` }} />
                  </span>
                </span>
                <span className="sec-right">
                  <b className="tnum">{total ? fmtDur(total) : '–'}</b>
                  <span className="sec-icons">
                    {apps.slice(0, 4).map(([p]) => (
                      <AppIcon key={p} pkg={p} size={20} />
                    ))}
                    {apps.length > 4 && <span className="sec-more">+{apps.length - 4}</span>}
                  </span>
                </span>
                {apps.length > 0 && <ChevronDown size={18} className={`sec-chev${expanded ? ' up' : ''}`} />}
              </button>
              <div className={`fold${expanded ? ' open' : ''}`} inert={!expanded}>
                <ul className="sec-apps stagger">
                  {apps.map(([p, ms]) => (
                    <li key={p}>
                      <AppIcon pkg={p} size={24} />
                      <span>{nameOf(p)}</span>
                      <b className="tnum">{fmtDur(ms)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </Reveal>
  );
}

function HourChart({ day, ranking }: { day: DaySummary; ranking: string[] }) {
  const [sel, setSel] = useState<string | null>(null);
  const { columns, colors, shown } = useMemo(() => {
    const shown = topApps(day)
      .slice(0, 5)
      .map(([p]) => p);
    const colors = colorsFor(shown, ranking);
    const columns: Column[] = day.hourly.map((ms, h) => {
      const per = new Map<string, number>();
      for (const [p, u] of Object.entries(day.apps)) {
        let v = 0;
        for (let q = 0; q < 4; q++) v += u.q?.[h * 4 + q] ?? 0;
        if (v) per.set(shown.includes(p) ? p : OTHER, (per.get(shown.includes(p) ? p : OTHER) ?? 0) + v);
      }
      const segments = [...shown, OTHER].filter((p) => per.has(p)).map((p) => [p, per.get(p)!] as [string, number]);
      return { key: String(h), label: h % 6 === 0 ? hourLabel(h) : '', segments, total: ms };
    });
    return { columns, colors, shown };
  }, [day, ranking]);
  const picked = sel !== null ? columns[Number(sel)] : null;
  const busiest = day.hourly.indexOf(Math.max(...day.hourly));
  return (
    <Reveal className="card">
      <div className="card-head">
        <h2 className="section-title">By hour</h2>
        <span className="card-hint">Busiest: {hourLabel(busiest)}</span>
      </div>
      <div className="readout" aria-live="polite">
        <div key={sel ?? 'none'} className="readout-in">
          {picked ? (
            <>
              <b>
                {hourLabel(Number(sel))}–{hourLabel((Number(sel) + 1) % 24)} · {fmtDur(picked.total)}
              </b>
              <span>
                {picked.segments.length
                  ? [...picked.segments]
                      .sort((a, b) => b[1] - a[1])
                      .map(([p, v]) => `${nameOf(p)} ${fmtDur(v)}`)
                      .join(' · ')
                  : 'Nothing on screen'}
              </span>
            </>
          ) : (
            <span>Tap a bar to see that hour</span>
          )}
        </div>
      </div>
      <StackedColumns columns={columns} colors={colors} minMax={15 * 60_000} selected={sel} onSelect={setSel} height={130} />
      <div className="keyrow stagger">
        {[...shown, OTHER].map((p) => (
          <span key={p} className="key">
            <span className="swatch" style={{ background: colors.get(p) }} />
            {nameOf(p)}
          </span>
        ))}
      </div>
    </Reveal>
  );
}

export function Breakdown({
  apps,
  total,
  ranking,
  title = 'Where it went',
  hint,
  centerLabel,
  extra,
}: {
  apps: [string, number][];
  total: number;
  ranking: string[];
  title?: string;
  hint?: string;
  centerLabel?: string;
  extra?: (pkg: string) => React.ReactNode;
}) {
  const [mode, setMode] = useState<'donut' | 'bubbles'>(() => {
    try {
      return (localStorage.getItem('st.breakdown') as 'donut' | 'bubbles') || 'bubbles';
    } catch {
      return 'bubbles';
    }
  });
  const pick = (m: 'donut' | 'bubbles') => {
    setMode(m);
    try {
      localStorage.setItem('st.breakdown', m);
    } catch {
      /* ignore */
    }
  };
  const items = useMemo(() => withOther(apps, 5), [apps]);
  const colors = useMemo(
    () =>
      colorsFor(
        items.map(([p]) => p).filter((p) => p !== OTHER),
        ranking,
      ),
    [items, ranking],
  );
  return (
    <Reveal className="card">
      <div className="card-head">
        <div>
          <h2 className="section-title">{title}</h2>
          {hint && <span className="card-hint">{hint}</span>}
        </div>
        <Seg
          options={[
            ['bubbles', 'Bubbles'],
            ['donut', 'Donut'],
          ]}
          value={mode}
          onChange={pick}
        />
      </div>
      {mode === 'donut' ? <Donut items={items} colors={colors} total={total} centerLabel={centerLabel} /> : <Bubbles items={items} colors={colors} />}
      <Legend items={items} colors={colors} total={total} extra={extra} />
    </Reveal>
  );
}

function AppList({ day, ranking }: { day: DaySummary; ranking: string[] }) {
  const apps = topApps(day);
  const colors = colorsFor(
    apps.slice(0, 8).map(([p]) => p),
    ranking,
  );
  const max = apps[0][1].ms;
  const openApp = useContext(OpenApp);
  const list = useRef<HTMLUListElement>(null);
  useFlip(list);
  return (
    <Reveal className="card">
      <div className="card-head">
        <h2 className="section-title">All apps</h2>
        <span className="card-hint">Tap one for more</span>
      </div>
      <ul className="apps stagger" ref={list}>
        {apps.map(([pkg, u]) => (
          <li key={pkg} data-flip={pkg}>
            <button className="app" onClick={() => openApp(pkg)}>
              <AppIcon pkg={pkg} size={40} />
              <span className="app-main">
                <span className="app-name">{nameOf(pkg)}</span>
                <span className="app-bar">
                  <span style={{ width: `${(u.ms / max) * 100}%`, background: colors.get(pkg) ?? 'var(--c-other)' }} />
                </span>
              </span>
              <span className="app-time tnum">
                {fmtDur(u.ms)}
                <small>
                  {u.opens} {u.opens === 1 ? 'open' : 'opens'}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}
