export const alertDispatchService = {
  /**
   * Displays a native OS notification through the active Service Worker when available,
   * falling back to the standard browser Notification API.
   */
  async showLocalPushNotification(payload: {
    title: string;
    body: string;
    url?: string;
    tag?: string;
  }): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }

    let permission = Notification.permission;
    if (permission === 'default') {
      try {
        permission = await Notification.requestPermission();
      } catch {
        return false;
      }
    }
    if (permission !== 'granted') {
      return false;
    }

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(payload.title, {
            body: payload.body,
            icon: '/icon-192.png',
            badge: '/favicon-32x32.png',
            tag: payload.tag || 'pitchly-alert',
            data: { url: payload.url || '/#/bookings' },
          });
          return true;
        }
      }
    } catch {
      // Fall through to window.Notification
    }

    try {
      new Notification(payload.title, {
        body: payload.body,
        icon: '/icon-192.png',
        tag: payload.tag || 'pitchly-alert',
      });
      return true;
    } catch {
      return false;
    }
  },
};
