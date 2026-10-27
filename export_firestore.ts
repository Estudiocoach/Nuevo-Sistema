import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, listCollections } from "firebase/firestore";
import fs from "fs/promises";
import dotenv from "dotenv";

dotenv.config();

const firebaseConfig = {
  projectId: "gen-lang-client-0987250248",
  appId: "1:379061955055:web:fb18d4d9a3b86c9f2b6e1a",
  apiKey: process.env.FIREBASE_API_KEY || "AIzaSyD-u705CCRJfqOIZcS-CVF0d-BlOUSDu6c",
  authDomain: "gen-lang-client-0987250248.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe",
  storageBucket: "gen-lang-client-0987250248.firebasestorage.app",
  messagingSenderId: "379061955055",
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

async function exportFirestoreToJson() {
  console.log("Iniciando exportación de Firestore...");
  
  const collections = [
    "contacts", "campaigns", "tasks", "shootings", "minutes", 
    "services", "agreements", "outputs", "payouts", "elementValues", 
    "users", "clients", "properties", "notifications", "agency_contacts"
  ];
  
  const exportData: Record<string, any[]> = {};

  for (const colName of collections) {
    console.log(`Exportando colección: ${colName}...`);
    try {
      const snap = await getDocs(collection(db, colName));
      exportData[colName] = snap.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
    } catch (e) {
      console.warn(`No se pudo acceder a la colección ${colName}:`, e);
    }
  }

  await fs.writeFile("firestore_export.json", JSON.stringify(exportData, null, 2));
  console.log("Exportación completada: firestore_export.json");
  process.exit(0);
}

exportFirestoreToJson().catch(console.error);
