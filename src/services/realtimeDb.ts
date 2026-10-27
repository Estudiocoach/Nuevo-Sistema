import { io } from "socket.io-client";

// Se conecta automáticamente al servidor de Hostinger
export const socket = io(window.location.origin);

export function onSnapshot(collectionName: string, callback: (docs: any[]) => void) {
  let cache: any[] = [];

  // Pide los datos iniciales
  socket.emit("subscribe", collectionName);

  socket.on(`sync_${collectionName}`, (docs: any[]) => {
    cache = docs;
    callback(cache);
  });

  socket.on(`doc_updated_${collectionName}`, (updatedDoc: any) => {
    const idx = cache.findIndex(d => d.id === updatedDoc.id);
    if (idx >= 0) {
      cache[idx] = updatedDoc;
    } else {
      cache.push(updatedDoc);
    }
    callback([...cache]);
  });

  socket.on(`doc_deleted_${collectionName}`, (deletedId: string) => {
    cache = cache.filter(d => d.id !== deletedId);
    callback([...cache]);
  });

  // Retorna función de desuscripción idéntica a Firebase
  return () => {
    socket.off(`sync_${collectionName}`);
    socket.off(`doc_updated_${collectionName}`);
    socket.off(`doc_deleted_${collectionName}`);
  };
}

export function addDoc(collectionName: string, data: any) {
  const docId = data.id || "doc_" + Date.now() + "_" + Math.random().toString(36).substr(2, 6);
  socket.emit("save_doc", { collectionName, docId, data: { ...data, id: docId } });
  return { id: docId };
}

export function setDoc(docRef: { col: string, id: string }, data: any) {
  socket.emit("save_doc", { collectionName: docRef.col, docId: docRef.id, data: { ...data, id: docRef.id } });
}

export function updateDoc(docRef: { col: string, id: string }, data: any) {
  socket.emit("save_doc", { collectionName: docRef.col, docId: docRef.id, data: { ...data, id: docRef.id } });
}

export function deleteDoc(docRef: { col: string, id: string }) {
  socket.emit("delete_doc", { collectionName: docRef.col, docId: docRef.id });
}

export async function getDocs(collectionRef: { name: string }) {
  return new Promise((resolve) => {
    socket.emit("subscribe", collectionRef.name);
    socket.once(`sync_${collectionRef.name}`, (docs: any[]) => {
      resolve({ docs: docs.map(d => ({ id: d.id, data: () => d })) });
    });
  });
}
