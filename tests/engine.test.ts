import { describe, expect, it } from 'vitest';
import { EV, fmtDur, summarize, topApps, type RawEvent } from '../src/tracking/engine';

// Tests run with TZ=Europe/London (see package.json).
const at = (time: string, date = '2026-12-20') => new Date(`${date}T${time}:00`).getTime();
const MIN = 60_000;
const ev = (time: string, type: number, pkg = '', cls = 'Main', date?: string): RawEvent => ({ t: at(time, date), type, pkg, cls });
const HOME = 'com.sec.android.app.launcher';
const YT = 'com.google.android.youtube';
const SNAP = 'com.snapchat.android';

const unlock = (time: string, date?: string) => [ev(time, EV.SCREEN_ON, 'android', '', date), ev(time, EV.KEYGUARD_HIDDEN, 'android', '', date)];
const lock = (time: string, date?: string) => [ev(time, EV.SCREEN_OFF, 'android', '', date), ev(time, EV.KEYGUARD_SHOWN, 'android', '', date)];

function day(events: RawEvent[], opts: { from?: number; now?: number; firstAny?: number } = {}) {
  const from = opts.from ?? at('00:00');
  const now = opts.now ?? at('23:59', '2026-12-21');
  const days = summarize(events, { from, now, exclude: [HOME], firstAny: opts.firstAny ?? from - 12 * 60 * MIN });
  return days;
}

