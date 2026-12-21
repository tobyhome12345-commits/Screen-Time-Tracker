import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Never change appId: Android treats a different ID as a different app.
  appId: 'com.screentimetracker.app',
  appName: 'Screen Time',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
    SplashScreen: {
      launchShowDuration: 500,
      launchAutoHide: true,
      backgroundColor: '#FFD54A',
      showSpinner: false,
    },
  },
};

export default config;
