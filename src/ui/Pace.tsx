import type { StoredData } from '../data/store';
import { fmtDur, type DaySummary } from '../tracking/engine';
import { paceFor } from '../tracking/insights';
import { Reveal } from './motion';

const W = 340;
const H = 120;
const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** Today's running total against a usual day, and where today is heading. */
export function PaceCard({ day, data, limitMin, free }: { day: DaySummary; data: StoredData; limitMin: number; free: boolean }) {
  const now = Math.max(day.computedAt, Date.now());
  const pace = paceFor(data.days, data.settings.freeDays, now);
  if (!pace) return null;
  const at = new Date(now);
  const hour = at.getHours() + at.getMinutes() / 60;
  const limit = limitMin * 60_000;
  const diff = day.total - pace.usualNow;
  const same = Math.abs(diff) < 5 * 60_000;
  const max = Math.max(pace.usual[24], pace.projected, day.total, free ? 0 : limit) * 1.06 || 1;
  const x = (h: number) => (h / 24) * W;
  const y = (v: number) => H - (v / max) * H;
  const mine: [number, number][] = [[0, H]];
  let run = 0;
  for (let h = 0; h < at.getHours(); h++) mine.push([x(h + 1), y((run += day.hourly[h]))]);
  mine.push([x(hour), y(day.total)]);
  const over = !free && pace.projected > limit;

  return (
    <Reveal className="card pace">
      <div className="card-head">
        <h2 className="section-title">Pace</h2>
        <span className="card-hint">vs your last {pace.basedOn} days</span>
      </div>
      <p className="pace-line">
        {same ? (
          <b>Same as usual</b>
        ) : (
          <>
            <b className={diff > 0 ? 'up' : 'down'}>
              {fmtDur(Math.abs(diff))} {diff > 0 ? 'more' : 'less'}
            </b>{' '}
            than usual
          </>
        )}{' '}
        by now. Heading for about <b>{fmtDur(Math.round(pace.projected / 300_000) * 300_000)}</b>
        {free ? '.' : over ? ', over your limit.' : ', under your limit.'}
      </p>
      <svg viewBox={`-2 -6 ${W + 4} ${H + 26}`} role="img" aria-label={`Today ${fmtDur(day.total)} so far, usually ${fmtDur(pace.usualNow)} by now`}>
        <line className="pace-base" x1={0} x2={W} y1={H} y2={H} />
        {!free && <line className="pace-limit" x1={0} x2={W} y1={y(limit)} y2={y(limit)} />}
        <path className="pace-usual" d={line(pace.usual.map((v, h) => [x(h), y(v)]))} />
        <path className="pace-area" d={`${line(mine)}L${x(hour)} ${H}Z`} />
        <path className="pace-mine" pathLength={1} d={line(mine)} />
        <path
          className="pace-next"
          d={line([[x(hour), y(day.total)], ...pace.usual.flatMap((v, h): [number, number][] => (h > hour ? [[x(h), y(day.total + v - pace.usualNow)]] : []))])}
        />
        <circle className="pace-dot" cx={x(hour)} cy={y(day.total)} r={5} />
        {[0, 6, 12, 18].map((h) => (
          <text key={h} className="pace-hour" x={x(h)} y={H + 16} textAnchor={h ? 'middle' : 'start'}>
            {['12am', '6am', '12pm', '6pm'][h / 6]}
          </text>
        ))}
      </svg>
      <div className="keyrow stagger">
        <span className="key">
          <span className="pace-key" /> Today
        </span>
        <span className="key">
          <span className="pace-key dash" /> Usual day
        </span>
        {!free && (
          <span className="key">
            <span className="pace-key lim" /> Limit
          </span>
        )}
      </div>
    </Reveal>
  );
}
