import { auth } from '../services/firebase';

const PUSH_PAUSED_STORAGE_KEY = 'ec_push_user_blocked';

export interface PushStatusState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  pausedByUser: boolean;
}

export function isPushPausedByUser(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PUSH_PAUSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPushPausedByUser(paused: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (paused) {
      localStorage.setItem(PUSH_PAUSED_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(PUSH_PAUSED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function isIOSBrowserNotInstalled(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
  if (!isIOS) return false;
  const isStandalone =
    (navigator as any).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches;
  return !isStandalone;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    let reg = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!reg) {
      reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    }
    const readyReg = await navigator.serviceWorker.ready;
    return readyReg || reg;
  } catch {
    return null;
  }
}

async function getCurrentIdToken(): Promise<string | null> {
  try {
    return (await auth.currentUser?.getIdToken()) || null;
  } catch {
    return null;
  }
}

async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const resp = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    if (!resp.ok) return null;
    const data = await resp.json();
    return typeof data?.publicKey === 'string' && data.publicKey ? data.publicKey : null;
  } catch {
    return null;
  }
}

export async function getPushSubscriptionState(): Promise<PushStatusState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported', subscribed: false, pausedByUser: false };
  }

  const permission = window.Notification.permission;
  const pausedByUser = isPushPausedByUser();
  const supported = isWebPushSupported();

  if (!supported || permission !== 'granted' || pausedByUser) {
    return { supported, permission, subscribed: false, pausedByUser };
  }

  try {
    const reg = await getPushServiceWorkerRegistration();
    const existing = await reg?.pushManager?.getSubscription();
    return {
      supported,
      permission,
      subscribed: Boolean(existing),
      pausedByUser,
    };
  } catch {
    return { supported, permission, subscribed: false, pausedByUser };
  }
}

export async function subscribeToWebPush(): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  reason?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, permission: 'unsupported', reason: 'Este navegador no soporta notificaciones.' };
  }

  try {
    const permission = await window.Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        ok: false,
        permission,
        reason:
          permission === 'denied'
            ? 'El navegador bloqueó las notificaciones. Puedes habilitarlas desde el candado de la barra de direcciones.'
            : 'No se concedió el permiso de notificaciones.',
      };
    }

    setPushPausedByUser(false);

    if (!isWebPushSupported()) {
      return { ok: true, permission };
    }

    const [reg, vapidPublicKey, idToken] = await Promise.all([
      getPushServiceWorkerRegistration(),
      fetchVapidPublicKey(),
      getCurrentIdToken(),
    ]);

    if (!reg || !vapidPublicKey) {
      return { ok: true, permission, reason: 'Permiso local activo (Service Worker pendiente).' };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    if (idToken && sub) {
      const resp = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (!resp.ok) {
        return { ok: false, permission, reason: 'No se pudo registrar el dispositivo en el servidor.' };
      }
    }

    return { ok: true, permission };
  } catch (err) {
    console.warn('Web Push subscription error:', err);
    return {
      ok: false,
      permission: window.Notification.permission,
      reason: 'No se pudo activar Web Push en este navegador.',
    };
  }
}

export async function syncExistingPushSubscription(): Promise<void> {
  if (!isWebPushSupported()) return;
  if (window.Notification.permission !== 'granted') return;
  if (isPushPausedByUser()) return;

  try {
    const idToken = await getCurrentIdToken();
    if (!idToken) return;

    const reg = await getPushServiceWorkerRegistration();
    if (!reg) return;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const vapidPublicKey = await fetchVapidPublicKey();
      if (!vapidPublicKey) return;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    if (sub) {
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
    }
  } catch {
    // Non-blocking sync
  }
}

export async function unsubscribeFromWebPush(): Promise<boolean> {
  setPushPausedByUser(true);

  if (!isWebPushSupported()) return true;
  try {
    const [reg, idToken] = await Promise.all([
      getPushServiceWorkerRegistration(),
      getCurrentIdToken(),
    ]);
    const sub = await reg?.pushManager?.getSubscription();
    const endpoint = sub?.endpoint || '';

    if (idToken) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }

    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendTestPushNotification(): Promise<{ ok: boolean; sent: number }> {
  try {
    const idToken = await getCurrentIdToken();
    if (!idToken) return { ok: false, sent: 0 };

    const resp = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!resp.ok) return { ok: false, sent: 0 };
    const data = await resp.json();
    return { ok: Boolean(data?.ok), sent: Number(data?.sent || 0) };
  } catch {
    return { ok: false, sent: 0 };
  }
}

export async function broadcastPushNotification(opts: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  roles?: string[];
  clientId?: string;
  includeSelf?: boolean;
  targetUserIds?: string[];
}): Promise<void> {
  try {
    const idToken = await getCurrentIdToken();
    if (!idToken) return;

    await fetch('/api/push/broadcast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(opts),
    });
  } catch {
    // Non-blocking broadcast
  }
}

export async function broadcastPublicLeadPush(opts: {
  leadName: string;
  clientName?: string;
  propertyName?: string;
  clientId?: string;
}): Promise<void> {
  try {
    await fetch('/api/push/lead-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
  } catch {
    // Non-blocking lead push
  }
}

export async function showDeviceNotification(opts: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  onClick?: () => void;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  if (isPushPausedByUser()) return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: opts.tag,
          renotify: true,
          data: { url: opts.url || '/Notificaciones' },
        } as NotificationOptions);
        return;
      }
    }
  } catch {
    // Fallback below on desktop environments where SW showNotification may fail
  }

  try {
    const desktopNotif = new window.Notification(opts.title, {
      body: opts.body,
      tag: opts.tag,
      icon: '/pwa-192x192.png',
    });
    desktopNotif.onclick = () => {
      window.focus();
      opts.onClick?.();
      desktopNotif.close();
    };
  } catch {
    // Android Chrome forbids raw window.Notification constructor; silently ignore
  }
}
