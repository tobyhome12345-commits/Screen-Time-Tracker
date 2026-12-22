import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { labelFor, refresh, useData } from '../data/store';
import { fmtDur } from '../tracking/engine';

const when = (ts: number) => new Date(ts).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Shows what the tracker is reading, so you can trust (or question) the numbers. */
export function HealthSheet({ leaving, onClose }: { leaving: boolean; onClose: () => void }) {
  const data = useData();
  const h = data.health;
  const [busy, setBusy] = useState(false);
  const saved = Object.values(data.days);
  const partial = saved.filter((d) => !d.covered).length;
  return (
    <>
      <div className={`scrim${leaving ? ' leaving' : ''}`} onClick={onClose} />
      <div className={`sheet${leaving ? ' leaving' : ''}`} role="dialog" aria-label="Data check">
        <h2>Data check</h2>
        {h?.error ? <p className="err">Last read failed: {h.error}</p> : <p className="ok">✓ Reading Android’s usage records</p>}
        <dl className="kv stagger">
          <dt>Last updated</dt>
          <dd>{h ? when(h.refreshedAt) : '–'}</dd>
          <dt>Android’s records go back to</dt>
          <dd>{h && h.firstAny > 0 ? when(h.firstAny) : '–'}</dd>
          <dt>Records read</dt>
          <dd className="tnum">{h ? h.eventCount.toLocaleString() : '–'}</dd>
          <dt>Read time</dt>
          <dd className="tnum">{h ? `${h.queryMs} ms` : '–'}</dd>
          <dt>Days saved in this app</dt>
          <dd className="tnum">
            {saved.length}
            {partial ? ` (${partial} partial)` : ''}
          </dd>
          <dt>Home screen (not counted)</dt>
          <dd>{h?.homePackages.length ? h.homePackages.map(labelFor).join(', ') : '–'}</dd>
          <dt>Total saved screen time</dt>
          <dd className="tnum">{fmtDur(saved.reduce((s, d) => s + d.total, 0))}</dd>
        </dl>
        <p className="muted" style={{ fontSize: 14 }}>
          <b>Check it against your phone:</b> open Settings → Digital Wellbeing and compare today’s total. They should be within a few minutes. (Small differences are
          normal: Samsung counts a few things, like the home screen, slightly differently.)
        </p>
        <p className="muted" style={{ fontSize: 14 }}>
          Android keeps detailed records for about a week, so open this app at least once a week and every day gets saved for good.
        </p>
        <div className="stack" style={{ gap: 10, marginTop: 14 }}>
          <button
            className="btn btn-primary btn-block"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              // Long enough to see that something happened.
              await Promise.all([refresh(), new Promise((r) => setTimeout(r, 600))]);
              setBusy(false);
            }}
          >
            <RefreshCw size={18} className={busy ? 'spin' : undefined} />
            {busy ? 'Reading…' : 'Re-read now'}
          </button>
          <button className="btn btn-soft btn-block" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </>
  );
}
