import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  memoryLruGarbageCollector,
  doc,
  getDocFromServer,
  enableNetwork,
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

export const firebaseProjectId = firebaseConfig.projectId;
export const firebaseDatabaseId =
  import.meta.env.VITE_FIREBASE_DATABASE_ID ||
  firebaseAppletConfig.firestoreDatabaseId ||
  firebaseAppletConfig.databaseId ||
  "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe";

export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: memoryLocalCache({
        garbageCollector: memoryLruGarbageCollector(),
      }),
      ignoreUndefinedProperties: true,
      // Force long polling in browser environments so reverse proxies / iframe streams
      // do not buffer WebChannel connections and trigger 10s offline timeouts.
      ...(typeof window !== "undefined" ? { experimentalForceLongPolling: true } : {}),
    },
    firebaseDatabaseId
  );
} catch {
  // Already initialized (e.g., module reload); reuse existing Firestore instance
  dbInstance = firebaseDatabaseId ? getFirestore(app, firebaseDatabaseId) : getFirestore(app);
}

export const db = dbInstance;
export const auth = getAuth(app);
export const storage = getStorage(app);

export async function ensureFirestoreOnline(): Promise<void> {
  try {
    await enableNetwork(db);
  } catch {
    // Ignore transient network errors
  }
}

// Re-enable Firestore network automatically when browser connectivity returns
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    void ensureFirestoreOnline();
  });

  // Non-blocking connection validation once per session, deferred past initial shell load
  if (!sessionStorage.getItem("fb_conn_checked")) {
    sessionStorage.setItem("fb_conn_checked", "1");
    window.setTimeout(() => {
      getDocFromServer(doc(db, "test", "connection")).catch((error) => {
        if (error instanceof Error && error.message.includes("the client is offline")) {
          void ensureFirestoreOnline();
          console.warn("Firebase offline or unreachable. Retrying connection.");
        }
      });
    }, 5000);
  }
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