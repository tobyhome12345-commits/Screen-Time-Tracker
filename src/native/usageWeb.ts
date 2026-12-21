import { WebPlugin } from '@capacitor/core';
import { EV, addDays, startOfDay } from '../tracking/engine';
import type { AppInfo, RawQuery, UsageStatsPlugin } from './usage';

/* Browser-only demo: invents ~10 days of believable phone use so the app can be previewed.
   Never used on the phone. Add ?nopermission to the URL to see the setup screen. */

const APPS: [string, string][] = [
  ['com.google.android.youtube', 'YouTube'],
  ['com.snapchat.android', 'Snapchat'],
  ['com.zhiliaoapp.musically', 'TikTok'],
  ['com.whatsapp', 'WhatsApp'],
  ['com.instagram.android', 'Instagram'],
  ['com.roblox.client', 'Roblox'],
  ['com.spotify.music', 'Spotify'],
  ['com.android.chrome', 'Chrome'],
  ['com.sec.android.app.camera', 'Camera'],
];
const HOME = 'com.sec.android.app.launcher';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

export class UsageStatsWeb extends WebPlugin implements UsageStatsPlugin {
  private granted = !location.search.includes('nopermission');

  async checkPermission() {
    return { granted: this.granted };
  }
  async openUsageAccessSettings() {
    this.granted = true;
  }
  async openAppInfo() {}

  async queryEvents({ start, end }: { start: number; end: number }): Promise<RawQuery> {
    const r = rng(42);
    const rows: [number, number, string, string][] = [];
    const push = (t: number, e: number, pkg = 'android', cls = '') => t >= start && t <= end && rows.push([t, e, pkg, cls]);
    for (let d = addDays(startOfDay(start), -1); d <= end; d = addDays(d, 1)) {
      const sessions = 9 + Math.floor(r() * 8);
      for (let i = 0; i < sessions; i++) {
        let t = d + (7 + r() * 15.5) * 3600_000;
        push(t, EV.SCREEN_ON);
        push(t, EV.KEYGUARD_HIDDEN);
        const apps = 1 + Math.floor(r() * 3);
        for (let a = 0; a < apps; a++) {
          const [pkg] = APPS[Math.floor(Math.pow(r(), 1.6) * APPS.length)];
          push(t, EV.RESUMED, HOME, 'Launcher');
          t += 4000;
          push(t, EV.PAUSED, HOME, 'Launcher');
          push(t, EV.RESUMED, pkg, 'Main');
          t += (1 + r() * (pkg.includes('youtube') ? 35 : 14)) * 60_000;
          push(t, EV.PAUSED, pkg, 'Main');
        }
        push(t, EV.SCREEN_OFF);
        push(t, EV.KEYGUARD_SHOWN);
      }
    }
    rows.sort((a, b) => a[0] - b[0]);
    const pkgs: string[] = [];
    const classes: string[] = [];
    const idx = (list: string[], v: string) => (list.includes(v) ? list.indexOf(v) : list.push(v) - 1);
    return {
      t: rows.map((x) => x[0]),
      e: rows.map((x) => x[1]),
      p: rows.map((x) => idx(pkgs, x[2])),
      c: rows.map((x) => idx(classes, x[3])),
      pkgs,
      classes,
      count: rows.length,
      firstAny: rows.length ? rows[0][0] : -1,
    };
  }

  async getAppInfo({ packages }: { packages: string[] }) {
    const apps: Record<string, AppInfo> = {};
    for (const p of packages) apps[p] = { label: APPS.find(([id]) => id === p)?.[1] ?? p, installed: true };
    return { apps };
  }

  async getHomePackages() {
    return { packages: [HOME], default: HOME };
  }
}
