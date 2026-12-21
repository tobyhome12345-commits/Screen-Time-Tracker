import { registerPlugin } from '@capacitor/core';
import type { RawEvent } from '../tracking/engine';

export interface RawQuery {
  t: number[];
  e: number[];
  p: number[];
  c: number[];
  pkgs: string[];
  classes: string[];
  count: number;
  /** Timestamp of the very first record Android returned (any type), or -1 */
  firstAny: number;
}

export interface AppInfo {
  label: string;
  icon?: string;
  system?: boolean;
  installed: boolean;
}

export interface UsageStatsPlugin {
  checkPermission(): Promise<{ granted: boolean }>;
  openUsageAccessSettings(): Promise<void>;
  openAppInfo(): Promise<void>;
  queryEvents(opts: { start: number; end: number }): Promise<RawQuery>;
  getAppInfo(opts: { packages: string[]; iconSize?: number }): Promise<{ apps: Record<string, AppInfo> }>;
  getHomePackages(): Promise<{ packages: string[]; default: string }>;
}

/** Native on Android; a demo implementation in the browser (for development and screenshots). */
export const UsageStats = registerPlugin<UsageStatsPlugin>('UsageStats', {
  web: () => import('./usageWeb').then((m) => new m.UsageStatsWeb()),
});

export function decode(r: RawQuery): RawEvent[] {
  const out: RawEvent[] = new Array(r.t.length);
  for (let i = 0; i < r.t.length; i++) out[i] = { t: r.t[i], type: r.e[i], pkg: r.pkgs[r.p[i]] ?? '', cls: r.classes[r.c[i]] ?? '' };
  return out;
}
