import express from "express";
import path from "path";
import fs from "fs";
import os from "os";
import dotenv from "dotenv";
import nodemailer from "nodemailer";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const DEFAULT_LEAD_RECIPIENT = "administracion@estudiocoach.com";

interface AgencyLeadPayload {
  fullName: string;
  businessActivity: string;
  city: string;
  instagram: string;
  whatsapp: string;
  email: string;
  sourcePage?: string;
}

const leadRateLimitMap = new Map<string, number[]>();
const LEAD_RATE_WINDOW_MS = 10 * 60 * 1000;
const LEAD_RATE_MAX_REQUESTS = 10;

function isLeadRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (leadRateLimitMap.get(ip) || []).filter((ts) => now - ts < LEAD_RATE_WINDOW_MS);
  if (recent.length >= LEAD_RATE_MAX_REQUESTS) {
    leadRateLimitMap.set(ip, recent);
    return true;
  }
  recent.push(now);
  leadRateLimitMap.set(ip, recent);
  if (leadRateLimitMap.size > 1000) {
    for (const [key, timestamps] of leadRateLimitMap.entries()) {
      const valid = timestamps.filter((ts) => now - ts < LEAD_RATE_WINDOW_MS);
      if (valid.length === 0) {
        leadRateLimitMap.delete(key);
      } else {
        leadRateLimitMap.set(key, valid);
      }
    }
  }
  return false;
}

function cleanSingleLine(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}

function validateAgencyLeadPayload(
  body: unknown
): { ok: true; data: AgencyLeadPayload } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Solicitud inválida." };
  }
  const raw = body as Record<string, unknown>;
  const fullName = cleanSingleLine(raw.fullName, 120);
  const businessActivity = cleanSingleLine(raw.businessActivity, 160);
  const city = cleanSingleLine(raw.city, 120);
  const instagram = cleanSingleLine(raw.instagram, 100);
  const whatsapp = cleanSingleLine(raw.whatsapp, 40);
  const email = cleanSingleLine(raw.email, 160);
  const sourcePage = cleanSingleLine(raw.sourcePage, 120) || "/";

  if (!fullName || !businessActivity || !city || !instagram || !whatsapp || !email) {
    return {
      ok: false,
      error: "Por favor completa todos los campos obligatorios marcados con *.",
    };
  }

  const cleanDigits = whatsapp.replace(/[^\d+]/g, "");
  if (cleanDigits.length < 8) {
    return {
      ok: false,
      error: "Ingresa un número de WhatsApp válido con código de país (mínimo 8 dígitos).",
    };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return {
      ok: false,
      error: "Ingresa un email válido (ej. nombre@tunegocio.com).",
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      businessActivity,
      city,
      instagram,
      whatsapp,
      email,
      sourcePage,
    },
  };
}

function buildLeadEmailContent(lead: AgencyLeadPayload) {
  const submittedAt = new Date().toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
  const subject = `Nueva solicitud Estudio Coach — ${lead.city} (${lead.fullName})`;
  const text = [
    "Nueva solicitud desde Estudio Coach",
    "====================================",
    `Nombre y apellido: ${lead.fullName}`,
    `¿A qué se dedica tu negocio?: ${lead.businessActivity}`,
    `Ciudad: ${lead.city}`,
    `Instagram: ${lead.instagram}`,
    `WhatsApp: ${lead.whatsapp}`,
    `Email: ${lead.email}`,
    `Página de origen: ${lead.sourcePage || "/"}`,
    `Fecha y hora (AR): ${submittedAt}`,
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #111827; border: 1px solid #E5E7EB; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #111111; color: #FFFFFF; padding: 24px 28px;">
        <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #00C853;">
          NUEVO LEAD · ESTUDIO COACH
        </p>
        <h1 style="margin: 0; font-size: 20px; font-weight: 800;">
          Solicitud de disponibilidad en ${escapeHtml(lead.city)}
        </h1>
      </div>
      <div style="padding: 24px 28px; background-color: #FFFFFF;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #4B5563; width: 42%;"><strong>Nombre y apellido</strong></td>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #111827;">${escapeHtml(lead.fullName)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #4B5563;"><strong>Negocio</strong></td>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #111827;">${escapeHtml(lead.businessActivity)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #4B5563;"><strong>Ciudad</strong></td>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #111827;">${escapeHtml(lead.city)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #4B5563;"><strong>Instagram</strong></td>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #111827;">${escapeHtml(lead.instagram)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #4B5563;"><strong>WhatsApp</strong></td>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #0056FF; font-weight: 700;">${escapeHtml(lead.whatsapp)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #4B5563;"><strong>Email</strong></td>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #111827;">${escapeHtml(lead.email)}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #4B5563;"><strong>Página de origen</strong></td>
            <td style="padding: 10px 0; border-bottom: 1px solid #F3F4F6; color: #6B7280;">${escapeHtml(lead.sourcePage || "/")}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; color: #4B5563;"><strong>Fecha y hora</strong></td>
            <td style="padding: 10px 0; color: #6B7280;">${escapeHtml(submittedAt)}</td>
          </tr>
        </table>
      </div>
    </div>
  `;

  return { subject, text, html };
}

async function sendLeadViaResend(recipient: string, lead: AgencyLeadPayload): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error("Missing RESEND_API_KEY");

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || "Estudio Coach <onboarding@resend.dev>";
  const { subject, text, html } = buildLeadEmailContent(lead);

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [recipient],
      reply_to: lead.email,
      subject,
      text,
      html,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Resend API error (${res.status}): ${errText}`);
  }
}

