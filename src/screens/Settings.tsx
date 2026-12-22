import { useRef, useState } from 'react';
import { Minus, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { DEFAULT_SETTINGS, updateSettings, useData } from '../data/store';
import { fmtDur } from '../tracking/engine';
import { SECTION_EMOJIS, fmtClock, withEnds, type Section } from '../tracking/sections';
import { Reveal, useDirection, useFlip, vars } from '../ui/motion';

const toInput = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const fromInput = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return Math.round((h * 60 + (m || 0)) / 15) * 15;
};

export function Settings({ openHealth }: { openHealth: () => void }) {
  const data = useData();
  const { limitMin, sections } = data.settings;
  const [emojiFor, setEmojiFor] = useState<string | null>(null);
  const list = withEnds(sections);
  const dir = useDirection(limitMin);
  const rows = useRef<HTMLUListElement>(null);
  useFlip(rows);

  const setSection = (id: string, patch: Partial<Section>) => {
    let next = sections.map((s) => (s.id === id ? { ...s, ...patch } : s));
    // Two sections can't start at the same time: nudge the edited one forward.
    if (patch.start !== undefined) {
      let start = ((patch.start % 1440) + 1440) % 1440;
      while (next.some((s) => s.id !== id && s.start === start)) start = (start + 15) % 1440;
      next = next.map((s) => (s.id === id ? { ...s, start } : s));
    }
    void updateSettings({ sections: next });
  };
  const addSection = () => {
    // Put it halfway through the longest section.
    const longest = list.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
    let start = Math.round((longest.start + (longest.end - longest.start) / 2) / 15) * 15;
    start %= 1440;
    while (sections.some((s) => s.start === start)) start = (start + 15) % 1440;
    void updateSettings({ sections: [...sections, { id: `s${Date.now().toString(36)}`, name: 'New section', emoji: '⭐', start }] });
  };

  return (
    <>
      <header className="head">
        <p className="head-hello">Make it yours</p>
        <div className="head-row">
          <h1 className="head-title">Settings</h1>
        </div>
      </header>
      <div className="stack">
        <Reveal className="card">
          <h2 className="section-title">Daily limit</h2>
          <p className="muted small">What the gauge on Today fills up to.</p>
          <div className="stepper">
            <button className="round-btn" aria-label="15 minutes less" disabled={limitMin <= 15} onClick={() => updateSettings({ limitMin: limitMin - 15 })}>
              <Minus size={22} />
            </button>
            <b key={limitMin} className="stepper-val tnum" style={vars({ '--dy': `${dir * 22}px` })}>
              {fmtDur(limitMin * 60_000)}
            </b>
            <button className="round-btn" aria-label="15 minutes more" disabled={limitMin >= 16 * 60} onClick={() => updateSettings({ limitMin: limitMin + 15 })}>
              <Plus size={22} />
            </button>
          </div>
          <div className="chips">
            {[60, 120, 180, 240, 300].map((m) => (
              <button key={m} className="chip" aria-pressed={limitMin === m} onClick={() => updateSettings({ limitMin: m })}>
                {m / 60}h
              </button>
            ))}
          </div>
        </Reveal>

        <Reveal className="card">
          <div className="card-head">
            <h2 className="section-title">Time sections</h2>
            <button className="link-btn" onClick={() => updateSettings({ sections: DEFAULT_SETTINGS.sections })}>
              <RotateCcw size={14} /> Reset
            </button>
          </div>
          <p className="muted small">Each section runs until the next one starts. Times snap to 15 minutes.</p>
          <ul className="sec-edit stagger" ref={rows}>
            {list.map((s) => (
              <li key={s.id} data-flip={s.id}>
                <div className="sec-edit-row">
                  <button className="sec-emoji big" aria-label="Change emoji" onClick={() => setEmojiFor(emojiFor === s.id ? null : s.id)}>
                    {s.emoji}
                  </button>
                  <input className="text-in" value={s.name} maxLength={20} aria-label="Section name" onChange={(e) => setSection(s.id, { name: e.target.value })} />
                  <input
                    className="time-in"
                    type="time"
                    step={900}
                    value={toInput(s.start)}
                    aria-label={`${s.name} starts`}
                    onChange={(e) => e.target.value && setSection(s.id, { start: fromInput(e.target.value) })}
                  />
                  <button
                    className="icon-btn sm"
                    aria-label={`Delete ${s.name}`}
                    disabled={sections.length <= 1}
                    onClick={() => updateSettings({ sections: sections.filter((x) => x.id !== s.id) })}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                <span className="sec-edit-range">
                  {fmtClock(s.start)} – {fmtClock(s.end)}
                </span>
                {emojiFor === s.id && (
                  <div className="emoji-grid stagger">
                    {SECTION_EMOJIS.map((e) => (
                      <button
                        key={e}
                        aria-pressed={e === s.emoji}
                        onClick={() => {
                          setSection(s.id, { emoji: e });
                          setEmojiFor(null);
                        }}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <button className="btn btn-soft btn-block" disabled={sections.length >= 10} onClick={addSection}>
            <Plus size={18} /> Add a section
          </button>
        </Reveal>

        <Reveal className="card">
          <h2 className="section-title">Tracking</h2>
          <p className="muted small">See exactly what the app is reading from Android, and compare it with Digital Wellbeing.</p>
          <button className="btn btn-primary btn-block" onClick={openHealth}>
            <ShieldCheck size={18} /> Data check
          </button>
        </Reveal>
        <p className="foot-note">Power Down · everything stays on your phone</p>
      </div>
    </>
  );
}
