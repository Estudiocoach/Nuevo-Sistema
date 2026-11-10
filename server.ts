import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import dotenv from "dotenv";

import mysql from "mysql2/promise";

dotenv.config();

import dns from "dns";

let mysqlPool: mysql.Pool | null = null;

function getMySQLPool() {
  const targetHost = (process.env.DB_HOST && process.env.DB_HOST !== "127.0.0.1" && process.env.DB_HOST !== "localhost") 
    ? process.env.DB_HOST 
    : "193.203.175.219";

  if (!mysqlPool) {
    console.log(`🔌 Initializing MySQL Pool with host: ${targetHost}`);
    mysqlPool = mysql.createPool({
      host: targetHost,
      user: process.env.DB_USER || "u700946720_estudiocoach",
      password: process.env.DB_PASSWORD || "7Dzr3AHrn",
      database: process.env.DB_NAME || "u700946720_ESTUDIOCOACH",
      port: Number(process.env.DB_PORT) || 3306,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      // Force IPv4 lookup
      lookup: (hostname, options, callback) => {
        dns.lookup(hostname, { family: 4 }, callback);
      }
    });
  }
  return mysqlPool;
}

async function initMySQLTable() {
  try {
    const pool = getMySQLPool();
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_documents (
        collection_name VARCHAR(255),
        doc_id VARCHAR(255),
        data JSON,
        PRIMARY KEY (collection_name, doc_id)
      )
    `);
    console.log("✅ MySQL table 'app_documents' verified.");
  } catch (err: any) {
    console.warn("⚠️ MySQL Table init warning (server will retry on demand):", err.message);
  }
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json({ limit: "50mb" }));

  // Initialize MySQL Table in background
  initMySQLTable().catch(() => {});

  // Health check
  app.get("/api/health", (req, res) => res.json({ status: "ok", timestamp: new Date().toISOString() }));

  // MySQL Health Check
  app.get("/api/mysql/health", async (req, res) => {
    try {
      const pool = getMySQLPool();
      const [rows] = await pool.query("SELECT 1 AS ok");
      return res.json({ status: "connected", db: process.env.DB_NAME || "u700946720_ESTUDIOCOACH", result: rows });
    } catch (err: any) {
      return res.status(500).json({ status: "disconnected", error: err.message });
    }
  });

  const inMemoryStore: Record<string, Record<string, any>> = {};

  // MySQL REST Endpoints
  app.get("/api/mysql/:collection", async (req, res) => {
    const { collection } = req.params;
    try {
      const pool = getMySQLPool();
      const [rows]: any = await pool.query(
        "SELECT doc_id, data FROM app_documents WHERE collection_name = ?",
        [collection]
      );
      const docs = rows.map((r: any) => ({
        id: r.doc_id,
        ...(typeof r.data === 'string' ? JSON.parse(r.data) : r.data)
      }));
      return res.json({ documents: docs });
    } catch (err: any) {
      console.error(`⚠️ MySQL query error for collection '${collection}':`, err.message);
      const store = inMemoryStore[collection] || {};
      const docs = Object.entries(store).map(([doc_id, data]) => ({ id: doc_id, ...data }));
      return res.json({ documents: docs, source: "fallback", error: err.message });
    }
  });

  app.post("/api/mysql/:collection/:id", async (req, res) => {
    const { collection, id } = req.params;
    const data = req.body;
    if (!inMemoryStore[collection]) inMemoryStore[collection] = {};
    inMemoryStore[collection][id] = data;

    try {
      const pool = getMySQLPool();
      await pool.query(
        "INSERT INTO app_documents (collection_name, doc_id, data) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)",
        [collection, id, JSON.stringify(data)]
      );
      return res.json({ success: true, id });
    } catch (err: any) {
      return res.json({ success: true, id, source: "fallback" });
    }
  });

  app.delete("/api/mysql/:collection/:id", async (req, res) => {
    const { collection, id } = req.params;
    if (inMemoryStore[collection]) {
      delete inMemoryStore[collection][id];
    }

    try {
      const pool = getMySQLPool();
      await pool.query(
        "DELETE FROM app_documents WHERE collection_name = ? AND doc_id = ?",
        [collection, id]
      );
      return res.json({ success: true, id });
    } catch (err: any) {
      return res.json({ success: true, id, source: "fallback" });
    }
  });

  // Google Photos info / cover image extractor
  app.get("/api/google-photos/info", async (req, res) => {
    try {
      const rawUrl = req.query.url as string;
      if (!rawUrl) {
        return res.status(400).json({ error: "URL is required" });
      }

      const response = await fetch(rawUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
        redirect: "follow",
      });

      if (!response.ok) {
        return res.status(500).json({ error: "Failed to fetch Google Photos page" });
      }

      const html = await response.text();
      const ogMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i) ||
                      html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:image["']/i);

      if (ogMatch && ogMatch[1]) {
        return res.json({ coverUrl: ogMatch[1] });
      }

      const imgMatch = html.match(/https:\/\/lh3\.googleusercontent\.com\/[a-zA-Z0-9_\-]+/);
      if (imgMatch) {
        return res.json({ coverUrl: imgMatch[0] });
      }

      return res.json({ coverUrl: null });
    } catch (err: any) {
      console.error("Error in /api/google-photos/info:", err);
      return res.status(500).json({ error: err.message || "Internal server error" });
    }
  });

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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
startServer();
