import { addDoc, collection, deleteDoc, doc, setDoc } from "firebase/firestore";
import { auth, db } from "../services/firebase";
import { User } from "../types";

export interface PushDispatchPayload {
  title: string;
  body: string;
  clientId?: string;
  roles?: string[];
  targetUserIds?: string[];
  targetContentId?: string;
  notificationId?: string;
  type?: string;
  url?: string;
  tag?: string;
  includeSelf?: boolean;
  isTest?: boolean;
}

export interface CreateAndNotifyInput {
  title: string;
  body: string;
  type?: string;
  roles?: string[];
  clientId?: string;
  target?: string;
  propertyId?: string;
  isProperty?: boolean;
  isStatistic?: boolean;
  isContent?: boolean;
  quarter?: string;
  userId?: string;
  authorId?: string;
  includeSelf?: boolean;
  targetUserIds?: string[];
}

const DEVICE_ID_KEY = "ec_push_device_id";
const MUTED_KEY_PREFIX = "ec_push_muted_";
const PUSH_SW_PATH = "/sw-push.js";

let cachedPublicKey: string | null = null;
let pushBackendUnavailable = false;
let swCleanupDone = false;

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext !== false &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function isIOSDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as any).standalone === true
  );
}

export function getNotificationPermissionSafe(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export function isDevicePushMuted(userId: string): boolean {
  if (!userId || typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(`${MUTED_KEY_PREFIX}${userId}`) === "1";
  } catch {
    return false;
  }
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,48}$/.test(existing)) {
      return existing;
    }
    const randomPart = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem(DEVICE_ID_KEY, randomPart);
    return randomPart;
  } catch {
    return Math.random().toString(36).slice(2, 12);
  }
}

export function getDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Dispositivo";
  const ua = navigator.userAgent || "";
  const standaloneSuffix = isStandalonePWA() ? " (App Instalada)" : " (Navegador)";

  let osLabel = "PC";
  if (/iphone/i.test(ua)) osLabel = "iPhone";
  else if (/ipad/i.test(ua)) osLabel = "iPad";
  else if (/android/i.test(ua)) osLabel = "Android";
  else if (/mac os/i.test(ua)) osLabel = "Mac";
  else if (/windows/i.test(ua)) osLabel = "Windows";
  else if (/linux/i.test(ua)) osLabel = "Linux";

  let browserLabel = "";
  if (/edg/i.test(ua)) browserLabel = "Edge";
  else if (/chrome|crios/i.test(ua)) browserLabel = "Chrome";
  else if (/firefox|fxios/i.test(ua)) browserLabel = "Firefox";
  else if (/safari/i.test(ua)) browserLabel = "Safari";

  return `${osLabel}${browserLabel ? ` • ${browserLabel}` : ""}${standaloneSuffix}`;
}

export function getPlatformKind(): string {
  if (typeof navigator === "undefined") return "web";
  const ua = navigator.userAgent || "";
  if (/iphone|ipad|ipod/i.test(ua)) return isStandalonePWA() ? "ios-pwa" : "ios-web";
  if (/android/i.test(ua)) return isStandalonePWA() ? "android-pwa" : "android-web";
  return isStandalonePWA() ? "desktop-pwa" : "desktop-web";
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000
): Promise<{ ok: boolean; status: number; data: any }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller?.signal,
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return { ok: false, status: res.status, data: null };
    }
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Unregisters legacy Workbox /sw.js or /firebase-messaging-sw.js registrations
 * so custom domains never get stuck serving stale precached HTML/JS bundles.
 */
export async function cleanupLegacyServiceWorkers(): Promise<void> {
  if (swCleanupDone) return;
  swCleanupDone = true;
  if (typeof window === "undefined") return;

  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          const scriptUrl =
            reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || "";
          if (
            scriptUrl.endsWith("/sw.js") ||
            scriptUrl.endsWith("/firebase-messaging-sw.js")
          ) {
            try {
              await reg.unregister();
            } catch {}
          }
        })
      );
    }

    if ("caches" in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(
        cacheKeys
          .filter((key) => key.startsWith("workbox-") || key.includes("precache"))
          .map((key) => caches.delete(key).catch(() => false))
      );
    }
  } catch {}
}

export async function fetchVapidPublicKey(forceRetry = false): Promise<string | null> {
  if (cachedPublicKey) return cachedPublicKey;
  if (pushBackendUnavailable && !forceRetry) return null;

  const result = await fetchJsonWithTimeout("/api/push/config", { cache: "no-store" });
  if (!result.ok || !result.data || result.data.configured === false || !result.data.publicKey) {
    if (result.status === 0 || result.status === 404 || result.data === null || result.data?.configured === false) {
      pushBackendUnavailable = true;
    }
    return null;
  }

  pushBackendUnavailable = false;
  cachedPublicKey = String(result.data.publicKey);
  return cachedPublicKey;
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  await cleanupLegacyServiceWorkers();

  try {
    const reg = await navigator.serviceWorker.register(PUSH_SW_PATH, {
      scope: "/",
      updateViaCache: "none",
    });
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    try {
      const existing = await navigator.serviceWorker.getRegistration("/");
      if (existing?.active?.scriptURL?.endsWith(PUSH_SW_PATH)) {
        return existing;
      }
    } catch {}
  }

  return null;
}

