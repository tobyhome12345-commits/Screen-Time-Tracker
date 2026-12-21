# 📱 Screen Time Tracker

Tracks your Android screen time **reliably**, straight from Android's own usage records (the same data Digital Wellbeing uses). Offline, no accounts, nothing leaves your phone.

> This is the **start** of the app: the focus right now is getting the tracking accurate. Streaks and the full theme come next.

## 📲 Install on Android

**Forever download link (always the newest version):**

### 👉 https://github.com/tobyhome12345-commits/Screen-Time-Tracker/releases/latest/download/ScreenTime.apk

1. Open the link on your phone and let `ScreenTime.apk` download.
2. Open the download and tap **Install** (allow installs from this source if Android asks; if Play Protect pops up, tap **More details → Install anyway**).
3. Open **Screen Time** and tap **Open Usage access settings**, then switch on **Permit usage access** for Screen Time.
   - Greyed out or "Restricted setting"? Open the app's **App info → ⋮ → Allow restricted settings**, then try again.
4. Come back to the app. Your screen time loads straight away (Android already has about a week of history).

To update: open the same link again and tap **Update**. Your saved history stays.

## ✅ What it does right now

- **Today:** total screen time, unlocks, first unlock, apps used, time per hour, and every app with its time and number of opens.
- **History:** step back day by day, plus a last-7-days chart. Every day is saved in the app, so history outlasts Android's own ~1 week of detailed records (just open the app at least once a week).
- **Data check:** shows exactly what was read (how far back Android's records go, how many records, when it last updated), plus how to compare with Digital Wellbeing.

## 🧮 How screen time is counted

- One app is "on screen" at a time: the last app Android reported as opened, until it's closed or another app opens.
- Time only counts while the screen is **on and unlocked**: the lock screen never counts.
- The **home screen** (One UI Home) and System UI aren't counted as app time.
- Moving between screens inside one app counts as one open, not several.
- Days are split at midnight, and hours are worked out correctly on the days the clocks change.

All of this lives in `src/tracking/engine.ts` and is covered by unit tests (`npm test`).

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
