import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { BarChart3, Flame, Settings as SettingsIcon, Smartphone, TriangleAlert } from 'lucide-react';
import { UsageStats } from './native/usage';
import { getData, load, refresh } from './data/store';
import { startOfDay } from './tracking/engine';
import { HealthSheet } from './screens/HealthSheet';
import { Setup } from './screens/Setup';
import { Today } from './screens/Today';
import { Trends } from './screens/Trends';
import { Settings } from './screens/Settings';
import { Streaks } from './screens/Streaks';
import { AppSheet } from './ui/AppSheet';
import { OpenApp } from './ui/openApp';
import { closeTopSheet } from './ui/Sheet';
import { MilestoneWatch } from './ui/MilestoneWatch';
import { useDirection, useLeaving, vars } from './ui/motion';

type Status = 'loading' | 'setup' | 'ready';
type Tab = 'today' | 'streaks' | 'trends' | 'settings';

const TABS: { id: Tab; label: string; icon: typeof Smartphone }[] = [
  { id: 'today', label: 'Today', icon: Smartphone },
  { id: 'streaks', label: 'Streaks', icon: Flame },
  { id: 'trends', label: 'Trends', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export function App() {
  const [status, setStatus] = useState<Status>('loading');
  const [granted, setGranted] = useState(true);
  const [tab, setTab] = useState<Tab>('today');
  const [dayTs, setDayTs] = useState(() => startOfDay(Date.now()));
  const [health, setHealth] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  const at = TABS.findIndex((t) => t.id === tab);
  const dir = useDirection(at);
  const sheet = useLeaving(health);
  const [app, setApp] = useState<{ pkg: string; ts: number } | null>(null);
  const appSheet = useLeaving(!!app);
  const lastApp = useRef(app);
  if (app) lastApp.current = app;
  const openApp = useCallback((pkg: string) => setApp({ pkg, ts: tab === 'today' ? dayTs : startOfDay(Date.now()) }), [tab, dayTs]);

  const check = useCallback(async () => {
    await load();
    const { granted } = await UsageStats.checkPermission();
    setGranted(granted);
    const hasHistory = Object.keys(getData().days).length > 0;
    // Without access there's nothing new to read, but saved history can still be shown.
    setStatus(granted || hasHistory ? 'ready' : 'setup');
    if (granted) await refresh();
  }, []);

  useEffect(() => {
    void check();
    // Re-check whenever the app comes back to the front (e.g. back from Settings).
    const sub = CapApp.addListener('resume', () => void check());
    // Keep "today" live while the app is open.
    const id = setInterval(() => document.visibilityState === 'visible' && void refresh(), 60_000);
    return () => {
      void sub.then((s) => s.remove());
      clearInterval(id);
    };
  }, [check]);

  // Android back: close the sheet, then go back to Today, then leave the app.
  const back = useRef(() => {});
  back.current = () => {
    if (closeTopSheet()) return;
    if (tab !== 'today') setTab('today');
    else void CapApp.exitApp();
  };
  useEffect(() => {
    const sub = CapApp.addListener('backButton', () => back.current());
    return () => void sub.then((s) => s.remove());
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [tab]);

  // The glow drifts a little with each tab.
  const glow = <div className="bg-glow" style={vars({ '--at': at })} aria-hidden />;
  if (status !== 'ready')
    return (
      <>
        {glow}
        {status === 'setup' && <Setup onCheck={check} />}
      </>
    );

  return (
    <OpenApp.Provider value={openApp}>
      {glow}
      <main className="screen" ref={scroller}>
        {!granted && (
          <button className="banner" onClick={() => void UsageStats.openUsageAccessSettings()}>
            <TriangleAlert size={18} />
            <span>
              <b>Usage access is off</b>, so new screen time isn’t being read. Tap to switch it back on.
            </span>
          </button>
        )}
        {/* Each tab's cards slide in from the side its button is on. */}
        <div className="tab" style={vars({ '--dx': `${dir * 44}px` })}>
          {tab === 'today' && <Today dayTs={dayTs} setDayTs={setDayTs} openStreaks={() => setTab('streaks')} />}
          {tab === 'streaks' && <Streaks />}
          {tab === 'trends' && (
            <Trends
              openDay={(ts) => {
                setDayTs(ts);
                setTab('today');
              }}
            />
          )}
          {tab === 'settings' && <Settings openHealth={() => setHealth(true)} />}
        </div>
      </main>
      <nav className="dock" aria-label="Sections" style={vars({ '--at': at })}>
        <span className="dock-key" aria-hidden>
          <i key={at} />
        </span>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`dock-btn dock-${id}`} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            <span className="dock-icon">
              <Icon size={21} strokeWidth={tab === id ? 2.4 : 2} />
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {sheet.mounted && <HealthSheet leaving={sheet.leaving} onClose={() => setHealth(false)} />}
      <MilestoneWatch />
      {appSheet.mounted && lastApp.current && <AppSheet {...lastApp.current} leaving={appSheet.leaving} onClose={() => setApp(null)} />}
    </OpenApp.Provider>
  );
}
