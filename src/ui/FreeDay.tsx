import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { setFreeDay, type StoredData } from '../data/store';
import { dayKey } from '../tracking/engine';
import { FREE_DAYS_PER_WEEK, freeDaysLeft, limitOn } from '../tracking/streaks';
import { Reveal, useLeaving } from './motion';
import { Sheet } from './Sheet';

/** Use (or undo) a free day for the day being looked at. Shows nothing on past days that don't need one. */
export function FreeDayCard({ dayKey: key, data }: { dayKey: string; data: StoredData }) {
  const [asking, setAsking] = useState(false);
  const sheet = useLeaving(asking);
  const { freeDays, limitHistory, limitMin } = data.settings;
  const isToday = key === dayKey(Date.now());
  const day = data.days[key];
  const over = !!day && day.total > limitOn(key, limitHistory, limitMin) * 60_000;
  const free = freeDays.includes(key);
  const left = freeDaysLeft(freeDays, key);
  const week = isToday ? 'this week' : 'that week';

  if (free)
    return (
      <Reveal key="on" as="div" className="card free-card on">
        <span className="free-car" aria-hidden>
          🚗
        </span>
        <span className="free-main">
          <b>Free day</b>
          <span>
            {isToday
              ? 'No limit today. Your streak is paused, not broken.'
              : day && !over
                ? 'You stayed under your limit anyway! Undo this and the day counts for your streak.'
                : 'No limit that day, so your streak is safe.'}
          </span>
        </span>
        <button className="link-btn" onClick={() => void setFreeDay(key, false)}>
          <Undo2 size={15} /> Undo
        </button>
      </Reveal>
    );
  if (!isToday && day && !over) return null;
  if (!left)
    return (
      <p className="foot-note">
        Both free days used {week}. You get {FREE_DAYS_PER_WEEK} more every Monday.
      </p>
    );
  return (
    <>
      <Reveal key="off" as="button" className="card free-card" onClick={() => setAsking(true)}>
        <span className="free-car" aria-hidden>
          🚗
        </span>
        <span className="free-main">
          <b>{over ? 'Save your streak' : isToday ? 'Road trip today?' : 'Was it a big day out?'}</b>
          <span>
            Use a free day · {left} left {week}
          </span>
        </span>
      </Reveal>
      {sheet.mounted && (
        <Sheet label="Use a free day?" leaving={sheet.leaving} onClose={() => setAsking(false)}>
          <p>
            Make <b>{isToday ? 'today' : new Date(`${key}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</b> a free day:
            use your phone as much as you like and your streak stays safe 🚗
          </p>
          <p className="muted small">
            Free days pause your streak: they don’t break it, and they don’t add to it. You get {FREE_DAYS_PER_WEEK} a week (Monday to Sunday) and have {left} left {week}
            . Changed your mind? You can undo it any time.
          </p>
          <div className="stack" style={{ gap: 10, marginTop: 14 }}>
            <button
              className="btn btn-primary btn-block"
              onClick={() => {
                setAsking(false);
                void setFreeDay(key, true);
              }}
            >
              Use a free day
            </button>
            <button className="btn btn-soft btn-block" onClick={() => setAsking(false)}>
              Not now
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
