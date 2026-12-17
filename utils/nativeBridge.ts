import { Capacitor } from '@capacitor/core';

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
    if (isNativeAndroid()) {
      await StatusBar.setBackgroundColor({
        color: theme === 'dark' ? '#0D0D0D' : '#F2F4EF',
      });
    }
  } catch (err) {
    console.warn('[NativeBridge] StatusBar sync skipped:', err);
  }
}

export async function hideNativeSplashScreen(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch (err) {
    console.warn('[NativeBridge] SplashScreen hide skipped:', err);
  }
}

export async function registerAndroidBackButton(
  handleBack: () => boolean
): Promise<() => void> {
  if (!isNativeAndroid()) return () => {};
  try {
    const { App } = await import('@capacitor/app');
    const listener = await App.addListener('backButton', ({ canGoBack }) => {
      const handledByRouter = handleBack();
      if (handledByRouter) return;
      if (canGoBack) {
        window.history.back();
      } else {
        App.exitApp();
      }
    });
    return () => {
      listener.remove().catch(() => {});
    };
  } catch (err) {
    console.warn('[NativeBridge] Back button listener skipped:', err);
    return () => {};
  }
}