async function sendLeadViaSmtp(recipient: string, lead: AgencyLeadPayload): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) throw new Error("Missing SMTP configuration");

  const port = Number(process.env.SMTP_PORT || 587);
  const from = process.env.SMTP_FROM?.trim() || `Estudio Coach <${user}>`;
  const { subject, text, html } = buildLeadEmailContent(lead);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to: recipient,
    replyTo: lead.email,
    subject,
    text,
    html,
  });
}

interface FirebaseAppletConfig {
  projectId: string;
  databaseId: string;
  apiKey: string;
}

const resolveAppFile = (fileName: string): string | null => {
  const candidates = [
    path.join(process.cwd(), fileName),
    typeof __dirname !== "undefined" ? path.resolve(__dirname, "..", fileName) : "",
    typeof __dirname !== "undefined" ? path.join(__dirname, fileName) : "",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
};

const loadFirebaseConfig = (): FirebaseAppletConfig => {
  try {
    const configPath = resolveAppFile("firebase-applet-config.json");
    if (!configPath) throw new Error("firebase-applet-config.json not found");
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      projectId: parsed.projectId || "gen-lang-client-0987250248",
      databaseId: parsed.databaseId || "(default)",
      apiKey: parsed.apiKey || "",
    };
  } catch {
    return {
      projectId: "gen-lang-client-0987250248",
      databaseId: "ai-studio-aa9be072-9da7-4fa9-8819-4bd17541efbe",
      apiKey: "",
    };
  }
};

const fbConfig = loadFirebaseConfig();
const firestoreBaseUrl = `https://firestore.googleapis.com/v1/projects/${fbConfig.projectId}/databases/${fbConfig.databaseId}/documents`;

let geminiClient: GoogleGenAI | null = null;
function getServerGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

async function verifyFirebaseIdToken(
  req: express.Request
): Promise<{ uid: string; email?: string; idToken: string } | null> {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !fbConfig.apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!resp.ok) return null;
    const data: any = await resp.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user?.localId) return null;
    return { uid: user.localId, email: user.email, idToken };
  } catch {
    return null;
  }
}

const fromFirestoreValue = (val: any): any => {
  if (!val || typeof val !== "object") return val;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("nullValue" in val) return null;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    return (val.arrayValue?.values || []).map(fromFirestoreValue);
  }
  if ("mapValue" in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const key of Object.keys(fields)) {
      out[key] = fromFirestoreValue(fields[key]);
    }
    return out;
  }
  return null;
};

const parseFirestoreDoc = (docObj: any): Record<string, any> | null => {
  if (!docObj || !docObj.fields) return null;
  const out: Record<string, any> = {};
  for (const key of Object.keys(docObj.fields)) {
    out[key] = fromFirestoreValue(docObj.fields[key]);
  }
  if (!out.id && typeof docObj.name === "string") {
    const parts = docObj.name.split("/");
    out.id = parts[parts.length - 1];
  }
  return out;
};

interface ServerCollectionCacheEntry {
  data: Array<Record<string, any>>;
  expiresAt: number;
}
const SERVER_COLLECTION_CACHE_TTL_MS = 15 * 60 * 1000;
const serverCollectionCache = new Map<string, ServerCollectionCacheEntry>();
const serverInFlightLists = new Map<string, Promise<Array<Record<string, any>>>>();

function invalidateServerCollectionCache(collectionName?: string): void {
  if (!collectionName) {
    serverCollectionCache.clear();
    return;
  }
  for (const key of Array.from(serverCollectionCache.keys())) {
    if (key === collectionName || key.startsWith(`${collectionName}:`)) {
      serverCollectionCache.delete(key);
    }
  }
}

async function listFirestoreCollection(
  collectionName: string,
  idToken?: string,
  options: { ttlMs?: number; limit?: number; forceRefresh?: boolean } = {}
): Promise<Array<Record<string, any>>> {
  const ttlMs = options.ttlMs ?? 0;
  const docLimit = options.limit ?? 300;
  const cacheKey = `${collectionName}:${docLimit}:${idToken ? "auth" : "anon"}`;
  const now = Date.now();
  const cached = serverCollectionCache.get(cacheKey);

  if (!options.forceRefresh && ttlMs > 0 && cached && cached.expiresAt > now) {
    return cached.data;
  }

  const existingFlight = serverInFlightLists.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }

  const fetchPromise = (async () => {
    const results: Array<Record<string, any>> = [];
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      const resp = await fetch(`${firestoreBaseUrl}:runQuery`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: collectionName }],
            limit: docLimit,
          },
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) {
        return cached?.data || results;
      }
      const rows: any = await resp.json();
      if (!Array.isArray(rows)) {
        return cached?.data || results;
      }
      for (const row of rows) {
        if (row.document) {
          const parsed = parseFirestoreDoc(row.document);
          if (parsed) results.push(parsed);
        }
      }
      if (ttlMs > 0) {
        const effectiveTtl = results.length > 0 ? ttlMs : Math.min(ttlMs, 30 * 1000);
        serverCollectionCache.set(cacheKey, {
          data: results,
          expiresAt: Date.now() + effectiveTtl,
        });
      }
      return results;
    } catch (err) {
      console.warn(`Firestore REST list failed for ${collectionName}:`, err);
      return cached?.data || results;
    } finally {
      serverInFlightLists.delete(cacheKey);
    }
  })();

  serverInFlightLists.set(cacheKey, fetchPromise);
  return fetchPromise;
}

