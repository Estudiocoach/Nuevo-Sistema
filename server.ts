import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import dotenv from "dotenv";
import webpush from "web-push";
import type { GoogleGenAI } from "@google/genai";

dotenv.config({ quiet: true });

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

  const nodemailerMod = await import("nodemailer");
  const nodemailer = nodemailerMod.default || nodemailerMod;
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
async function getServerGeminiClient(): Promise<GoogleGenAI | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    const { GoogleGenAI: GoogleGenAIClient } = await import("@google/genai");
    geminiClient = new GoogleGenAIClient({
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

interface StoredPushSubscription {
  id: string;
  userId: string;
  role: string;
  assignedClientIds: string[];
  subscription: {
    endpoint: string;
    expirationTime?: number | null;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
  userAgent?: string;
  updatedAt: string;
}

const PUSH_DATA_DIR = path.resolve(process.cwd(), ".push-data");
const VAPID_FILE_PATH = path.resolve(PUSH_DATA_DIR, "vapid.json");
const SUBSCRIPTIONS_FILE_PATH = path.resolve(PUSH_DATA_DIR, "subscriptions.json");

function ensurePushDataDir(): void {
  if (!fs.existsSync(PUSH_DATA_DIR)) {
    fs.mkdirSync(PUSH_DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function assertInsidePushDir(filePath: string): void {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(PUSH_DATA_DIR + path.sep)) {
    throw new Error("Invalid push storage path");
  }
}

let cachedVapidKeys: { publicKey: string; privateKey: string; subject: string } | null = null;

function getVapidKeys(): { publicKey: string; privateKey: string; subject: string } {
  if (cachedVapidKeys) return cachedVapidKeys;

  const subject = cleanSingleLine(process.env.VAPID_SUBJECT, 160) || `mailto:${DEFAULT_LEAD_RECIPIENT}`;
  const envPublic = cleanSingleLine(process.env.VAPID_PUBLIC_KEY, 256);
  const envPrivate = cleanSingleLine(process.env.VAPID_PRIVATE_KEY, 256);

  if (envPublic && envPrivate) {
    cachedVapidKeys = { publicKey: envPublic, privateKey: envPrivate, subject };
    webpush.setVapidDetails(subject, envPublic, envPrivate);
    return cachedVapidKeys;
  }

  try {
    assertInsidePushDir(VAPID_FILE_PATH);
    if (fs.existsSync(VAPID_FILE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(VAPID_FILE_PATH, "utf8"));
      if (raw?.publicKey && raw?.privateKey) {
        cachedVapidKeys = {
          publicKey: String(raw.publicKey),
          privateKey: String(raw.privateKey),
          subject,
        };
        webpush.setVapidDetails(subject, cachedVapidKeys.publicKey, cachedVapidKeys.privateKey);
        return cachedVapidKeys;
      }
    }
  } catch (err) {
    console.warn("Could not read persisted VAPID keys:", err);
  }

  const generated = webpush.generateVAPIDKeys();
  cachedVapidKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
  };
  try {
    ensurePushDataDir();
    assertInsidePushDir(VAPID_FILE_PATH);
    fs.writeFileSync(
      VAPID_FILE_PATH,
      JSON.stringify({ publicKey: generated.publicKey, privateKey: generated.privateKey }, null, 2),
      { encoding: "utf8", mode: 0o600 }
    );
  } catch (err) {
    console.warn("Could not persist VAPID keys:", err);
  }
  webpush.setVapidDetails(subject, cachedVapidKeys.publicKey, cachedVapidKeys.privateKey);
  return cachedVapidKeys;
}

function readPushSubscriptions(): StoredPushSubscription[] {
  try {
    assertInsidePushDir(SUBSCRIPTIONS_FILE_PATH);
    if (!fs.existsSync(SUBSCRIPTIONS_FILE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE_PATH, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePushSubscriptions(list: StoredPushSubscription[]): void {
  try {
    ensurePushDataDir();
    assertInsidePushDir(SUBSCRIPTIONS_FILE_PATH);
    fs.writeFileSync(SUBSCRIPTIONS_FILE_PATH, JSON.stringify(list, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
  } catch (err) {
    console.warn("Could not persist push subscriptions:", err);
  }
}

function isSafePushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function hashPushEndpoint(endpoint: string): string {
  return crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 24);
}

async function fetchUserPushProfile(
  uid: string,
  email: string | undefined,
  idToken: string
): Promise<{ role: string; assignedClientIds: string[] }> {
  const emailLower = (email || "").toLowerCase();
  const isPrimaryAdminEmail = emailLower === DEFAULT_LEAD_RECIPIENT;
  const fallback = {
    role: isPrimaryAdminEmail ? "admin" : "editor",
    assignedClientIds: [] as string[],
  };

  try {
    const docResp = await fetch(`${firestoreBaseUrl}/users/${encodeURIComponent(uid)}`, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(5000),
    });
    if (docResp.ok) {
      const parsed = parseFirestoreDoc(await docResp.json());
      if (parsed) {
        return {
          role: isPrimaryAdminEmail ? "admin" : cleanSingleLine(parsed.role, 40) || "editor",
          assignedClientIds: Array.isArray(parsed.assignedClientIds)
            ? parsed.assignedClientIds.filter((x: unknown): x is string => typeof x === "string").slice(0, 100)
            : [],
        };
      }
    }

    if (emailLower) {
      const allUsers = await listFirestoreCollection("users", idToken, { limit: 200 });
      const matched = allUsers.find((u) => String(u.email || "").toLowerCase() === emailLower);
      if (matched) {
        return {
          role: isPrimaryAdminEmail ? "admin" : cleanSingleLine(matched.role, 40) || "editor",
          assignedClientIds: Array.isArray(matched.assignedClientIds)
            ? matched.assignedClientIds.filter((x: unknown): x is string => typeof x === "string").slice(0, 100)
            : [],
        };
      }
    }
  } catch (err) {
    console.warn("Could not resolve user push profile from Firestore:", err);
  }

  return fallback;
}

function sanitizeSafeAppUrl(rawUrl: unknown): string {
  const cleaned = cleanSingleLine(rawUrl, 240);
  if (!cleaned || !cleaned.startsWith("/") || cleaned.startsWith("//")) {
    return "/Notificaciones";
  }
  return cleaned;
}

async function dispatchWebPush(opts: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  roles?: string[];
  clientId?: string;
  excludeUserId?: string;
  targetUserIds?: string[];
}): Promise<{ sent: number; failed: number; removed: number }> {
  const keys = getVapidKeys();
  webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);

  const allSubs = readPushSubscriptions();
  if (allSubs.length === 0) return { sent: 0, failed: 0, removed: 0 };

  const targetRoles = Array.isArray(opts.roles) && opts.roles.length > 0 ? new Set(opts.roles) : null;
  const targetUserIds =
    Array.isArray(opts.targetUserIds) && opts.targetUserIds.length > 0 ? new Set(opts.targetUserIds) : null;

  const recipients = allSubs.filter((entry) => {
    if (opts.excludeUserId && entry.userId === opts.excludeUserId) return false;
    if (targetUserIds && !targetUserIds.has(entry.userId)) return false;

    const isPrivileged = entry.role === "admin" || entry.role === "administrativo" || entry.role === "director";

    if (targetRoles) {
      const matchesRole = targetRoles.has(entry.role) || (entry.role === "administrativo" && targetRoles.has("admin"));
      if (!matchesRole && !isPrivileged) return false;
    }

    if (opts.clientId && !isPrivileged) {
      if (Array.isArray(entry.assignedClientIds) && entry.assignedClientIds.length > 0) {
        if (!entry.assignedClientIds.includes(opts.clientId)) return false;
      } else if (entry.role === "client") {
        return false;
      }
    }

    return true;
  });

  if (recipients.length === 0) return { sent: 0, failed: 0, removed: 0 };

  const payload = JSON.stringify({
    title: cleanSingleLine(opts.title, 120) || "Estudio Coach",
    body: cleanSingleLine(opts.body, 280),
    url: sanitizeSafeAppUrl(opts.url),
    tag: cleanSingleLine(opts.tag, 80) || `ec-${Date.now()}`,
  });

  let sent = 0;
  let failed = 0;
  const expiredIds = new Set<string>();

  await Promise.allSettled(
    recipients.map(async (entry) => {
      try {
        await webpush.sendNotification(entry.subscription as webpush.PushSubscription, payload, {
          TTL: 86400,
          urgency: "high",
        });
        sent += 1;
      } catch (err: any) {
        const statusCode = err?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.add(entry.id);
        } else {
          failed += 1;
        }
      }
    })
  );

  if (expiredIds.size > 0) {
    const remaining = allSubs.filter((item) => !expiredIds.has(item.id));
    writePushSubscriptions(remaining);
  }

  return { sent, failed, removed: expiredIds.size };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "50mb" }));

  // Ensure Service Worker is never cached aggressively by browsers or reverse proxies
  app.use("/sw.js", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    next();
  });

  // Initialize VAPID keys early
  try {
    getVapidKeys();
  } catch (err) {
    console.warn("Web Push VAPID initialization warning:", err);
  }

  // Health check
  app.get("/api/health", (req, res) => {
    const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
    const hasSmtp = Boolean(
      process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim()
    );
    res.json({
      status: "ok",
      ok: true,
      emailConfigured: hasResend || hasSmtp,
      timestamp: new Date().toISOString(),
    });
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

    void dispatchWebPush({
      title: "Landing Web Agencia • Nuevo Formulario",
      body: `${lead.fullName} completó el formulario web (${lead.city}).`,
      url: "/Notificaciones",
      tag: `lead-agency-${Date.now()}`,
      roles: ["admin", "administrativo", "director"],
    }).catch(() => {});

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

  // Web Push endpoints
  app.get("/api/push/vapid-public-key", (_req, res) => {
    try {
      const { publicKey } = getVapidKeys();
      return res.json({ ok: true, publicKey });
    } catch (err) {
      console.error("Failed to retrieve VAPID public key:", err);
      return res.status(500).json({ ok: false, error: "Push no disponible." });
    }
  });

  app.post("/api/push/subscribe", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const subRaw = body.subscription as Record<string, unknown> | undefined;
    const endpoint = cleanSingleLine(subRaw?.endpoint, 1000);
    const keysRaw = (subRaw?.keys || {}) as Record<string, unknown>;
    const p256dh = cleanSingleLine(keysRaw.p256dh, 512);
    const authKey = cleanSingleLine(keysRaw.auth, 256);

    if (!endpoint || !isSafePushEndpoint(endpoint) || !p256dh || !authKey) {
      return res.status(400).json({ ok: false, error: "Suscripción Push inválida." });
    }

    const profile = await fetchUserPushProfile(caller.uid, caller.email, caller.idToken);
    const subId = `${caller.uid}_${hashPushEndpoint(endpoint)}`;
    const allSubs = readPushSubscriptions();
    const filtered = allSubs.filter((item) => item.id !== subId && item.subscription?.endpoint !== endpoint);

    filtered.push({
      id: subId,
      userId: caller.uid,
      role: profile.role,
      assignedClientIds: profile.assignedClientIds,
      subscription: {
        endpoint,
        expirationTime: typeof subRaw?.expirationTime === "number" ? subRaw.expirationTime : null,
        keys: { p256dh, auth: authKey },
      },
      userAgent: cleanSingleLine(req.headers["user-agent"], 180),
      updatedAt: new Date().toISOString(),
    });

    writePushSubscriptions(filtered);
    return res.json({ ok: true });
  });

  app.post("/api/push/unsubscribe", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const endpoint = cleanSingleLine(body.endpoint, 1000);
    const allSubs = readPushSubscriptions();
    const nextSubs = allSubs.filter((item) => {
      if (item.userId !== caller.uid) return true;
      if (endpoint) {
        return item.subscription?.endpoint !== endpoint;
      }
      return false;
    });

    writePushSubscriptions(nextSubs);
    return res.json({ ok: true });
  });

  app.post("/api/push/test", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const result = await dispatchWebPush({
      title: "Estudio Coach • Notificación de Prueba",
      body: "Las notificaciones push están activadas correctamente en este dispositivo.",
      url: "/Notificaciones",
      tag: `test-${caller.uid}`,
      targetUserIds: [caller.uid],
    });

    return res.json({ ok: true, ...result });
  });

  app.post("/api/push/broadcast", async (req, res) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: "Sesión requerida." });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const title = cleanSingleLine(body.title, 120);
    const message = cleanSingleLine(body.body, 280);
    if (!title || !message) {
      return res.status(400).json({ ok: false, error: "Título y mensaje requeridos." });
    }

    const roles = Array.isArray(body.roles)
      ? body.roles.filter((r): r is string => typeof r === "string").map((r) => cleanSingleLine(r, 40)).filter(Boolean)
      : undefined;
    const targetUserIds = Array.isArray(body.targetUserIds)
      ? body.targetUserIds.filter((id): id is string => typeof id === "string").map((id) => cleanSingleLine(id, 128)).filter(Boolean)
      : undefined;
    const clientId = cleanSingleLine(body.clientId, 128) || undefined;
    const includeSelf = body.includeSelf === true;

    const result = await dispatchWebPush({
      title,
      body: message,
      url: sanitizeSafeAppUrl(body.url),
      tag: cleanSingleLine(body.tag, 80) || undefined,
      roles,
      clientId,
      targetUserIds,
      excludeUserId: includeSelf ? undefined : caller.uid,
    });

    return res.json({ ok: true, ...result });
  });

  app.post("/api/push/lead-alert", async (req, res) => {
    const clientIp = req.ip || "unknown";
    if (isLeadRateLimited(`push-lead:${clientIp}`)) {
      return res.status(429).json({ ok: false, error: "Demasiadas solicitudes." });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const leadName = cleanSingleLine(body.leadName, 100) || "Nuevo contacto";
    const clientName = cleanSingleLine(body.clientName, 100) || "Landing Page";
    const propertyName = cleanSingleLine(body.propertyName, 120);
    const clientId = cleanSingleLine(body.clientId, 128) || undefined;

    const result = await dispatchWebPush({
      title: `${clientName} • Nuevo Lead desde Landing`,
      body: propertyName
        ? `${leadName} consultó por "${propertyName}".`
        : `${leadName} completó el formulario de contacto.`,
      url: "/Notificaciones",
      tag: `lead-${Date.now()}`,
      roles: ["admin", "administrativo", "director", "cm"],
      clientId,
    });

    return res.json({ ok: true, ...result });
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

    const ai = await getServerGeminiClient();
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

    const ai = await getServerGeminiClient();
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
  let vitePromise: Promise<any> | null = null;

  const getVite = async () => {
    if (vite) return vite;
    if (!vitePromise) {
      vitePromise = (async () => {
        const { createServer: createViteServer } = await import("vite");
        const instance = await createViteServer({
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: "spa",
        });
        vite = instance;
        return instance;
      })().catch((err) => {
        vitePromise = null;
        throw err;
      });
    }
    return vitePromise;
  };

  if (!isProduction) {
    void getVite().catch((err) => {
      console.error("Failed to initialize Vite dev server:", err);
    });
  }

  const getIndexTemplate = async (reqUrl: string): Promise<string> => {
    if (!isProduction) {
      const v = await getVite();
      if (v) {
        const templatePath = path.join(process.cwd(), "index.html");
        const raw = fs.readFileSync(templatePath, "utf-8");
        return v.transformIndexHtml(reqUrl, raw);
      }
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
  if (!isProduction) {
    // HMR is disabled in this environment; avoid opening a dead WebSocket from /@vite/client
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const v = await getVite();
        const result = await v.transformRequest("/@vite/client");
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

    app.use(async (req, res, next) => {
      try {
        const v = await getVite();
        return v.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === "index.html" || base === "manifest.webmanifest" || base === "sw.js") {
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
