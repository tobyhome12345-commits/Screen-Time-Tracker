# 🔌 Power Down

Tracks your Android screen time **reliably**, straight from Android's own usage records (the same data Digital Wellbeing uses). Offline, no accounts, nothing leaves your phone.

> Same look as its sibling app **Get Moving**: orange glow, sharp physical cards and big condensed numbers. Follows your phone's light/dark mode.

## 📲 Install on Android

**Forever download link (always the newest version):**

### 👉 https://github.com/tobyhome12345-commits/Screen-Time-Tracker/releases/latest/download/PowerDown.apk

1. Open the link on your phone and let `PowerDown.apk` download.
2. Open the download and tap **Install** (allow installs from this source if Android asks; if Play Protect pops up, tap **More details → Install anyway**).
3. Open **Power Down** and tap **Open Usage access settings**, then switch on **Permit usage access** for Power Down.
   - Greyed out or "Restricted setting"? Open the app's **App info → ⋮ → Allow restricted settings**, then try again.
4. Come back to the app. Your screen time loads straight away (Android already has about a week of history).

To update: open the same link again and tap **Update**. Your saved history stays.

(The app used to be called **Screen Time**. It's the same app underneath, so old installs update normally and the old `ScreenTime.apk` link still works.)

## ✅ What it does

- **Today:** a semi-circle gauge filling up to your daily limit, unlocks, first unlock, apps used, and:
  - **Time sections**: Night, Morning, School, After school, Evening, Bedtime, with the time and apps used in each. The section you're in now is highlighted. Rename them, move their times, add or remove them in Settings.
  - **By hour**: stacked bars showing which apps you used each hour (tap a bar for details).
  - **Where it went**: **bubbles** (one bubble per app, sized by time) or a **donut**.
  - Every app with its time and number of opens.
- **Streaks 🔥:** days in a row under your daily limit. Today counts while you're still under; going over starts a fresh streak tomorrow. A streak card on Today shows the last 7 days; the Streaks tab has your best streak, a month calendar (streak days join into bars), and milestones (3, 7, 14, 30, 60, 100, 365 days). Changing your limit only counts from that day on, so past days are never re-judged.
- **App pages:** tap any app to see that day, its last 7 days, how often you opened it, and give it its own daily limit. App limits show on Today; they don't block apps or affect your streak.
- **Pace:** today's running total against your usual day (last two weeks, free days left out), and roughly where today will end up.
- **Week Wrapped 🎁:** a story about last week, ready every Monday on Today and always on Trends.
- **Free days 🚗:** road trip or big day out? Use up to 2 free days a week (Monday to Sunday) from the Today tab. There's no limit that day and your streak is paused: not broken, not added to. You can add one afterwards or undo it.
- **Trends (7 or 30 days):** daily average and how it compares with the period before, days under your limit, a stacked bar per day with average and limit lines, top apps per day with their change, and average time per section.
- **Settings:** daily limit, time sections, and **Data check** (exactly what was read from Android, plus how to compare with Digital Wellbeing).
- Every day is saved in the app, so history outlasts Android's own ~1 week of detailed records (just open the app at least once a week).
- Each app keeps the same colour on every chart.

## 🧮 How screen time is counted

- One app is "on screen" at a time: the last app Android reported as opened, until it's closed or another app opens.
- Time only counts while the screen is **on and unlocked**: the lock screen never counts.
- The **home screen** (One UI Home) and System UI aren't counted as app time.
- Moving between screens inside one app counts as one open, not several.
- Days are split at midnight and time is recorded per 15 minutes (for time sections), correctly on the days the clocks change.

All of this lives in `src/tracking/engine.ts` (sections in `src/tracking/sections.ts`, streaks in `src/tracking/streaks.ts`) and is covered by unit tests (`npm test`).

## 🛠 How it's built

| | |
|---|---|
| App | React 19 + TypeScript + Vite |
| Android | Capacitor 8 (`com.screentimetracker.app`) + a small native plugin (`UsageStatsPlugin.java`) |
| Storage | Saved days in Android SharedPreferences (`@capacitor/preferences`) |
| CI/CD | `.github/workflows/android.yml`: test → build → sign → GitHub Release on every push |

```bash
npm install
npm run dev     # browser preview with demo data (add ?nopermission to see the setup screen)
npm test        # tracking engine + history tests
npm run build
npx cap sync android
```

## 🔑 Signing key: do not touch

`android/app/release.keystore` + `android/keystore.properties` sign every build with the **same key**, so updates install over the old app and keep your history. They're committed on purpose (zero setup). **Never regenerate or replace the key.**
