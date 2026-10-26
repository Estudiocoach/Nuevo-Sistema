import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, addDoc, collection } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import { getMessaging, getToken } from 'firebase/messaging';

const firebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "gen-lang-client-0987250248",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:379061955055:web:fb18d4d9a3b86c9f2b6e1a",
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyD-u705CCRJfqOIZcS-CVF0d-BlOUSDu6c",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "gen-lang-client-0987250248.firebaseapp.com",
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "gen-lang-client-0987250248.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "379061955055",
  measurementId: ""
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

let messagingInstance;
try {
  messagingInstance = getMessaging(app);
} catch (error) {
  console.warn("Firebase Messaging no está soportado en este entorno");
}

export const messaging = messagingInstance;

export const requestNotificationPermission = async (userId: string) => {
  if (!messaging) {
    console.warn('Messaging is not supported.');
    return;
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      const currentToken = await getToken(messaging, { vapidKey: 'BMOS-BISr0hYYawAd0mg7x_-QI41k7oDhFp66tFFUDs6qaPX8Z_v7s6Ko6Q6DCR8A3F2y9IsWIVmSll-6nAK3xQ' });
      if (currentToken) {
        const userRef = doc(db, 'users', userId);
        await setDoc(userRef, { fcmToken: currentToken }, { merge: true });
        console.log('FCM Token guardado en users');
      } else {
        console.log('No object from getToken.');
      }
    } else {
      console.log('Unable to get permission to notify.');
    }
  } catch (error) {
    console.error('Error attempting to get FCM token:', error);
  }
};

export const createNotification = async (userId: string, title: string, body: string, type: 'tarea' | 'comentario' | 'sistema' | 'otro', link?: string) => {
  try {
    const notifsRef = collection(db, 'notifications');
    await addDoc(notifsRef, {
      userId,
      title,
      body,
      type,
      read: false,
      link: link || null,
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error creando notificación:', error);
  }
};