async function deleteFirestoreDoc(collectionName: string, docId: string, idToken: string): Promise<void> {
  try {
    await fetch(`${firestoreBaseUrl}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch {}
}

let cachedWebPushModule: any = null;
let webPushLoadFailed = false;
const dynamicImport = new Function("specifier", "return import(specifier)") as (
  specifier: string
) => Promise<any>;

async function getWebPushClient(): Promise<any | null> {
  if (cachedWebPushModule) return cachedWebPushModule;
  if (webPushLoadFailed) return null;
  try {
    const mod = await dynamicImport("web-push");
    const resolved = mod?.default ?? mod;
    if (
      resolved &&
      typeof resolved.generateVAPIDKeys === "function" &&
      typeof resolved.setVapidDetails === "function" &&
      typeof resolved.sendNotification === "function"
    ) {
      cachedWebPushModule = resolved;
      return resolved;
    }
  } catch (err) {
    console.warn("web-push module unavailable in this runtime:", err);
  }
  webPushLoadFailed = true;
  return null;
}

function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

let cachedVapidKeys: { publicKey: string; privateKey: string; subject: string; persistent: boolean } | null = null;
const deadPushEndpoints = new Set<string>();
const localPushSubscriptions = new Map<string, Record<string, any>>();

async function getVapidConfig(): Promise<{
  publicKey: string;
  privateKey: string;
  subject: string;
  persistent: boolean;
} | null> {
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:administracion@estudiocoach.com";
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject, persistent: true };
  }
  if (cachedVapidKeys) {
    return cachedVapidKeys;
  }

  let runtimeKeyPath = "";
  try {
    runtimeKeyPath = path.join(os.tmpdir(), "estudio-coach-vapid-keys.json");
    if (fs.existsSync(runtimeKeyPath)) {
      const parsed = JSON.parse(fs.readFileSync(runtimeKeyPath, "utf8"));
      if (parsed?.publicKey && parsed?.privateKey) {
        cachedVapidKeys = {
          publicKey: String(parsed.publicKey),
          privateKey: String(parsed.privateKey),
          subject,
          persistent: false,
        };
        return cachedVapidKeys;
      }
    }
  } catch {}

  const wp = await getWebPushClient();
  if (!wp) return null;

  const generated = wp.generateVAPIDKeys();
  if (runtimeKeyPath) {
    try {
      fs.writeFileSync(
        runtimeKeyPath,
        JSON.stringify({ publicKey: generated.publicKey, privateKey: generated.privateKey }),
        { mode: 0o600 }
      );
    } catch {}
  }

  cachedVapidKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
    persistent: false,
  };
  return cachedVapidKeys;
}

async function queryFirestoreSingle(
  collectionName: string,
  fieldPath: string,
  value: string
): Promise<Record<string, any> | null> {
  try {
    const resp = await fetch(`${firestoreBaseUrl}:runQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: "EQUAL",
              value: { stringValue: value },
            },
          },
          limit: 1,
        },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const rows: any = await resp.json();
    if (!Array.isArray(rows)) return null;
    for (const row of rows) {
      if (row.document) {
        return parseFirestoreDoc(row.document);
      }
    }
  } catch (err) {
    console.warn(`Firestore REST query failed for ${collectionName}.${fieldPath}:`, err);
  }
  return null;
}

