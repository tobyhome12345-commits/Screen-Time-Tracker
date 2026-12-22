import { useState } from 'react';
import { Car, ChevronLeft, ChevronRight, Flame, Lock, Trophy } from 'lucide-react';
import { useData } from '../data/store';
import { addDays, dayKey, fmtDur, startOfDay } from '../tracking/engine';
import { FREE_DAYS_PER_WEEK, MILESTONES, freeDaysLeft, limitOn, nextMilestone, type DayStatus, type Streaks as StreakInfo } from '../tracking/streaks';
import { useStreaks } from '../ui/colors';
import { Celebrate, CountUp, Reveal, Sparks, boing, useDirection, vars } from '../ui/motion';

const STATUS_WORD: Record<DayStatus, string> = {
  under: 'under your limit',
  over: 'over your limit',
  none: 'no records',
  live: 'today, under so far',
  'live-over': 'today, over your limit',
  free: 'free day',
};
/** Part of a streak's bar on the calendar (free days carry it through). */
const isLinked = (s?: DayStatus) => s === 'under' || s === 'live' || s === 'free';

/** Message under the streak number (shared with the card on Today). */
export function streakMessage(st: StreakInfo, limitMin: number, usedToday: number) {
  if (st.todayFree) return st.current ? 'Free day! No limit today, and your streak is safe 🚗' : 'Free day! No limit today. Start a streak tomorrow 🚗';
  if (st.todayOver) return 'Over your limit today. A fresh streak starts tomorrow 💪';
  const left = Math.max(0, limitMin * 60_000 - usedToday);
  if (st.current <= 1) return `Stay under ${fmtDur(limitMin * 60_000)} today to get it started (${fmtDur(left)} left)`;
  return `Stay under ${fmtDur(limitMin * 60_000)} today to keep it going (${fmtDur(left)} left)`;
}

export function Streaks() {
  const data = useData();
  const st = useStreaks(data);
  const [burst, setBurst] = useState(0);
  const [party, setParty] = useState<(typeof MILESTONES)[number] | null>(null);
  const today = startOfDay(Date.now());
  const todayDay = data.days[dayKey(today)];
  const next = nextMilestone(st.current);
  const statuses = [...st.status.values()];
  const judged = statuses.filter((s) => s === 'under' || s === 'over').length;
  const under = statuses.filter((s) => s === 'under').length;
  const isFree = data.settings.freeDays.includes(dayKey(today));
  const freeLeft = freeDaysLeft(data.settings.freeDays, dayKey(today)) - (isFree ? 1 : 0);

  return (
    <>
      <header className="head">
        <p className="head-hello">Days in a row under your limit</p>
        <div className="head-row">
          <h1 className="head-title">Streaks</h1>
        </div>
      </header>
      <div className="stack">
        <Reveal className={`hero streak-hero${st.todayOver ? ' cold' : ''}`} aria-label="Current streak">
          <div className="streak-big">
            <button
              className="flame-wrap"
              aria-label="Fan the flame"
              onClick={(e) => {
                boing(e.currentTarget.firstElementChild!);
                setBurst(burst + 1);
              }}
            >
              <span className="flame-tap">
                <Flame size={64} strokeWidth={2.2} className="flame" />
              </span>
              {!st.todayOver && st.current > 0 && <Sparks key={burst} />}
            </button>
            <span>
              <b className="streak-num tnum">
                <CountUp value={st.current} />
              </b>
              <span className="streak-unit">day streak</span>
            </span>
          </div>
          <p className="streak-msg">{streakMessage(st, data.settings.limitMin, todayDay?.total ?? 0)}</p>
          {next && (
            <div className="streak-next">
              <span>
                {next.emoji} {next.name}: {next.days - st.current} more {next.days - st.current === 1 ? 'day' : 'days'}
              </span>
              <span className="streak-next-bar">
                <span style={{ width: `${(st.current / next.days) * 100}%` }} />
              </span>
            </div>
          )}
        </Reveal>

        <Reveal as="div" className="tiles stagger">
          <div className="tile">
            <span className="tile-icon t2">
              <Trophy size={18} />
            </span>
            <span className="tile-label">Best streak</span>
            <b className="tile-value tnum">
              <CountUp value={st.best} />
            </b>
            <span className="tile-foot">{st.best === 1 ? 'day' : 'days'}</span>
          </div>
          <div className="tile">
            <span className="tile-icon t3">
              <Flame size={18} />
            </span>
            <span className="tile-label">Days under</span>
            <b className="tile-value tnum">
              <CountUp value={under} />
            </b>
            <span className="tile-foot">of {judged} finished</span>
          </div>
          <div className="tile">
            <span className="tile-icon t1">%</span>
            <span className="tile-label">Success</span>
            <b className="tile-value tnum">
              <CountUp value={judged ? (under / judged) * 100 : 0} />%
            </b>
            <span className="tile-foot">of days</span>
          </div>
        </Reveal>

        <Reveal as="div" className="card free-week">
          <span className="free-main">
            <b>Free days</b>
            <span>{freeLeft} left this week. Use one from the Today tab.</span>
          </span>
          <span className="free-pips stagger" aria-hidden>
            {Array.from({ length: FREE_DAYS_PER_WEEK }, (_, i) => (
              <span key={i} className={i < freeLeft ? 'pip' : 'pip used'}>
                <Car size={20} strokeWidth={2.3} />
              </span>
            ))}
          </span>
        </Reveal>

        <StreakCalendar st={st} />

        <Reveal className="card">
          <div className="card-head">
            <h2 className="section-title">Milestones</h2>
            <span className="card-hint">best: {st.best} days</span>
          </div>
          <ul className="milestones stagger">
            {MILESTONES.map((m) => {
              const got = st.best >= m.days;
              const isNext = !got && m === nextMilestone(st.best);
              return (
                <li key={m.days} className={got ? 'got' : isNext ? 'next' : ''}>
                  {got ? (
                    <button className="ms-emoji" aria-label={`Celebrate ${m.name} again`} onClick={() => setParty(m)}>
                      {m.emoji}
                    </button>
                  ) : (
                    <span className="ms-emoji" aria-hidden>
                      <Lock size={18} />
                    </span>
                  )}
                  <span className="ms-main">
                    <b>{m.name}</b>
                    <span>{m.days} days in a row</span>
                  </span>
                  <span className="ms-right">{got ? 'Unlocked ✓' : isNext ? `${m.days - st.best} to go` : ''}</span>
                </li>
              );
            })}
          </ul>
        </Reveal>
        <p className="foot-note">
          Changing your limit only counts from that day on. Past days keep the limit they had. Free days pause your streak without breaking it, and you get{' '}
          {FREE_DAYS_PER_WEEK} every week (Monday to Sunday).
        </p>
        {party && <Celebrate emoji={party.emoji} title={party.name} onDone={() => setParty(null)} />}
      </div>
    </>
  );
}

