import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

/* Motion building blocks. The look of each animation lives in motion.css; this file decides *when*
   things move: on first view (not off-screen), on a real change (not on the quiet refresh every
   minute), and not at all when the phone is set to "Remove animations". */

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** CSS custom properties in a style prop. */
export const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;

const Seen = createContext(true);

/** A block whose animations (its own and everything inside) wait until it's on screen, and pause when it's not. */
export function Reveal({ as = 'section', className = '', children, ...rest }: { as?: 'section' | 'div' | 'button'; children?: ReactNode } & HTMLAttributes<HTMLElement>) {
  const Tag = as as 'section';
  const ref = useRef<HTMLElement>(null);
  const [vis, setVis] = useState(false);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const show = (on: boolean) => {
      setVis(on);
      if (on) setSeen(true);
    };
    if (typeof IntersectionObserver !== 'function') return show(true);
    const io = new IntersectionObserver((es) => show(es[es.length - 1].isIntersecting), { threshold: 0.06 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`${className} reveal${vis ? ' vis' : ''}`} {...rest}>
      <Seen.Provider value={seen}>{children}</Seen.Provider>
    </Tag>
  );
}

/** Glides to `target` from wherever it was (from 0 the first time, unless `instant`). */
export function useTween(target: number, { dur = 1000, instant = false } = {}): number {
  const seen = useContext(Seen);
  const [v, setV] = useState(() => (instant || reducedMotion() ? target : 0));
  const cur = useRef(v);
  useEffect(() => {
    if (!seen || cur.current === target) return;
    if (reducedMotion()) {
      cur.current = target;
      setV(target);
      return;
    }
    const from = cur.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / dur));
      cur.current = p < 1 ? from + (target - from) * (1 - (1 - p) ** 4) : target;
      setV(cur.current);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, dur, seen]);
  return v;
}

/** A number that counts up to its value, and glides when the value changes. */
export function CountUp({
  value,
  format = (n) => String(Math.round(n)),
  dur,
  instant,
}: {
  value: number;
  format?: (n: number) => string;
  dur?: number;
  instant?: boolean;
}) {
  return <>{format(useTween(value, { dur, instant }))}</>;
}

/** Which way a value last moved: 1 forward, -1 back, 0 not yet. Stays put between changes. */
export function useDirection(value: number): number {
  const r = useRef({ value, dir: 0 });
  if (r.current.value !== value) r.current = { value, dir: value > r.current.value ? 1 : -1 };
  return r.current.dir;
}

/** Two-or-more-way switch with a key that slides across. */
export function Seg<T extends string | number>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  const at = options.findIndex(([v]) => v === value);
  return (
    <div className="seg" role="tablist" style={vars({ '--n': options.length, '--at': at })}>
      <span className="seg-thumb" aria-hidden />
      {options.map(([v, label]) => (
        <button key={v} role="tab" aria-selected={v === value} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Children (marked with data-flip) glide to their new spot when the list changes shape. */
export function useFlip(ref: RefObject<HTMLElement | null>) {
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    ref.current?.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
      const id = el.dataset.flip!;
      now.set(id, el.offsetTop);
      const before = last.current.get(id);
      if (before !== undefined && before !== el.offsetTop && !reducedMotion())
        el.animate([{ transform: `translateY(${before - el.offsetTop}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
    });
    last.current = now;
  });
}

/** Squash-and-stretch when something is tapped. */
export function boing(el: Element) {
  if (reducedMotion()) return;
  el.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.16, 0.88)' }, { transform: 'scale(0.93, 1.1)' }, { transform: 'scale(1.05, 0.96)' }, { transform: 'scale(1)' }],
    { duration: 520, easing: 'ease-out' },
  );
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Sparks flying out from the middle of the parent (plays once each time it mounts). */
export function Sparks({ n = 18 }: { n?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
        const d = rand(48, 104);
        return vars({ '--x': `${Math.cos(a) * d}px`, '--y': `${Math.sin(a) * d}px`, '--s': rand(0.6, 1.4), '--t': `${rand(450, 800)}ms` });
      }),
    [n],
  );
  return (
    <span className="sparks" aria-hidden>
      {bits.map((s, i) => (
        <i key={i} style={s} />
      ))}
    </span>
  );
}

/** Full-screen confetti with a message, for reaching a streak milestone. */
export function Celebrate({ emoji, title, onDone }: { emoji: string; title: string; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const id = setTimeout(() => done.current(), 3200);
    return () => clearTimeout(id);
  }, []);
  const bits = useMemo(
    () =>
      Array.from({ length: reducedMotion() ? 0 : 60 }, (_, i) => ({
        ...vars({ '--x': `${rand(-60, 60)}px`, '--r': `${rand(360, 1080)}deg`, '--t': `${rand(1500, 2700)}ms`, '--w': `${rand(0, 500)}ms` }),
        left: `${rand(0, 100)}%`,
        background: ['var(--accent)', '#ffb45c', '#ffffff', 'var(--c3)', 'var(--c1)'][i % 5],
      })),
    [],
  );
  return createPortal(
    <div className="celebrate" role="status" onClick={() => done.current()}>
      {bits.map((s, i) => (
        <i key={i} style={s} />
      ))}
      <div className="celebrate-card">
        <span>{emoji}</span>
        <b>{title}</b>
        <small>Milestone unlocked!</small>
      </div>
    </div>,
    document.body,
  );
}

/** Keeps something on screen just long enough to animate out after it closes. */
export function useLeaving(open: boolean, ms = 240) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) return setMounted(true);
    const id = setTimeout(() => setMounted(false), reducedMotion() ? 0 : ms);
    return () => clearTimeout(id);
  }, [open, ms]);
  return { mounted: open || mounted, leaving: !open && mounted };
}