describe('summarize', () => {
  it('counts each app while it is on screen, but not the home screen', () => {
    const d = day([
      ...lock('07:00'),
      ...unlock('09:00'),
      ev('09:00', EV.RESUMED, YT),
      ev('09:30', EV.PAUSED, YT),
      ev('09:30', EV.RESUMED, HOME),
      ev('09:31', EV.PAUSED, HOME),
      ev('09:31', EV.RESUMED, SNAP),
      ev('10:00', EV.PAUSED, SNAP),
      ...lock('10:00'),
    ]).get('2026-12-20')!;
    expect(d.apps[YT]).toMatchObject({ ms: 30 * MIN, opens: 1 });
    // 09:00–09:30 = quarter slots 36 and 37, 15 minutes each
    expect(d.apps[YT].q).toEqual({ 36: 15 * MIN, 37: 15 * MIN });
    expect(d.apps[SNAP]).toMatchObject({ ms: 29 * MIN, opens: 1 });
    expect(d.apps[HOME]).toBeUndefined();
    expect(d.total).toBe(59 * MIN);
    expect(d.hourly[9]).toBe(59 * MIN);
    expect(d.unlocks).toBe(1);
    expect(d.firstUnlock).toBe(at('09:00'));
    expect(d.complete).toBe(true);
    expect(d.covered).toBe(true);
    expect(topApps(d).map(([p]) => p)).toEqual([YT, SNAP]);
  });

  it('never counts time with the screen off, even if the app forgot to report a pause', () => {
    const d = day([...lock('06:00'), ...unlock('10:00'), ev('10:00', EV.RESUMED, YT), ...lock('10:20'), ...unlock('11:00'), ev('11:10', EV.PAUSED, YT), ...lock('11:10')]).get(
      '2026-12-20',
    )!;
    expect(d.apps[YT].ms).toBe(30 * MIN); // 10:00–10:20 + 11:00–11:10
    expect(d.unlocks).toBe(2);
  });

  it('does not count time sitting on the lock screen', () => {
    const d = day([
      ...lock('06:00'),
      ...unlock('08:00'),
      ev('08:00', EV.RESUMED, YT),
      ev('08:10', EV.SCREEN_OFF, 'android', ''),
      ev('08:10', EV.KEYGUARD_SHOWN, 'android', ''),
      ev('08:30', EV.SCREEN_ON, 'android', ''), // screen woke up (notification) but still locked
      ev('08:35', EV.KEYGUARD_HIDDEN, 'android', ''), // unlocked 5 min later
      ev('08:40', EV.PAUSED, YT),
      ...lock('08:40'),
    ]).get('2026-12-20')!;
    expect(d.apps[YT].ms).toBe(15 * MIN);
  });

  it('switching screens inside one app is one open, not two', () => {
    const d = day([
      ...lock('06:00'),
      ...unlock('12:00'),
      ev('12:00', EV.RESUMED, SNAP, 'Camera'),
      ev('12:05', EV.PAUSED, SNAP, 'Camera'),
      ev('12:05', EV.RESUMED, SNAP, 'Chat'),
      ev('12:05', EV.STOPPED, SNAP, 'Camera'),
      ev('12:20', EV.PAUSED, SNAP, 'Chat'),
      ...lock('12:20'),
    ]).get('2026-12-20')!;
    expect(d.apps[SNAP]).toMatchObject({ ms: 20 * MIN, opens: 1 });
  });

  it('a missing pause ends when another app takes over (no double counting)', () => {
    const d = day([...lock('06:00'), ...unlock('09:00'), ev('09:00', EV.RESUMED, YT), ev('09:10', EV.RESUMED, SNAP), ev('09:40', EV.PAUSED, SNAP), ...lock('09:40')]).get(
      '2026-12-20',
    )!;
    expect(d.apps[YT].ms).toBe(10 * MIN);
    expect(d.apps[SNAP].ms).toBe(30 * MIN);
    expect(d.total).toBe(40 * MIN);
  });

  it('splits a late-night session at midnight', () => {
    const days = day(
      [...lock('06:00'), ...unlock('23:30'), ev('23:30', EV.RESUMED, YT), ev('00:30', EV.PAUSED, YT, 'Main', '2026-12-21'), ...lock('00:30', '2026-12-21')],
      { now: at('12:00', '2026-12-21') },
    );
    const a = days.get('2026-12-20')!;
    const b = days.get('2026-12-21')!;
    expect(a.apps[YT].ms).toBe(30 * MIN);
    expect(a.hourly[23]).toBe(30 * MIN);
    expect(b.apps[YT]).toMatchObject({ ms: 30 * MIN, opens: 0 });
    expect(b.hourly[0]).toBe(30 * MIN);
    expect(a.apps[YT].q).toEqual({ 94: 15 * MIN, 95: 15 * MIN });
    expect(b.apps[YT].q).toEqual({ 0: 15 * MIN, 1: 15 * MIN });
    expect(b.complete).toBe(false);
  });

  it('handles the clocks going forward (23-hour day)', () => {
    // 29 Mar 2026: UK clocks jump from 01:00 to 02:00. 00:30 → 02:30 on the clock is only 1 real hour.
    const date = '2026-03-29';
    const days = summarize(
      [...lock('20:00', '2026-03-28'), ...unlock('00:30', date), ev('00:30', EV.RESUMED, YT, 'Main', date), ev('02:30', EV.PAUSED, YT, 'Main', date), ...lock('02:30', date)],
      { from: at('00:00', date), now: at('12:00', '2026-03-30'), exclude: [HOME] },
    );
    const d = days.get(date)!;
    expect(d.total).toBe(60 * MIN);
    expect(d.hourly[0]).toBe(30 * MIN);
    expect(d.hourly[2]).toBe(30 * MIN);
    expect(d.hourly[1]).toBe(0);
  });

  it('counts today only up to now', () => {
    const d = day([...lock('06:00'), ...unlock('15:00'), ev('15:00', EV.RESUMED, YT)], { now: at('15:45') }).get('2026-12-20')!;
    expect(d.apps[YT].ms).toBe(45 * MIN);
    expect(d.complete).toBe(false);
  });

  it('flags a day whose start is older than Android’s records', () => {
    const d = day([...unlock('09:00'), ev('09:00', EV.RESUMED, YT), ev('09:30', EV.PAUSED, YT), ...lock('09:30')], { firstAny: at('09:00') }).get('2026-12-20')!;
    expect(d.covered).toBe(false);
    expect(d.apps[YT].ms).toBe(30 * MIN);
  });

  it('works out the starting state from the first events (phone was already unlocked and in use)', () => {
    // Records start mid-use: no unlock seen yet; the first screen event is "off".
    const d = day([ev('08:00', EV.RESUMED, YT), ev('08:20', EV.PAUSED, YT), ...lock('08:20')]).get('2026-12-20')!;
    expect(d.apps[YT].ms).toBe(20 * MIN);
  });

  it('a restart clears whatever was on screen', () => {
    const d = day([
      ...lock('06:00'),
      ...unlock('10:00'),
      ev('10:00', EV.RESUMED, YT),
      ev('10:15', EV.SHUTDOWN, 'android', ''),
      ev('10:17', EV.STARTUP, 'android', ''),
      ev('10:18', EV.KEYGUARD_HIDDEN, 'android', ''),
      ev('10:30', EV.SCREEN_OFF, 'android', ''),
    ]).get('2026-12-20')!;
    expect(d.apps[YT].ms).toBe(15 * MIN);
    expect(d.total).toBe(15 * MIN);
  });

  it('formats durations', () => {
    expect(fmtDur(0)).toBe('0m');
    expect(fmtDur(20_000)).toBe('<1m');
    expect(fmtDur(45 * MIN)).toBe('45m');
    expect(fmtDur(60 * MIN)).toBe('1h');
    expect(fmtDur(192 * MIN)).toBe('3h 12m');
  });
});
