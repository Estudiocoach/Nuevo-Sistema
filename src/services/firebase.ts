import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
import { getMessaging, isSupported } from "firebase/messaging";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyD-u705CCRJfqOIZcS-CVF0d-BlOUSDu6c",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "gen-lang-client-0987250248.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "gen-lang-client-0987250248",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "gen-lang-client-0987250248.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "379061955055",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:379061955055:web:fb18d4d9a3b86c9f2b6e1a",
};

export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

const databaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID || "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe";
export const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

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

export const requestNotificationPermission = async () => {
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