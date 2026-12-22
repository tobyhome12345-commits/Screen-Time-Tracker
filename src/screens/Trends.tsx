import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, CalendarDays } from 'lucide-react';
import { useData, type StoredData } from '../data/store';
import { addDays, dayKey, fmtDur, startOfDay, type DaySummary } from '../tracking/engine';
import { sectionUsage } from '../tracking/sections';
import { limitOn } from '../tracking/streaks';
import { OTHER, colorsFor, useRanking } from '../ui/colors';
import { StackedColumns, nameOf, type Column } from '../ui/charts';
import { CountUp, Reveal, Seg } from '../ui/motion';
import { WrappedCard } from '../ui/Wrapped';
import { Breakdown } from './Today';

type Range = 7 | 30;

function rangeDays(data: StoredData, end: number, n: number) {
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1)).map((ts) => ({ ts, day: data.days[dayKey(ts)] as DaySummary | undefined }));
}

function sumApps(list: { day?: DaySummary }[]) {
  const m = new Map<string, number>();
  for (const { day } of list) if (day) for (const [p, u] of Object.entries(day.apps)) m.set(p, (m.get(p) ?? 0) + u.ms);
  return [...m].filter(([, v]) => v >= 1000).sort((a, b) => b[1] - a[1]);
}

export function Trends({ openDay }: { openDay: (ts: number) => void }) {
  const data = useData();
  const ranking = useRanking(data);
  const [range, setRange] = useState<Range>(7);
  const [sel, setSel] = useState<string | null>(null);
  const today = startOfDay(Date.now());

  const view = useMemo(() => {
    const list = rangeDays(data, today, range);
    const prev = rangeDays(data, addDays(today, -range), range);
    const withData = list.filter((d) => d.day);
    // Today isn't finished, so it isn't counted in averages.
    const finished = withData.filter((d) => d.day!.complete);
    const prevFinished = prev.filter((d) => d.day?.complete);
    const avg = finished.length ? finished.reduce((s, d) => s + d.day!.total, 0) / finished.length : 0;
    // Only compare with the period before once it has enough days saved to be fair.
    const comparable = prevFinished.length >= 3;
    const prevAvg = comparable ? prevFinished.reduce((s, d) => s + d.day!.total, 0) / prevFinished.length : 0;

    const apps = sumApps(list);
    // Per-app daily averages for the period before (only when it's comparable)
    const prevApps = new Map(comparable ? sumApps(prevFinished).map(([p, v]) => [p, v / prevFinished.length] as [string, number]) : []);
    // Per-day app averages over the same finished days as the big "Daily average", so the
    // percentages and times in Top apps line up with it (today is still going, so it's left out).
    const avgBase = finished.length ? finished : withData;
    const perDay = sumApps(avgBase).map(([p, v]) => [p, v / avgBase.length] as [string, number]);
    const perDayTotal = perDay.reduce((s, [, v]) => s + v, 0);
    const shown = apps.slice(0, 5).map(([p]) => p);
    const colors = colorsFor(shown, ranking);
    const columns: Column[] = list.map(({ ts, day }) => {
      const segs = new Map<string, number>();
      if (day) for (const [p, u] of Object.entries(day.apps)) segs.set(shown.includes(p) ? p : OTHER, (segs.get(shown.includes(p) ? p : OTHER) ?? 0) + u.ms);
      const d = new Date(ts);
      return {
        key: String(ts),
        label:
          range === 7 ? d.toLocaleDateString(undefined, { weekday: 'short' }) : d.getDate() === 1 || ts === list[0].ts || d.getDay() === 1 ? String(d.getDate()) : '',
        segments: [...shown, OTHER].filter((p) => segs.has(p)).map((p) => [p, segs.get(p)!] as [string, number]),
        total: day?.total ?? 0,
        faded: !!day && !day.complete,
      };
    });
    const limit = data.settings.limitMin * 60_000;
    // Free days have no limit, so they aren't judged against it (their time still counts in averages).
    const judged = finished.filter((d) => !data.settings.freeDays.includes(d.day!.key));
    const under = judged.filter((d) => d.day!.total <= limitOn(d.day!.key, data.settings.limitHistory, data.settings.limitMin) * 60_000).length;
    const unlocks = finished.length ? Math.round(finished.reduce((s, d) => s + d.day!.unlocks, 0) / finished.length) : 0;
    const lowest = finished.length ? finished.reduce((a, b) => (b.day!.total < a.day!.total ? b : a)) : null;
    // Average per time section (over finished days)
    const secTotals = data.settings.sections.map(() => 0);
    let secDays = 0;
    for (const { day } of finished) {
      if (!day || !Object.values(day.apps).some((u) => u.q)) continue;
      secDays++;
      sectionUsage(day, data.settings.sections).forEach((s, i) => (secTotals[i] += s.total));
    }
    const secs = sectionUsage(undefined, data.settings.sections).map((s, i) => ({ ...s, avg: secDays ? secTotals[i] / secDays : 0 }));
    return {
      list,
      withData,
      finished,
      avg,
      judged,
      prevAvg,
      comparable,
      perDay,
      perDayTotal,
      apps,
      prevApps,
      colors,
      shown,
      columns,
      limit,
      under,
      unlocks,
      lowest,
      secs,
      total: withData.reduce((s, d) => s + d.day!.total, 0),
    };
  }, [data, ranking, range, today]);

  const change = view.prevAvg && view.avg ? (view.avg - view.prevAvg) / view.prevAvg : null;
  const picked = sel ? view.list.find((d) => String(d.ts) === sel) : null;
  const secMax = Math.max(...view.secs.map((s) => s.avg), 1);

  return (
    <>
      <header className="head">
        <p className="head-hello">How it’s going</p>
        <div className="head-row">
          <h1 className="head-title">Trends</h1>
          <Seg
            options={[
              [7, '7 days'],
              [30, '30 days'],
            ]}
            value={range}
            onChange={(r: Range) => {
              setRange(r);
              setSel(null);
            }}
          />
        </div>
        <p key={range} className="head-date">
          {new Date(view.list[0].ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} –{' '}
          {new Date(today).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
        </p>
      </header>

      <div className="stack">
        <Reveal className="hero hero-flat">
          <span className="hero-kicker">Daily average</span>
          <b className="hero-total tnum">{view.finished.length ? <CountUp value={view.avg} format={fmtDur} /> : '–'}</b>
          {change !== null ? (
            <span key={range} className={`trend ${change > 0 ? 'up' : 'down'}`}>
              {change > 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
              {Math.abs(Math.round(change * 100))}% {change > 0 ? 'more' : 'less'} than the {range} days before
            </span>
          ) : (
            <span className="hero-sub">
              {view.finished.length
                ? `Over ${view.finished.length} finished ${view.finished.length === 1 ? 'day' : 'days'}`
                : 'Come back tomorrow for your first full day'}
            </span>
          )}
        </Reveal>

        <WrappedCard data={data} />

        <Reveal as="div" className="tiles stagger">
          <div className="tile">
            <span className="tile-label">Under limit</span>
            <b className="tile-value tnum">
              <CountUp value={view.under} />/{view.judged.length}
            </b>
            <span className="tile-foot">days</span>
          </div>
          <div className="tile">
            <span className="tile-label">Unlocks</span>
            <b className="tile-value tnum">
              <CountUp value={view.unlocks} />
            </b>
            <span className="tile-foot">a day</span>
          </div>
          <div className="tile">
            <span className="tile-label">Lightest</span>
            <b className="tile-value tnum">{view.lowest ? fmtDur(view.lowest.day!.total) : '–'}</b>
            <span className="tile-foot">{view.lowest ? new Date(view.lowest.ts).toLocaleDateString(undefined, { weekday: 'short' }) : ''}</span>
          </div>
        </Reveal>

        <Reveal className="card">
          <div className="card-head">
            <h2 className="section-title">Every day</h2>
            <span className="card-hint">Total {fmtDur(view.total)}</span>
          </div>
          <div className="readout" aria-live="polite">
            <div key={sel ?? 'none'} className="readout-in">
              {picked ? (
                <>
                  <b>
                    {new Date(picked.ts).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })} ·{' '}
                    {picked.day ? fmtDur(picked.day.total) : 'no data'}
                    {data.settings.freeDays.includes(dayKey(picked.ts)) && ' · free day 🚗'}
                  </b>
                  {picked.day && (
                    <button className="link-btn" onClick={() => openDay(picked.ts)}>
                      <CalendarDays size={15} /> Open this day
                    </button>
                  )}
                </>
              ) : (
                <span>Tap a bar to see that day</span>
              )}
            </div>
          </div>
          <StackedColumns
            key={range}
            columns={view.columns}
            colors={view.colors}
            minMax={60 * 60_000}
            selected={sel}
            onSelect={setSel}
            lines={[
              ...(view.avg ? [{ value: view.avg, label: `avg ${fmtDur(view.avg)}`, kind: 'avg' as const }] : []),
              { value: view.limit, label: `limit ${fmtDur(view.limit)}`, kind: 'limit' as const },
            ]}
            height={160}
          />
          <div className="keyrow stagger">
            {[...view.shown, OTHER].map((p) => (
              <span key={p} className="key">
                <span className="swatch" style={{ background: view.colors.get(p) }} />
                {nameOf(p)}
              </span>
            ))}
          </div>
        </Reveal>

        {view.perDay.length > 0 && (
          <Breakdown
            title="Top apps"
            hint="average per day"
            centerLabel="Per day"
            apps={view.perDay}
            total={view.perDayTotal}
            ranking={ranking}
            extra={(pkg) => {
              if (pkg === OTHER || !view.comparable) return null;
              const before = view.prevApps.get(pkg);
              const now = view.perDay.find(([p]) => p === pkg)?.[1] ?? 0;
              if (!before) return <span className="chg new">new</span>;
              const c = Math.round(((now - before) / before) * 100);
              if (c === 0) return null;
              return <span className={`chg ${c > 0 ? 'up' : 'down'}`}>{c > 0 ? `+${c}` : c}%</span>;
            }}
          />
        )}

        <Reveal className="card">
          <div className="card-head">
            <h2 className="section-title">Average by section</h2>
            <span className="card-hint">per day</span>
          </div>
          <ul className="sections stagger">
            {view.secs.map(({ section: s, avg }) => (
              <li key={s.id} className="sec">
                <div className="sec-row">
                  <span className="sec-emoji" aria-hidden>
                    {s.emoji}
                  </span>
                  <span className="sec-main">
                    <span className="sec-name">{s.name}</span>
                    <span className="sec-bar">
                      <span style={{ width: `${(avg / secMax) * 100}%` }} />
                    </span>
                  </span>
                  <span className="sec-right">
                    <b className="tnum">{avg ? fmtDur(avg) : '–'}</b>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </>
  );
}