export function buildPushSubscriptionDocId(userId: string): string {
  const safeUid = userId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "user";
  const deviceId = getOrCreateDeviceId().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  return `${safeUid}_${deviceId}`;
}

async function savePushSubscriptionToBackend(
  user: User,
  subscription: PushSubscription
): Promise<boolean> {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const authKey = json.keys?.auth;
  if (!json.endpoint || !p256dh || !authKey) {
    throw new Error("La suscripción del navegador no incluye claves válidas.");
  }

  const subId = buildPushSubscriptionDocId(user.id);
  const nowIso = new Date().toISOString();
  const payload = {
    id: subId,
    userId: user.id,
    userRole: String(user.role || "client"),
    assignedClientIds: Array.isArray(user.assignedClientIds)
      ? user.assignedClientIds.slice(0, 200)
      : [],
    endpoint: json.endpoint,
    keys: {
      p256dh,
      auth: authKey,
    },
    deviceLabel: getDeviceLabel(),
    platform: getPlatformKind(),
    enabled: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  let serverOk = false;
  try {
    const fbUser = auth.currentUser;
    if (fbUser) {
      const idToken = await fbUser.getIdToken();
      const resp = await fetchJsonWithTimeout("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      serverOk = Boolean(resp.ok && resp.data?.ok);
    }
  } catch {}

  let firestoreOk = false;
  try {
    await setDoc(doc(db, "push_subscriptions", subId), payload, { merge: false });
    firestoreOk = true;
  } catch (err) {
    if (!serverOk) throw err;
  }

  return serverOk || firestoreOk;
}

async function obtainPushSubscriptionWithKey(
  reg: ServiceWorkerRegistration,
  publicKey: string
): Promise<PushSubscription> {
  const applicationServerKey = urlBase64ToUint8Array(publicKey);
  const existing = await reg.pushManager.getSubscription();

  if (existing) {
    try {
      const existingKeyBuffer = existing.options?.applicationServerKey;
      if (existingKeyBuffer) {
        const existingBytes = new Uint8Array(existingKeyBuffer);
        const matches =
          existingBytes.length === applicationServerKey.length &&
          existingBytes.every((b, idx) => b === applicationServerKey[idx]);
        if (matches) {
          return existing;
        }
      }
      await existing.unsubscribe();
    } catch {
      try {
        await existing.unsubscribe();
      } catch {}
    }
  }

  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey as BufferSource,
  });
}

export async function subscribeDeviceToPush(user: User): Promise<{
  ok: boolean;
  reason?: "unsupported" | "ios_install_required" | "denied" | "dismissed" | "error";
  error?: string;
}> {
  if (!user?.id) return { ok: false, reason: "error", error: "Usuario no autenticado." };

  if (isIOSDevice() && !isStandalonePWA()) {
    return { ok: false, reason: "ios_install_required" };
  }

  if (!isPushSupported()) {
    return { ok: false, reason: "unsupported" };
  }

  try {
    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }

    if (permission === "denied") {
      return { ok: false, reason: "denied" };
    }
    if (permission !== "granted") {
      return { ok: false, reason: "dismissed" };
    }

    try {
      localStorage.removeItem(`${MUTED_KEY_PREFIX}${user.id}`);
    } catch {}

    const publicKey = await fetchVapidPublicKey(true);
    if (!publicKey) {
      return {
        ok: false,
        reason: "error",
        error: "El servidor push no está disponible en este hosting en este momento.",
      };
    }

    const reg = await registerPushServiceWorker();
    if (!reg || !reg.pushManager) {
      return {
        ok: false,
        reason: "error",
        error: "No se pudo registrar el servicio de notificaciones en segundo plano.",
      };
    }

    const subscription = await obtainPushSubscriptionWithKey(reg, publicKey);
    await savePushSubscriptionToBackend(user, subscription);
    return { ok: true };
  } catch (err: any) {
    console.warn("Error subscribing device to Web Push:", err);
    return {
      ok: false,
      reason: "error",
      error: err?.message || "No se pudieron activar las notificaciones push.",
    };
  }
}

