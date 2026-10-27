import * as realtimeDb from './realtimeDb';

// Firestore Shim
export const db = {};
export const collection = (db: any, name: string) => ({ name });
export const doc = (db: any, col: any, id: string) => ({ col: typeof col === 'string' ? col : col.name, id });
export const addDoc = (ref: any, data: any) => realtimeDb.addDoc(ref.name, data);
export const setDoc = (ref: any, data: any) => realtimeDb.setDoc(ref, data);
export const updateDoc = (ref: any, data: any) => realtimeDb.updateDoc(ref, data);
export const deleteDoc = (ref: any) => realtimeDb.deleteDoc(ref);
export const getDocs = (ref: any) => realtimeDb.getDocs(ref);

export const onSnapshot = (ref: any, callback: any) => {
    return realtimeDb.onSnapshot(ref.name || ref.col, (docs: any[]) => {
        const snapshot = {
            docs: docs.map(d => ({ id: d.id, data: () => d }))
        };
        callback(snapshot);
    });
};

// Query Builders (No-op)
export const query = (ref: any, ...args: any[]) => ref;
export const where = (...args: any[]) => ({});
export const orderBy = (...args: any[]) => ({});
export const limit = (...args: any[]) => ({});

// Auth Shim
export const auth = {};
export const onAuthStateChanged = (auth: any, callback: any) => {
    const user = { uid: 'mock-user', email: 'user@example.com' };
    callback(user);
    return () => {};
};
export const signInWithEmailAndPassword = () => Promise.resolve();
export const signInWithPopup = () => Promise.resolve();
export const createUserWithEmailAndPassword = () => Promise.resolve();
export const GoogleAuthProvider = class {};
export const signOut = () => Promise.resolve();

// Messaging/Storage Mocks
export const messaging = {};
export const storage = {};
export const onMessage = (messaging: any, callback: any) => () => {};
export const requestNotificationPermission = () => Promise.resolve();
export const ref = () => ({});
export const uploadBytes = () => Promise.resolve();
export const getDownloadURL = () => Promise.resolve('');

// Other Mocks
export const getAuth = () => auth;
export const getFirestore = () => db;
export const getStorage = () => storage;
export const getMessaging = () => messaging;
export const getToken = () => Promise.resolve('mock-token');
export const initializeApp = () => ({});