function StreakCalendar({ st }: { st: StreakInfo }) {
  const data = useData();
  const now = new Date();
  const [offset, setOffset] = useState(0);
  const dir = useDirection(offset);
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1).getTime();
  const daysIn = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0).getDate();
  const lead = (new Date(first).getDay() + 6) % 7; // Monday first
  const keys = Object.keys(data.days).sort();
  const earliest = keys.length ? new Date(keys[0] + 'T00:00:00') : now;
  const canBack = new Date(first) > new Date(earliest.getFullYear(), earliest.getMonth(), 1);
  const today = startOfDay(Date.now());
  const cells = Array.from({ length: daysIn }, (_, i) => addDays(first, i));

  return (
    <Reveal className="card">
      <div className="card-head">
        <h2 key={offset} className="section-title cal-title" style={vars({ '--dx': `${dir * 24}px` })}>
          {new Date(first).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </h2>
        <div className="row">
          <button className="icon-btn sm" aria-label="Previous month" disabled={!canBack} onClick={() => setOffset(offset - 1)}>
            <ChevronLeft size={18} />
          </button>
          <button className="icon-btn sm" aria-label="Next month" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div key={offset} className="cal" style={vars({ '--dx': `${dir * 60}px` })}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="cal-dow">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {cells.map((ts) => {
          const k = dayKey(ts);
          const s = st.status.get(k);
          const col = (new Date(ts).getDay() + 6) % 7;
          const prev = st.status.get(dayKey(addDays(ts, -1)));
          const next = st.status.get(dayKey(addDays(ts, 1)));
          const good = isLinked(s);
          const joinL = good && col > 0 && isLinked(prev) && new Date(ts).getDate() > 1;
          const joinR = good && col < 6 && isLinked(next) && new Date(ts).getDate() < daysIn;
          const day = data.days[k];
          const label = `${new Date(ts).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}: ${s ? STATUS_WORD[s] : ts > today ? 'not yet' : 'no records'}${day ? `, ${fmtDur(day.total)} of ${fmtDur(limitOn(k, data.settings.limitHistory, data.settings.limitMin) * 60_000)}` : ''}`;
          return (
            <span
              key={k}
              className={`cal-day ${s ?? (ts > today ? 'future' : 'none')}${joinL ? ' jl' : ''}${joinR ? ' jr' : ''}${ts === today ? ' today' : ''}`}
              style={vars({ '--i': lead + new Date(ts).getDate() })}
              aria-label={label}
              title={label}
            >
              {good && <span className="band" />}
              <span className="num tnum">{new Date(ts).getDate()}</span>
              {(s === 'over' || s === 'live-over') && <span className="x" aria-hidden />}
            </span>
          );
        })}
      </div>
      <div className="keyrow cal-key">
        <span className="key">
          <span className="swatch" style={{ background: 'var(--streak)' }} />
          Under limit
        </span>
        <span className="key">
          <span className="swatch dot-over" />
          Over limit
        </span>
        <span className="key">
          <span className="swatch hatch" />
          Free day
        </span>
        <span className="key">
          <span className="swatch ring" />
          Today
        </span>
      </div>
    </Reveal>
  );
}
