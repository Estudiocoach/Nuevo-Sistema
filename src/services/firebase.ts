import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  memoryLruGarbageCollector,
  doc,
  getDocFromServer,
  Firestore
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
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

const databaseId =
  import.meta.env.VITE_FIREBASE_DATABASE_ID ||
  firebaseAppletConfig.firestoreDatabaseId ||
  firebaseAppletConfig.databaseId ||
  "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe";

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: memoryLocalCache({
        garbageCollector: memoryLruGarbageCollector(),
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
      console.warn("Firebase offline or unreachable. Check your network connection or Firebase configuration.");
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