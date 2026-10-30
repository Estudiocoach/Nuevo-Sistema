import { 
  collection, 
  doc, 
  addDoc as fbAddDoc, 
  updateDoc as fbUpdateDoc, 
  setDoc as fbSetDoc, 
  deleteDoc as fbDeleteDoc, 
  onSnapshot as fbOnSnapshot, 
  getDocs as fbGetDocs 
} from "firebase/firestore";
import { db, getColName } from "./firebase";

export function onSnapshot(collectionName: string, callback: (docs: any[]) => void) {
  const colRef = collection(db, getColName(collectionName));
  return fbOnSnapshot(
    colRef, 
    (snapshot) => {
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      callback(docs);
    }, 
    (error) => {
      console.error(`Error in onSnapshot for ${collectionName}:`, error);
    }
  );
}

export async function addDoc(collectionName: string, data: any) {
  const colRef = collection(db, getColName(collectionName));
  const docRef = await fbAddDoc(colRef, data);
  return { id: docRef.id };
}

export async function setDoc(docRefOrCol: any, idOrData: any, maybeData?: any) {
  if (typeof docRefOrCol === 'string') {
    const dRef = doc(db, getColName(docRefOrCol), idOrData);
    return await fbSetDoc(dRef, maybeData || {});
  }
  if (docRefOrCol?.col && docRefOrCol?.id) {
    const dRef = doc(db, getColName(docRefOrCol.col), docRefOrCol.id);
    return await fbSetDoc(dRef, idOrData || {});
  }
}

export async function updateDoc(collectionOrRef: any, idOrData: any, maybeData?: any) {
  if (typeof collectionOrRef === 'string') {
    const dRef = doc(db, getColName(collectionOrRef), idOrData);
    return await fbUpdateDoc(dRef, maybeData || {});
  }
  if (collectionOrRef?.col && collectionOrRef?.id) {
    const dRef = doc(db, getColName(collectionOrRef.col), collectionOrRef.id);
    return await fbUpdateDoc(dRef, idOrData || {});
  }
}

export async function deleteDoc(docRefOrCol: any, maybeId?: string) {
  if (typeof docRefOrCol === 'string' && maybeId) {
    return await fbDeleteDoc(doc(db, getColName(docRefOrCol), maybeId));
  }
  if (docRefOrCol?.col && docRefOrCol?.id) {
    return await fbDeleteDoc(doc(db, getColName(docRefOrCol.col), docRefOrCol.id));
  }
}

export async function getDocs(collectionNameOrRef: any) {
  const colName = typeof collectionNameOrRef === 'string' ? collectionNameOrRef : collectionNameOrRef?.name;
  const snap = await fbGetDocs(collection(db, getColName(colName)));
  return {
    docs: snap.docs.map(d => ({ id: d.id, data: () => d.data() }))
  };
}
