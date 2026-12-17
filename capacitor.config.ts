import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'live.pitchly.app',
  appName: 'Pitchly',
  webDir: 'dist',
  backgroundColor: '#0D0D0D',
  server: {
    // Use https scheme on Android so Firebase Auth, Firestore, Geolocation, and Camera APIs work in a secure context
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      '*.firebaseapp.com',
      '*.googleapis.com',
      '*.google.com',
      'accounts.google.com',
      'pitchly.live',
    ],
  },
  android: {
    backgroundColor: '#0D0D0D',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#0D0D0D',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0D0D0D',
      overlaysWebView: false,
    },
  },
};

export default config;