const escapeHtml = (str?: string): string =>
  (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const escapeXml = (str?: string): string =>
  (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const sanitizeSlug = (raw?: string): string =>
  (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

const extractNumber = (raw?: string): number | undefined => {
  if (!raw) return undefined;
  const match = String(raw).replace(",", ".").match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : undefined;
};

const getRequestOrigin = (req: express.Request): string => {
  const proto = (req.headers["x-forwarded-proto"] as string) || req.protocol || "https";
  const host = (req.headers["x-forwarded-host"] as string) || req.get("host") || "localhost:3000";
  return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
};

const injectSeoIntoHtml = (
  html: string,
  headTags: string,
  ssrBodyHtml: string
): string => {
  let result = html
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta\s+name=["']description["'][^>]*>/i, "")
    .replace(/<meta\s+property=["']og:title["'][^>]*>/i, "")
    .replace(/<meta\s+property=["']og:description["'][^>]*>/i, "");

  result = result.replace("</head>", `${headTags}\n  </head>`);
  result = result.replace(
    /<div\s+id=["']root["']\s*><\/div>/i,
    `<div id="root">${ssrBodyHtml}</div>`
  );
  return result;
};

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "50mb" }));

  // Health check
  app.get("/api/health", (req, res) => {
    const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
    const hasSmtp = Boolean(
      process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim()
    );
    const hasVapidEnv = Boolean(
      process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim()
    );
    res.json({
      status: "ok",
      ok: true,
      emailConfigured: hasResend || hasSmtp,
      pushConfigured: hasVapidEnv,
      timestamp: new Date().toISOString(),
    });
  });

  // Web Push (VAPID) public configuration for browser & PWA subscription
  app.get("/api/push/config", async (_req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const vapid = await getVapidConfig();
      if (!vapid) {
        return res.json({ ok: true, configured: false, publicKey: "" });
      }
      return res.json({
        ok: true,
        configured: true,
        persistent: vapid.persistent,
        publicKey: vapid.publicKey,
      });
    } catch (err) {
      console.error("Failed to load push VAPID config:", err);
      return res.status(500).json({ ok: false, error: "No se pudo obtener la configuración push." });
    }
  });

  // Register/sync device Web Push subscription in server memory cache + Firestore
  app.post("/api/push/subscribe", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const body = (req.body || {}) as Record<string, any>;
    const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
    const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
    const authKey = typeof body.keys?.auth === "string" ? body.keys.auth.trim() : "";
    const subId = cleanSingleLine(body.id, 128) || `${caller.uid}_default`;

    if (!endpoint || !isValidPushEndpoint(endpoint) || !p256dh || !authKey) {
      return res.status(400).json({ ok: false, error: "Suscripción push inválida." });
    }

    deadPushEndpoints.delete(endpoint);
    const record = {
      id: subId,
      userId: caller.uid,
      userRole: cleanSingleLine(body.userRole, 64) || "client",
      assignedClientIds: Array.isArray(body.assignedClientIds)
        ? body.assignedClientIds.map((x: unknown) => cleanSingleLine(x, 128)).filter(Boolean).slice(0, 200)
        : [],
      endpoint,
      keys: { p256dh, auth: authKey },
      deviceLabel: cleanSingleLine(body.deviceLabel, 160) || "Dispositivo",
      platform: cleanSingleLine(body.platform, 80) || "web",
      enabled: true,
      updatedAt: new Date().toISOString(),
    };

    localPushSubscriptions.set(subId, record);
    invalidateServerCollectionCache("push_subscriptions");

    return res.json({ ok: true, id: subId });
  });

  // Unsubscribe current device from server push cache
  app.post("/api/push/unsubscribe", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const body = (req.body || {}) as Record<string, any>;
    const subId = cleanSingleLine(body.id, 128);
    const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";

    let removed = false;
    if (subId) {
      const existing = localPushSubscriptions.get(subId);
      if (existing && existing.userId === caller.uid) {
        localPushSubscriptions.delete(subId);
        removed = true;
      }
    }
    if (endpoint) {
      for (const [key, val] of localPushSubscriptions.entries()) {
        if (val.userId === caller.uid && val.endpoint === endpoint) {
          localPushSubscriptions.delete(key);
          removed = true;
        }
      }
    }
    if (removed) {
      invalidateServerCollectionCache("push_subscriptions");
    }

    return res.json({ ok: true, removed });
  });

  // Dispatch Web Push notifications to matching subscribed devices
  app.post("/api/push/dispatch", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const title = cleanSingleLine(body.title, 140);
    const messageBody = cleanSingleLine(body.body, 320);
    if (!title || !messageBody) {
      return res.status(400).json({ ok: false, error: "Título y mensaje son obligatorios." });
    }

    const clientId = cleanSingleLine(body.clientId, 128);
    const notificationId = cleanSingleLine(body.notificationId, 128);
    const targetContentId = cleanSingleLine(body.targetContentId, 128);
    const notifType = cleanSingleLine(body.type, 40) || "sistema";
    const url = cleanSingleLine(body.url, 300) || "/";
    const tag = cleanSingleLine(body.tag, 120) || (notificationId ? `ec-notif-${notificationId}` : "");
    const includeSelf = Boolean(body.includeSelf);
    const isTest = Boolean(body.isTest);
    const roles = Array.isArray(body.roles)
      ? body.roles.map((r) => cleanSingleLine(r, 64).toLowerCase()).filter(Boolean)
      : [];
    const targetUserIds = Array.isArray(body.targetUserIds)
      ? body.targetUserIds.map((u) => cleanSingleLine(u, 128)).filter(Boolean)
      : [];

    try {
      const [wp, vapid] = await Promise.all([getWebPushClient(), getVapidConfig()]);
      if (!wp || !vapid) {
        return res.json({
          ok: false,
          configured: false,
          sent: 0,
          failed: 0,
          totalMatched: 0,
        });
      }
      wp.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

      const [fsSubscriptions, users, clients] = await Promise.all([
        listFirestoreCollection("push_subscriptions", caller.idToken, {
          ttlMs: SERVER_COLLECTION_CACHE_TTL_MS,
          limit: 250,
        }),
        isTest
          ? Promise.resolve([])
          : listFirestoreCollection("users", caller.idToken, {
              ttlMs: SERVER_COLLECTION_CACHE_TTL_MS,
              limit: 200,
            }),
        isTest
          ? Promise.resolve([])
          : listFirestoreCollection("clients", caller.idToken, {
              ttlMs: SERVER_COLLECTION_CACHE_TTL_MS,
              limit: 200,
            }),
      ]);

      // Merge Firestore subscriptions + local server cache so push works even during Firestore quota throttling
      const mergedSubMap = new Map<string, Record<string, any>>();
      for (const ls of localPushSubscriptions.values()) {
        if (ls?.endpoint) mergedSubMap.set(String(ls.endpoint), ls);
      }
      for (const fsSub of fsSubscriptions) {
        if (fsSub?.endpoint) {
          mergedSubMap.set(String(fsSub.endpoint), fsSub);
          if (fsSub.id && !localPushSubscriptions.has(String(fsSub.id))) {
            localPushSubscriptions.set(String(fsSub.id), fsSub);
          }
        }
      }
      const subscriptions = Array.from(mergedSubMap.values());

      const usersById = new Map<string, Record<string, any>>();
      for (const u of users) {
        if (u?.id) usersById.set(String(u.id), u);
      }

      const callerDoc = usersById.get(caller.uid);
      const callerRole = String(callerDoc?.role || "").toLowerCase();
      const callerIsAdmin =
        callerRole === "admin" ||
        callerRole === "administrativo" ||
        (caller.email || "").toLowerCase() === DEFAULT_LEAD_RECIPIENT;

      let targetClientDoc: Record<string, any> | undefined;
      if (clientId && clientId !== "all") {
        const lowerClient = clientId.toLowerCase();
        targetClientDoc = clients.find(
          (c) =>
            String(c.id || "") === clientId ||
            String(c.name || "").toLowerCase() === lowerClient ||
            String(c.fantasyName || "").toLowerCase() === lowerClient
        );
      }

      const seenEndpoints = new Set<string>();
      const eligibleSubs: Array<Record<string, any>> = [];

      for (const sub of subscriptions) {
        if (!sub || sub.enabled === false) continue;
        const endpoint = typeof sub.endpoint === "string" ? sub.endpoint : "";
        const p256dh = sub.keys?.p256dh;
        const authKey = sub.keys?.auth;
        if (!endpoint || !p256dh || !authKey) continue;
        if (deadPushEndpoints.has(endpoint) || seenEndpoints.has(endpoint)) continue;

        const subUserId = String(sub.userId || "");
        if (!subUserId) continue;

        if (isTest) {
          if (subUserId !== caller.uid) continue;
          seenEndpoints.add(endpoint);
          eligibleSubs.push(sub);
          continue;
        }

        if (!includeSelf && subUserId === caller.uid) continue;
        if (targetUserIds.length > 0 && !targetUserIds.includes(subUserId)) continue;

        const userDoc = usersById.get(subUserId);
        const subRole = String(userDoc?.role || sub.userRole || "").toLowerCase();

        if (roles.length > 0 && !roles.includes(subRole)) {
          continue;
        }

        if (clientId && clientId !== "all") {
          const isElevatedRole =
            subRole === "admin" || subRole === "director" || subRole === "administrativo";
          if (!isElevatedRole) {
            const assignedClients = Array.isArray(userDoc?.assignedClientIds)
              ? userDoc.assignedClientIds.map((x: unknown) => String(x).toLowerCase())
              : Array.isArray(sub.assignedClientIds)
              ? sub.assignedClientIds.map((x: unknown) => String(x).toLowerCase())
              : [];

            const clientAssignedUsers = Array.isArray(targetClientDoc?.assignedUsers)
              ? targetClientDoc.assignedUsers.map((x: unknown) => String(x))
              : [];

            const candidateClientKeys = new Set(
              [
                clientId,
                targetClientDoc?.id,
                targetClientDoc?.name,
                targetClientDoc?.fantasyName,
              ]
                .filter(Boolean)
                .map((s) => String(s).toLowerCase())
            );

            const belongsViaUserList = assignedClients.some((cid: string) =>
              candidateClientKeys.has(cid)
            );
            const belongsViaClientDoc = clientAssignedUsers.includes(subUserId);

            if (!belongsViaUserList && !belongsViaClientDoc) {
              continue;
            }
          }
        }

        seenEndpoints.add(endpoint);
        eligibleSubs.push(sub);
      }

      const pushPayload = JSON.stringify({
        title,
        body: messageBody,
        clientId,
        notificationId,
        targetContentId,
        type: notifType,
        url,
        tag: tag || undefined,
        isTest,
      });

      let sent = 0;
      let failed = 0;

      await Promise.allSettled(
        eligibleSubs.map(async (sub) => {
          try {
            await wp.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.keys.p256dh,
                  auth: sub.keys.auth,
                },
              },
              pushPayload,
              { TTL: 86400 }
            );
            sent++;
          } catch (err: any) {
            failed++;
            const statusCode = err?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              deadPushEndpoints.add(sub.endpoint);
              localPushSubscriptions.delete(String(sub.id));
              invalidateServerCollectionCache("push_subscriptions");
              if (sub.id && (sub.userId === caller.uid || callerIsAdmin)) {
                deleteFirestoreDoc("push_subscriptions", String(sub.id), caller.idToken);
              }
            }
          }
        })
      );

      return res.json({
        ok: true,
        sent,
        failed,
        totalMatched: eligibleSubs.length,
      });
    } catch (err) {
      console.error("Push dispatch error:", err);
      return res.status(500).json({ ok: false, error: "Error enviando notificaciones push." });
    }
  });

  // Agency website lead capture + optional email delivery
  app.post("/api/leads", async (req, res) => {
    const clientIp = req.ip || "unknown";
    if (isLeadRateLimited(clientIp)) {
      return res.status(429).json({
        ok: false,
        error:
          "Demasiadas solicitudes seguidas. Por favor aguarda unos minutos e intenta nuevamente.",
      });
    }

    const validation = validateAgencyLeadPayload(req.body);
    if (!validation.ok) {
      return res.status(400).json({ ok: false, error: validation.error });
    }

    const lead = validation.data;
    const recipient = (process.env.LEAD_RECIPIENT_EMAIL || DEFAULT_LEAD_RECIPIENT).trim();
    const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
    const hasSmtp = Boolean(
      process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim()
    );

    if (!hasResend && !hasSmtp) {
      return res.status(200).json({
        ok: true,
        emailSent: false,
        message: "Solicitud registrada correctamente.",
      });
    }

    try {
      if (hasResend) {
        await sendLeadViaResend(recipient, lead);
      } else {
        await sendLeadViaSmtp(recipient, lead);
      }

      return res.status(200).json({
        ok: true,
        emailSent: true,
        message: "Solicitud enviada correctamente.",
      });
    } catch (err) {
      console.error("Error al enviar correo de formulario /api/leads:", err);
      return res.status(502).json({
        ok: false,
        error:
          "No pudimos enviar el correo en este momento. Por favor intenta nuevamente en unos segundos.",
      });
    }
  });

  // Server-side Gemini AI endpoints (authenticated users only)
  app.post("/api/ai/script-suggestion", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const clientIp = `${caller.uid}:${req.ip || "unknown"}`;
    if (isLeadRateLimited(clientIp)) {
      return res.status(429).json({ ok: false, error: "Demasiadas solicitudes de IA. Intenta en unos minutos." });
    }

    const ai = getServerGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: "El servicio de IA no está configurado en el servidor." });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const propertyName = cleanSingleLine(body.propertyName, 160) || "Propiedad Activa";
    const category = cleanSingleLine(body.category, 80) || "Premium";
    const strategy = cleanSingleLine(body.strategy, 1200);
    if (!strategy) {
      return res.status(400).json({ ok: false, error: "Ingresa una estrategia o idea inicial." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Actúa como un estratega de contenido para Real Estate.
Tengo una propiedad llamada "${propertyName}" del tipo "${category}".
La estrategia general del trimestre es: "${strategy}".
Sugiere un guion corto para un Reel de Instagram que genere curiosidad y leads.
Devuelve la sugerencia en formato breve y profesional en español.`,
        config: {
          systemInstruction: "Eres el cerebro de Coach-OS, una IA experta en marketing inmobiliario de lujo.",
        },
      });
      return res.json({ ok: true, text: response.text || "No se pudo generar una sugerencia en este momento." });
    } catch (error) {
      console.error("AI Generation Error:", error);
      return res.status(502).json({ ok: false, error: "Error al conectar con el cerebro de IA." });
    }
  });

  app.post("/api/ai/format-calendar", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const clientIp = `${caller.uid}:${req.ip || "unknown"}`;
    if (isLeadRateLimited(clientIp)) {
      return res.status(429).json({ ok: false, error: "Demasiadas solicitudes de IA. Intenta en unos minutos." });
    }

    const ai = getServerGeminiClient();
    if (!ai) {
      return res.status(503).json({ ok: false, error: "El servicio de IA no está configurado en el servidor." });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawText = typeof body.rawText === "string" ? body.rawText.trim().slice(0, 12000) : "";
    if (!rawText) {
      return res.status(400).json({ ok: false, error: "El texto del calendario es obligatorio." });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Convierte este texto de un calendario de contenidos en un objeto JSON estructurado.
El JSON debe tener un array de 'sprints', cada uno con un campo 'name', 'goal' y un array 'weeks'.
Cada semana debe tener 'weekNumber' y un array de 'contents'.
Cada contenido debe tener 'title', 'format' (Reel, Carrusel, Foto, YouTube, TikTok) y 'script' si es relevante.
Texto a convertir:
"${rawText}"`,
        config: {
          systemInstruction: "Eres un experto en estructuración de datos para marketing. Devuelve JSON válido.",
          responseMimeType: "application/json",
        },
      });
      const text = (response.text || "{}").replace(/```json|```/g, "").trim();
      return res.json({ ok: true, data: JSON.parse(text) });
    } catch (error) {
      console.error("Calendar Import AI Error:", error);
      return res.status(502).json({ ok: false, error: "No se pudo estructurar el calendario con IA." });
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

  // Dynamic Sitemap XML for Google Search Console
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const origin = getRequestOrigin(req);
      const [props, pillars] = await Promise.all([
        listFirestoreCollection("property_landings", undefined, { ttlMs: SERVER_COLLECTION_CACHE_TTL_MS, limit: 250 }),
        listFirestoreCollection("neighborhood_pillars", undefined, { ttlMs: SERVER_COLLECTION_CACHE_TTL_MS, limit: 200 }),
      ]);

      const urlEntries: string[] = [];

      for (const p of props) {
        if (p.isPublished === false) continue;
        if (p.seo?.indexingEnabled === false) continue;
        const slug = sanitizeSlug(p.slug || p.name || p.id);
        if (!slug) continue;
        const lastmodRaw = p.updatedAt || p.createdAt || new Date().toISOString();
        const lastmod = String(lastmodRaw).split("T")[0];
        urlEntries.push(`  <url>
    <loc>${escapeXml(`${origin}/propiedades/${slug}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);
      }

      for (const pl of pillars) {
        const slug = sanitizeSlug(pl.slug);
        if (!slug) continue;
        const lastmodRaw = pl.updatedAt || pl.createdAt || new Date().toISOString();
        const lastmod = String(lastmodRaw).split("T")[0];
        urlEntries.push(`  <url>
    <loc>${escapeXml(`${origin}/${slug}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.85</priority>
  </url>`);
      }

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries.join("\n")}
</urlset>`;

      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      return res.send(xml);
    } catch (err) {
      console.error("Error generating /sitemap.xml:", err);
      return res.status(500).type("text/plain").send("Error generating sitemap.xml");
    }
  });

  const resolveDistPath = (): string => {
    const cwdDist = path.join(process.cwd(), "dist");
    if (fs.existsSync(path.join(cwdDist, "index.html"))) {
      return cwdDist;
    }
    if (typeof __dirname !== "undefined" && fs.existsSync(path.join(__dirname, "index.html"))) {
      return __dirname;
    }
    return cwdDist;
  };

  const distPath = resolveDistPath();
  const isProduction =
    process.env.NODE_ENV === "production" ||
    (typeof __filename !== "undefined" && __filename.includes("dist"));
  let vite: any = null;
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
  }

  const getIndexTemplate = async (reqUrl: string): Promise<string> => {
    if (!isProduction && vite) {
      const templatePath = path.join(process.cwd(), "index.html");
      const raw = fs.readFileSync(templatePath, "utf-8");
      return vite.transformIndexHtml(reqUrl, raw);
    }
    const distTemplate = path.join(distPath, "index.html");
    return fs.readFileSync(distTemplate, "utf-8");
  };

  // SSR Meta, Schema JSON-LD & Semantic HTML Injection for Property Landings
  app.get(["/propiedades/:slug", "/propiedad/:slug"], async (req, res, next) => {
    const accept = req.headers.accept || "";
    if (!accept.includes("text/html") && !accept.includes("*/*")) return next();
    try {
      const rawSlugParam = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
      const slugParam = decodeURIComponent(rawSlugParam || "").trim();
      if (!slugParam) return next();

      const prop =
        (await queryFirestoreSingle("property_landings", "slug", slugParam)) ||
        (await queryFirestoreSingle("property_landings", "id", slugParam));
      if (!prop) return next();

      // Optional explicit 301 redirect if sold and retired
      if (prop.seo?.commercialStatus === "vendida" && prop.seo?.soldRedirectUrl?.trim()) {
        return res.redirect(301, prop.seo.soldRedirectUrl.trim());
      }

      const origin = getRequestOrigin(req);
      const cleanSlug = sanitizeSlug(prop.slug || prop.id || slugParam);
      const canonicalUrl = `${origin}/propiedades/${cleanSlug}`;
      const seo = prop.seo || {};
      const h1Title = seo.h1Title || prop.name || "Propiedad Exclusiva";
      const metaTitle = seo.metaTitle || h1Title;
      const metaDescription =
        seo.metaDescription ||
        prop.description ||
        seo.hyperlocalEditorial?.slice(0, 158) ||
        metaTitle;
      const ogImage = seo.ogImageUrl || prop.thumbnail || "";
      const keywords = Array.isArray(seo.keywords) ? seo.keywords.filter(Boolean).join(", ") : "";
      const robots = seo.indexingEnabled === false ? "noindex, nofollow" : "index, follow";
      const isSold = seo.commercialStatus === "vendida";
      const numericPrice = String(seo.price || "").replace(/[^\d.,]/g, "").replace(",", ".");

      const latNum = extractNumber(seo.latitude);
      const lngNum = extractNumber(seo.longitude);
      const neighborhood = seo.neighborhood || "";
      const city = seo.city || "";
      const pillarSlug = neighborhood ? `casas-en-venta-en-${sanitizeSlug(neighborhood)}` : "";

      const images = [ogImage, ...(Array.isArray(prop.photos) ? prop.photos : [])]
        .filter(Boolean)
        .slice(0, 8);

      const residenceSchema: Record<string, any> = {
        "@type": "SingleFamilyResidence",
        "@id": `${canonicalUrl}#residence`,
        name: h1Title,
        description: seo.hyperlocalEditorial || prop.description || metaDescription,
        url: canonicalUrl,
        image: images.length > 0 ? images : undefined,
        numberOfRooms: extractNumber(prop.specs?.rooms),
        numberOfBathroomsTotal: extractNumber(prop.specs?.bathrooms),
        floorSize: extractNumber(prop.specs?.area)
          ? {
              "@type": "QuantitativeValue",
              value: extractNumber(prop.specs?.area),
              unitCode: "MTK",
            }
          : undefined,
        address:
          city || neighborhood || prop.location
            ? {
                "@type": "PostalAddress",
                addressLocality: city || prop.location,
                addressRegion: neighborhood || undefined,
              }
            : undefined,
        geo:
          latNum !== undefined && lngNum !== undefined
            ? {
                "@type": "GeoCoordinates",
                latitude: latNum,
                longitude: lngNum,
              }
            : undefined,
        offers: {
          "@type": "Offer",
          url: canonicalUrl,
          price: !isSold && numericPrice ? numericPrice : undefined,
          priceCurrency: seo.currency || "USD",
          availability: isSold ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
        },
      };

      const breadcrumbItems: any[] = [
        { "@type": "ListItem", position: 1, name: "Inicio", item: origin },
        {
          "@type": "ListItem",
          position: 2,
          name: `${seo.propertyType || "Casas"} en ${seo.operationType || "Venta"}`,
          item: canonicalUrl,
        },
      ];
      let pos = 3;
      if (city) breadcrumbItems.push({ "@type": "ListItem", position: pos++, name: city });
      if (neighborhood) {
        breadcrumbItems.push({
          "@type": "ListItem",
          position: pos++,
          name: neighborhood,
          item: pillarSlug ? `${origin}/${pillarSlug}` : undefined,
        });
      }
      breadcrumbItems.push({
        "@type": "ListItem",
        position: pos,
        name: h1Title,
        item: canonicalUrl,
      });

      const graph: any[] = [
        residenceSchema,
        { "@type": "BreadcrumbList", itemListElement: breadcrumbItems },
      ];

      const validFaqs = Array.isArray(seo.faqs)
        ? seo.faqs.filter((f: any) => f?.question?.trim() && f?.answer?.trim())
        : [];
      if (validFaqs.length > 0) {
        graph.push({
          "@type": "FAQPage",
          mainEntity: validFaqs.map((f: any) => ({
            "@type": "Question",
            name: f.question.trim(),
            acceptedAnswer: { "@type": "Answer", text: f.answer.trim() },
          })),
        });
      }

      const headTags = `
    <title>${escapeHtml(metaTitle)}</title>
    <meta name="description" content="${escapeHtml(metaDescription)}" />
    ${keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}" />` : ""}
    <meta name="robots" content="${robots}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(metaTitle)}" />
    <meta property="og:description" content="${escapeHtml(metaDescription)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    ${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : ""}
    <meta name="twitter:card" content="${ogImage ? "summary_large_image" : "summary"}" />
    <meta name="twitter:title" content="${escapeHtml(metaTitle)}" />
    <meta name="twitter:description" content="${escapeHtml(metaDescription)}" />
    ${ogImage ? `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />` : ""}
    <script id="property-seo-jsonld" type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@graph": graph,
    })}</script>`;

      const poisHtml = Array.isArray(seo.pointsOfInterest) && seo.pointsOfInterest.length > 0
        ? `<ul>${seo.pointsOfInterest
            .filter((p: any) => p?.label)
            .map((p: any) => `<li>${escapeHtml(p.label)} - ${escapeHtml(p.travelTime || "")}</li>`)
            .join("")}</ul>`
        : "";
      const faqsHtml =
        validFaqs.length > 0
          ? `<section><h2>Preguntas Frecuentes</h2>${validFaqs
              .map(
                (f: any) =>
                  `<article><h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(
                    f.answer
                  )}</p></article>`
              )
              .join("")}</section>`
          : "";

      const ssrBodyHtml = `<main id="ssr-seo-content" style="background:#000;color:#fff;padding:24px;">
        <nav aria-label="Breadcrumb">Inicio &gt; ${escapeHtml(
          `${seo.propertyType || "Casas"} en ${seo.operationType || "Venta"}`
        )}${city ? ` &gt; ${escapeHtml(city)}` : ""}${
        neighborhood ? ` &gt; ${escapeHtml(neighborhood)}` : ""
      } &gt; ${escapeHtml(prop.name)}</nav>
        <h1>${escapeHtml(h1Title)}</h1>
        ${
          isSold
            ? "<p><strong>Propiedad Vendida</strong></p>"
            : numericPrice
            ? `<p>${escapeHtml(seo.currency || "USD")} ${escapeHtml(seo.price)}</p>`
            : ""
        }
        <p>${escapeHtml(prop.description)}</p>
        ${seo.hyperlocalEditorial ? `<article>${escapeHtml(seo.hyperlocalEditorial)}</article>` : ""}
        ${poisHtml}
        ${faqsHtml}
      </main>`;

      const template = await getIndexTemplate(req.originalUrl);
      const html = injectSeoIntoHtml(template, headTags, ssrBodyHtml);
      return res.status(200).set({ "Content-Type": "text/html" }).send(html);
    } catch (err) {
      console.warn("SSR property fallback to SPA:", err);
      return next();
    }
  });

  // SSR Meta, Schema JSON-LD & Semantic HTML Injection for Neighborhood Pillar Pages
  app.get(/^\/casas-en-venta-en-[^/]+\/?$/, async (req, res, next) => {
    const accept = req.headers.accept || "";
    if (!accept.includes("text/html") && !accept.includes("*/*")) return next();
    try {
      const cleanSlug = sanitizeSlug(decodeURIComponent(req.path.replace(/^\/+|\/+$/g, "")));
      if (!cleanSlug) return next();

      const pillar = await queryFirestoreSingle("neighborhood_pillars", "slug", cleanSlug);
      if (!pillar) return next();

      const origin = getRequestOrigin(req);
      const canonicalUrl = `${origin}/${cleanSlug}`;
      const title =
        pillar.metaTitle ||
        `Casas en Venta en ${pillar.neighborhood}${pillar.city ? `, ${pillar.city}` : ""}`;
      const description =
        pillar.metaDescription || String(pillar.guideText || "").slice(0, 158) || title;

      const headTags = `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    ${pillar.coverImage ? `<meta property="og:image" content="${escapeHtml(pillar.coverImage)}" />` : ""}
    <script id="property-seo-jsonld" type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: pillar.title || title,
      description,
      url: canonicalUrl,
    })}</script>`;

      const ssrBodyHtml = `<main id="ssr-seo-content" style="background:#050505;color:#fff;padding:24px;">
        <h1>${escapeHtml(pillar.title || title)}</h1>
        <p>${escapeHtml(pillar.guideText || description)}</p>
      </main>`;

      const template = await getIndexTemplate(req.originalUrl);
      const html = injectSeoIntoHtml(template, headTags, ssrBodyHtml);
      return res.status(200).set({ "Content-Type": "text/html" }).send(html);
    } catch (err) {
      console.warn("SSR pillar fallback to SPA:", err);
      return next();
    }
  });

  // Explicit 404 for unknown /api/* routes so they never return SPA HTML
  app.use("/api", (_req, res) => {
    return res.status(404).json({ ok: false, error: "Endpoint no encontrado." });
  });

  // Vite middleware / Production static handler
  if (!isProduction && vite) {
    // HMR is disabled in this environment; avoid opening a dead WebSocket from /@vite/client
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result) return next();
        const patched = result.code.replace(
          "transport.connect(createHMRHandler(handleMessage));",
          "/* HMR disabled: skipped WebSocket connect */"
        );
        res.setHeader("Content-Type", "application/javascript");
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === "index.html" ||
            base === "sw.js" ||
            base === "registerSW.js" ||
            base === "sw-push.js" ||
            base === "firebase-messaging-sw.js" ||
            base === "manifest.webmanifest"
          ) {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      })
    );

    // Missing hashed assets must return 404 (never index.html) to avoid JS module MIME-type crashes
    app.use("/assets", (_req, res) => {
      return res.status(404).type("text/plain").send("Asset not found");
    });

    const indexHtmlPath = path.join(distPath, "index.html");
    app.get("*all", (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        return res
          .status(503)
          .type("text/plain")
          .send("Build de producción no encontrado (ejecuta npm run build).");
      }
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.sendFile(indexHtmlPath);
    });
  }

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Unhandled Express error:", err);
    if (res.headersSent) return;
    const status = typeof err?.status === "number" ? err.status : 500;
    return res.status(status).json({
      ok: false,
      error: status === 400 ? "Solicitud mal formada." : "Error interno del servidor.",
    });
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT} (mode: ${isProduction ? "production" : "dev"})`);
  });
}
startServer();
