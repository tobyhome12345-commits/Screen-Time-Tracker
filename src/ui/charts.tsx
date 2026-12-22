import { useContext, useMemo, useState, type ReactNode } from 'react';
import { boing, useTween, vars } from './motion';
import { iconFor, labelFor } from '../data/store';
import { fmtDur } from '../tracking/engine';
import { OTHER } from './colors';
import { OpenApp } from './openApp';

/* Hand-drawn SVG charts. Every chart labels its apps by name/icon as well as colour. */

export function AppIcon({ pkg, size = 36 }: { pkg: string; size?: number }) {
  if (pkg === OTHER) {
    return (
      <span className="app-icon other" style={{ width: size, height: size }} aria-hidden>
        •••
      </span>
    );
  }
  const icon = iconFor(pkg);
  const name = labelFor(pkg);
  return (
    <span className="app-icon" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden>
      {icon ? <img src={icon} alt="" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export const nameOf = (pkg: string) => (pkg === OTHER ? 'Other apps' : labelFor(pkg));

/* ───── Semi-circle gauge (today vs daily limit) ───── */

/** The needle-less gauge: ticks and number sweep up together, turning red as they pass the limit. */
export function Gauge({ value, limit, live, free, children }: { value: number; limit: number; live?: boolean; free?: boolean; children: (shown: number) => ReactNode }) {
  const shown = useTween(value, { dur: 1300 });
  const N = 27;
  const W = 310;
  const cx = W / 2;
  const cy = 150;
  const r1 = 116;
  const r2 = 148;
  const ratio = limit > 0 ? shown / limit : 0;
  const lit = Math.min(N, Math.round(Math.min(1, ratio) * N));
  const over = ratio > 1 && !free;
  return (
    <div className={`gauge${over ? ' is-over' : ''}`}>
      <svg viewBox={`0 -2 ${W} ${cy + 10}`} role="img" aria-label={`${Math.round((limit > 0 ? value / limit : 0) * 100)}% of your ${free ? 'usual ' : ''}daily limit`}>
        {Array.from({ length: N }, (_, i) => {
          const a = Math.PI - (i / (N - 1)) * Math.PI;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          return (
            <line
              key={i}
              className={`tick${i < lit ? ' on' : ''}${over ? ' over' : ''}${live && i === lit - 1 && !over ? ' lead' : ''}`}
              x1={cx + cos * r1}
              y1={cy - sin * r1}
              x2={cx + cos * r2}
              y2={cy - sin * r2}
            />
          );
        })}
      </svg>
      <div className="gauge-mid">{children(shown)}</div>
    </div>
  );
}

/* ───── Donut ───── */

const polar = (cx: number, cy: number, r: number, a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];

function arcPath(cx: number, cy: number, r: number, a0: number, a1: number) {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
}

export function Donut({ items, colors, total, centerLabel = 'Total' }: { items: [string, number][]; colors: Map<string, string>; total: number; centerLabel?: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const S = 220;
  const c = S / 2;
  const r = 84;
  const sum = items.reduce((s, [, v]) => s + v, 0) || 1;
  const gap = items.length > 1 ? 0.045 : 0;
  let a = 0;
  const picked = items.find(([p]) => p === sel);
  return (
    <div className="donut">
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Share of screen time by app">
        <circle cx={c} cy={c} r={r} className="donut-track" />
        {items.map(([pkg, v]) => {
          const span = (v / sum) * Math.PI * 2;
          const draw = { animationDuration: `${(span / (Math.PI * 2)) * 900}ms`, animationDelay: `${150 + (a / (Math.PI * 2)) * 900}ms` };
          const a0 = a + gap / 2;
          const a1 = a + Math.max(span - gap / 2, gap / 2 + 0.001);
          a += span;
          const path = span >= Math.PI * 2 - 0.0001 ? undefined : arcPath(c, c, r, a0, a1);
          return path ? (
            <path
              key={pkg}
              d={path}
              pathLength={1}
              className={`donut-seg${sel && sel !== pkg ? ' dim' : ''}${sel === pkg ? ' sel' : ''}`}
              style={{ stroke: colors.get(pkg), ...draw }}
              onClick={() => setSel(sel === pkg ? null : pkg)}
            />
          ) : (
            <circle key={pkg} cx={c} cy={c} r={r} pathLength={1} className="donut-seg" style={{ stroke: colors.get(pkg), ...draw }} />
          );
        })}
      </svg>
      <div className="donut-mid" aria-live="polite">
        <div className="donut-in" key={sel ?? 'total'}>
          {picked ? (
            <>
              <span className="donut-label">{nameOf(picked[0])}</span>
              <b className="tnum">{fmtDur(picked[1])}</b>
              <span className="donut-label">{Math.round((picked[1] / sum) * 100)}%</span>
            </>
          ) : (
            <>
              <span className="donut-label">{centerLabel}</span>
              <b className="tnum">{fmtDur(total)}</b>
              <span className="donut-label">tap a slice</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───── Bubbles (packed circles, area = time) ───── */

interface Circle {
  x: number;
  y: number;
  r: number;
}

/** Greedy circle packing: biggest in the middle, each next one tucked in as close to the middle as it fits. */
export function pack(radii: number[], pad = 3): Circle[] {
  const placed: Circle[] = [];
  for (const r of radii) {
    if (!placed.length) {
      placed.push({ x: 0, y: 0, r });
      continue;
    }
    const cands: [number, number][] = [];
    for (const a of placed) {
      for (let k = 0; k < 24; k++) {
        const t = (k / 24) * Math.PI * 2;
        cands.push([a.x + Math.cos(t) * (a.r + r + pad), a.y + Math.sin(t) * (a.r + r + pad)]);
      }
      for (const b of placed) {
        if (a === b) continue;
        // positions touching both a and b
        const ra = a.r + r + pad;
        const rb = b.r + r + pad;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d === 0 || d > ra + rb || d < Math.abs(ra - rb)) continue;
        const l = (ra * ra - rb * rb + d * d) / (2 * d);
        const h = Math.sqrt(Math.max(0, ra * ra - l * l));
        const mx = a.x + (dx * l) / d;
        const my = a.y + (dy * l) / d;
        cands.push([mx + (h * dy) / d, my - (h * dx) / d], [mx - (h * dy) / d, my + (h * dx) / d]);
      }
    }
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (const [x, y] of cands) {
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + pad - 0.01)) continue;
      // squash vertically a little so the cluster suits a wide card
      const dd = Math.hypot(x, y * 1.35);
      if (dd < bestD) {
        bestD = dd;
        best = [x, y];
      }
    }
    placed.push({ x: best![0], y: best![1], r });
  }
  return placed;
}

export function Bubbles({ items, colors }: { items: [string, number][]; colors: Map<string, string> }) {
  const sum = items.reduce((s, [, v]) => s + v, 0) || 1;
  const layout = useMemo(() => {
    const circles = pack(items.map(([, v]) => Math.max(14, Math.sqrt(v / sum) * 100)));
    const minX = Math.min(...circles.map((c) => c.x - c.r));
    const maxX = Math.max(...circles.map((c) => c.x + c.r));
    const minY = Math.min(...circles.map((c) => c.y - c.r));
    const maxY = Math.max(...circles.map((c) => c.y + c.r));
    return { circles, box: [minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4] };
  }, [items, sum]);
  const [bx, by, bw, bh] = layout.box;
  return (
    <div className="bubbles">
      <svg viewBox={`${bx} ${by} ${bw} ${bh}`} role="img" aria-label="Share of screen time by app, as bubbles">
        {items.map(([pkg, v], i) => {
          const c = layout.circles[i];
          const pct = Math.round((v / sum) * 100);
          const icon = pkg !== OTHER ? iconFor(pkg) : null;
          const showIcon = c.r >= 30;
          const is = c.r * 0.62;
          const fs = Math.max(11, Math.min(26, c.r * 0.4));
          return (
            <g key={pkg} className="bubble" style={vars({ '--i': i })} onClick={(e) => boing(e.currentTarget.firstElementChild!)}>
              <g className="bubble-tap">
                <g className="bubble-bob">
                  <circle cx={c.x} cy={c.y} r={c.r} style={{ fill: colors.get(pkg) }} />
                  {showIcon && icon && <image href={icon} x={c.x - is / 2} y={c.y - is * 0.92} width={is} height={is} />}
                  {showIcon && !icon && (
                    <text className="bubble-name" x={c.x} y={c.y - fs * 0.45} style={{ fontSize: fs * 0.62 }}>
                      {nameOf(pkg).slice(0, 10)}
                    </text>
                  )}
                  <text className="bubble-pct tnum" x={c.x} y={showIcon ? c.y + fs * 0.95 : c.y + fs * 0.36} style={{ fontSize: fs }}>
                    {pct}%
                  </text>
                  <title>{`${nameOf(pkg)}: ${fmtDur(v)} (${pct}%)`}</title>
                </g>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Colour key + numbers for donut/bubbles. */
export function Legend({ items, colors, total, extra }: { items: [string, number][]; colors: Map<string, string>; total: number; extra?: (pkg: string) => ReactNode }) {
  const openApp = useContext(OpenApp);
  return (
    <ul className="legend stagger">
      {items.map(([pkg, v]) => (
        <li key={pkg}>
          <button disabled={pkg === OTHER} onClick={() => openApp(pkg)}>
            <span className="swatch" style={{ background: colors.get(pkg) }} />
            <AppIcon pkg={pkg} size={26} />
            <span className="legend-name">{nameOf(pkg)}</span>
            {extra?.(pkg)}
            <span className="legend-val tnum">{fmtDur(v)}</span>
            <span className="legend-pct tnum">{total ? Math.round((v / total) * 100) : 0}%</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ───── Stacked columns (hours of a day, or days of a range) ───── */

export interface Column {
  key: string;
  /** Tick label under the column ('' for none) */
  label: string;
  segments: [string, number][];
  total: number;
  faded?: boolean;
}

function topRounded(x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
}

export function StackedColumns({
  columns,
  colors,
  minMax,
  lines = [],
  selected,
  onSelect,
  height = 150,
}: {
  columns: Column[];
  colors: Map<string, string>;
  minMax: number;
  lines?: { value: number; label: string; kind: 'avg' | 'limit' }[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  height?: number;
}) {
  const W = 340;
  const H = height;
  const n = columns.length;
  const max = Math.max(minMax, ...columns.map((c) => c.total), ...lines.map((l) => l.value * 1.05));
  const slot = W / n;
  const bw = Math.max(3, Math.min(26, slot * (n > 20 ? 0.62 : 0.56)));
  const y = (v: number) => H - (v / max) * (H - 8);
  return (
    <svg className="columns" viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label="Screen time chart">
      <line className="base" x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} />
      {columns.map((c, i) => {
        const x = i * slot + (slot - bw) / 2;
        const segs = c.segments.filter(([, v]) => v > 0);
        let acc = 0;
        const dim = selected !== null && selected !== c.key;
        return (
          <g
            key={c.key}
            className={`col${dim ? ' dim' : ''}${selected === c.key ? ' sel' : ''}${c.faded ? ' faded' : ''}`}
            onClick={() => onSelect(selected === c.key ? null : c.key)}
          >
            <rect className="hit" x={i * slot} y={0} width={slot} height={H + 20} />
            <g className="grow" style={{ transformOrigin: `0 ${H}px`, animationDelay: `${120 + (i / n) * 420}ms` }}>
              {segs.map(([pkg, v], j) => {
                const top = y(acc + v);
                const bottom = y(acc);
                acc += v;
                const h = Math.max(0, bottom - top - (j < segs.length - 1 ? 0 : 0));
                const isTop = j === segs.length - 1;
                const gapH = Math.max(0.5, h - (j > 0 ? 1.5 : 0));
                return isTop ? (
                  <path key={pkg} d={topRounded(x, top, bw, gapH, 4)} style={{ fill: colors.get(pkg) }} />
                ) : (
                  <rect key={pkg} x={x} y={top} width={bw} height={gapH} style={{ fill: colors.get(pkg) }} />
                );
              })}
              {c.total > 0 && segs.length === 0 && <rect x={x} y={y(c.total)} width={bw} height={H - y(c.total)} className="plain" />}
            </g>
            {c.label && (
              <text className={`axis${selected === c.key ? ' on' : ''}`} x={x + bw / 2} y={H + 15} textAnchor="middle">
                {c.label}
              </text>
            )}
          </g>
        );
      })}
      {lines.map((l) => (
        <g key={l.kind} className={`ref ref-${l.kind}`}>
          <line x1={0} x2={W} y1={y(l.value)} y2={y(l.value)} />
          <text x={l.kind === 'avg' ? 0 : W} y={y(l.value) - 4} textAnchor={l.kind === 'avg' ? 'start' : 'end'}>
            {l.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