export async function syncPushSubscriptionIfGranted(user: User): Promise<boolean> {
  if (!user?.id || !isPushSupported()) return false;
  if (Notification.permission !== "granted") return false;
  if (isDevicePushMuted(user.id)) return false;

  try {
    const publicKey = await fetchVapidPublicKey();
    if (!publicKey) return false;

    const reg = await registerPushServiceWorker();
    if (!reg || !reg.pushManager) return false;

    const subscription = await obtainPushSubscriptionWithKey(reg, publicKey);
    await savePushSubscriptionToBackend(user, subscription);
    return true;
  } catch (err) {
    console.warn("Silent push sync skipped:", err);
    return false;
  }
}

export async function isCurrentDevicePushSubscribed(userId?: string): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") return false;
  if (userId && isDevicePushMuted(userId)) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg?.pushManager) return false;
    const sub = await reg.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
}

export async function unsubscribeDeviceFromPush(userId: string): Promise<void> {
  if (userId) {
    try {
      localStorage.setItem(`${MUTED_KEY_PREFIX}${userId}`, "1");
    } catch {}
  }

  let endpoint = "";
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        endpoint = sub.endpoint || "";
        await sub.unsubscribe();
      }
    }
  } catch {}

  if (userId) {
    const subId = buildPushSubscriptionDocId(userId);
    try {
      const fbUser = auth.currentUser;
      if (fbUser && !pushBackendUnavailable) {
        const idToken = await fbUser.getIdToken();
        await fetchJsonWithTimeout("/api/push/unsubscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ id: subId, endpoint }),
        });
      }
    } catch {}
    try {
      await deleteDoc(doc(db, "push_subscriptions", subId));
    } catch {}
  }
}

export async function dispatchPushNotification(payload: PushDispatchPayload): Promise<{
  ok: boolean;
  sent?: number;
}> {
  if (pushBackendUnavailable) return { ok: false };
  try {
    const fbUser = auth.currentUser;
    if (!fbUser) return { ok: false };
    const idToken = await fbUser.getIdToken();
    const res = await fetchJsonWithTimeout("/api/push/dispatch", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.data) {
      if (res.status === 404 || res.data === null || res.data?.configured === false) {
        pushBackendUnavailable = true;
      }
      return { ok: false };
    }
    return { ok: Boolean(res.data?.ok), sent: Number(res.data?.sent || 0) };
  } catch (err) {
    console.warn("Push dispatch skipped:", err);
    return { ok: false };
  }
}

export async function createAndNotify(input: CreateAndNotifyInput): Promise<string | null> {
  const nowIso = new Date().toISOString();
  const payloadDoc: Record<string, any> = {
    title: input.title,
    body: input.body,
    type: input.type || "sistema",
    read: false,
    createdAt: nowIso,
  };

  if (input.roles && input.roles.length > 0) payloadDoc.roles = input.roles;
  if (input.clientId) payloadDoc.clientId = input.clientId;
  if (input.target) payloadDoc.target = input.target;
  if (input.propertyId) payloadDoc.propertyId = input.propertyId;
  if (input.isProperty !== undefined) payloadDoc.isProperty = input.isProperty;
  if (input.isStatistic !== undefined) payloadDoc.isStatistic = input.isStatistic;
  if (input.isContent !== undefined) payloadDoc.isContent = input.isContent;
  if (input.quarter) payloadDoc.quarter = input.quarter;
  if (input.userId) payloadDoc.userId = input.userId;
  if (input.authorId) payloadDoc.authorId = input.authorId;

  let docId: string | null = null;
  try {
    const docRef = await addDoc(collection(db, "notifications"), payloadDoc);
    docId = docRef.id;
  } catch (err) {
    console.warn("Could not save notification doc:", err);
  }

  void dispatchPushNotification({
    title: input.title,
    body: input.body,
    clientId: input.clientId,
    roles: input.roles,
    targetUserIds: input.targetUserIds,
    targetContentId: input.target,
    notificationId: docId || undefined,
    type: input.type || "sistema",
    tag: docId ? `ec-notif-${docId}` : undefined,
    includeSelf: input.includeSelf,
  });

  return docId;
}

export async function showLocalSystemNotification(params: {
  title: string;
  body: string;
  tag?: string;
  targetContentId?: string;
  clientId?: string;
  notificationId?: string;
}): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    const reg = await navigator.serviceWorker?.getRegistration("/");
    if (reg?.showNotification && reg.active?.scriptURL?.endsWith(PUSH_SW_PATH)) {
      await reg.showNotification(params.title, {
        body: params.body,
        icon: "/pwa-192x192.png",
        badge: "/favicon.png",
        tag: params.tag,
        data: {
          targetContentId: params.targetContentId || "",
          clientId: params.clientId || "",
          notificationId: params.notificationId || "",
          url: "/?openNotif=1",
        },
      });
      return;
    }
  } catch {}

  try {
    new Notification(params.title, {
      body: params.body,
      icon: "/pwa-192x192.png",
      tag: params.tag,
    });
  } catch {}
}
