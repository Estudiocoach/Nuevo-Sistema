import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";
import mysql from "mysql2/promise";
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

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "u700946720_estudiocoach",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "u700946720_ESTUDIOCOACH",
  port: Number(process.env.DB_PORT) || 3306,
});

import { getAuth, createUserWithEmailAndPassword } from "firebase/auth";

const auth = getAuth(firebaseApp);

async function migrate() {
  console.log("Iniciando migración...");
  try {
    await createUserWithEmailAndPassword(auth, "temp_migrator_" + Date.now() + "@test.com", "password123");
    console.log("Autenticado temporalmente para lectura en Firestore.");
  } catch (e: any) {
    console.log("Auth warning:", e.message);
  }

  // Asegurar tabla
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_documents (
      collection_name VARCHAR(255),
      doc_id VARCHAR(255),
      data JSON,
      PRIMARY KEY (collection_name, doc_id)
    )
  `);

  const collections = [
    "contacts", "campaigns", "tasks", "shootings", "minutes", 
    "services", "agreements", "outputs", "payouts", "elementValues", 
    "users", "clients", "properties", "notifications"
  ];

  for (const colName of collections) {
    console.log(`Migrando colección: ${colName}...`);
    const snap = await getDocs(collection(db, colName));
    
    for (const doc of snap.docs) {
      const data = doc.data();
      await pool.query(
        "INSERT INTO app_documents (collection_name, doc_id, data) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)",
        [colName, doc.id, JSON.stringify(data)]
      );
    }
    console.log(`Colección ${colName} migrada.`);
  }

  console.log("Migración completada.");
  process.exit(0);
}

migrate().catch(console.error);
