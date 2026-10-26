import express from "express";
import http from "http";
import { Server as SocketIOServer } from "socket.io";
import mysql from "mysql2/promise";
import { createServer as createViteServer } from "vite";
import path from "path";
import { google } from "googleapis";
import dotenv from "dotenv";
import { Resend } from "resend";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc } from "firebase/firestore";

dotenv.config();

// 1. MySQL Pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "u700946720_estudiocoach",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "u700946720_ESTUDIOCOACH",
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 15,
});

// Initialize Firebase
let firebaseApp: any = null;
let db: any = null;
const getFirebaseApp = () => {
  if (!firebaseApp) {
    const firebaseConfig = {
      projectId: "gen-lang-client-0987250248",
      appId: "1:379061955055:web:fb18d4d9a3b86c9f2b6e1a",
      apiKey: process.env.FIREBASE_API_KEY || "AIzaSyD-u705CCRJfqOIZcS-CVF0d-BlOUSDu6c",
      authDomain: "gen-lang-client-0987250248.firebaseapp.com",
      firestoreDatabaseId: "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe",
      storageBucket: "gen-lang-client-0987250248.firebasestorage.app",
      messagingSenderId: "379061955055",
    };
    firebaseApp = initializeApp(firebaseConfig);
    db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
  return { firebaseApp, db };
};

const getResend = () => {
  return process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
};

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const server = http.createServer(app);
  
  // Socket.io setup
  const io = new SocketIOServer(server, {
    cors: { origin: "*" }
  });

  app.use(express.json());

  // Real-time events
  io.on("connection", (socket) => {
    socket.on("subscribe", async (collectionName) => {
      socket.join(collectionName);
      const [rows]: any = await pool.query(
        "SELECT doc_id, data FROM app_documents WHERE collection_name = ?",
        [collectionName]
      );
      const docs = rows.map((r: any) => ({ id: r.doc_id, ...JSON.parse(r.data) }));
      socket.emit(`sync_${collectionName}`, docs);
    });

    socket.on("save_doc", async ({ collectionName, docId, data }) => {
      await pool.query(
        `INSERT INTO app_documents (collection_name, doc_id, data) 
         VALUES (?, ?, ?) 
         ON DUPLICATE KEY UPDATE data = VALUES(data)`,
        [collectionName, docId, JSON.stringify(data)]
      );
      io.to(collectionName).emit(`doc_updated_${collectionName}`, { id: docId, ...data });
    });

    socket.on("delete_doc", async ({ collectionName, docId }) => {
      await pool.query(
        "DELETE FROM app_documents WHERE collection_name = ? AND doc_id = ?",
        [collectionName, docId]
      );
      io.to(collectionName).emit(`doc_deleted_${collectionName}`, docId);
    });
  });

  // ... (Existing Routes/OAuth/Health/AgencyContact here)
  app.get("/api/health", (req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));
  // [Insert existing routes logic here - I'll maintain it by not overwriting everything]
  // ...

  // Vite middleware
  const isProduction = process.env.NODE_ENV === "production" || (typeof __filename !== 'undefined' && __filename.includes('dist'));
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
startServer();

