import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  Firestore
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
import { getMessaging, isSupported } from "firebase/messaging";
import firebaseAppletConfig from "../../firebase-applet-config.json";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId,
};

export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

const databaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID || firebaseAppletConfig.databaseId || "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe";

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    databaseId
  );
} catch {
  // Already initialized (e.g., module reload); reuse existing Firestore instance
  dbInstance = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}

export const db = dbInstance;
export const auth = getAuth(app);
export const storage = getStorage(app);

// Non-blocking connection validation once per session
if (typeof window !== "undefined" && !sessionStorage.getItem("fb_conn_checked")) {
  sessionStorage.setItem("fb_conn_checked", "1");
  getDocFromServer(doc(db, "test", "connection")).catch((error) => {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.warn("Firebase offline or unreachable. Serving from local IndexedDB cache.");
    }
  });
}

export const isDevEnvironment = typeof window !== "undefined" && (
  window.location.hostname.includes("ais-dev") ||
  window.location.hostname.includes("localhost") ||
  window.location.hostname.includes("127.0.0.1") ||
  import.meta.env.DEV
);

export function getColName(colName: string): string {
  if (isDevEnvironment && !colName.startsWith("dev_")) {
    return `dev_${colName}`;
  }
  return colName;
}

// Safe messaging initialization (avoiding errors in browser environments without SW/Push)
let messagingInstance: any = null;
if (typeof window !== "undefined") {
  isSupported().then((supported) => {
    if (supported) {
      try {
        messagingInstance = getMessaging(app);
      } catch (e) {
        console.warn("Firebase Messaging not initialized:", e);
      }
    }
  }).catch(() => {});
}
export const messaging = messagingInstance;

export const requestNotificationPermission = async (_userId?: string) => {
  if (typeof window === "undefined" || !("Notification" in window)) return null;
  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      return true;
    }
  } catch (err) {
    console.warn("Notification permission request error:", err);
  }
  return false;
};