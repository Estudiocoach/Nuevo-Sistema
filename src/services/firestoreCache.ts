import {
  DocumentData,
  DocumentReference,
  Query,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
} from 'firebase/firestore';

export const FS_TTL_STATIC = 6 * 60 * 60 * 1000; // 6 hours for reference/catalog collections
export const FS_TTL_LISTS = 90 * 60 * 1000; // 90 minutes for large directory/tracking lists (followers, organic, contacts)
export const FS_TTL_OPERATIONAL = 60 * 60 * 1000; // 60 minutes for operational collections (invalidated immediately on local writes)
export const FS_TTL_MEDIUM = 20 * 60 * 1000; // 20 minutes for campaigns/shared feeds
export const FS_TTL_SHORT = 15 * 60 * 1000; // 15 minutes for user directory & self-profile

const TTL_PREFIX = 'fs_ttl_';
const EMPTY_PREFIX = 'fs_empty_';
const IDB_DB_NAME = 'ec_fs_cache_v1';
const IDB_STORE_NAME = 'cache_entries';
const BROADCAST_CHANNEL_NAME = 'ec_fs_cache_sync';

interface CacheEntry<T = unknown> {
  key: string;
  ts: number;
  empty: boolean;
  data: T;
}

const inFlightQueries = new Map<string, Promise<unknown>>();
const memoryCache = new Map<string, CacheEntry>();

let idbPromise: Promise<IDBDatabase | null> | null = null;
let broadcastChannel: BroadcastChannel | null = null;

if (typeof window !== 'undefined') {
  try {
    const legacyKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(TTL_PREFIX) || key.startsWith(EMPTY_PREFIX))) {
        legacyKeys.push(key);
      }
    }
    legacyKeys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage cleanup errors
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastChannel.onmessage = (event) => {
        const msg = event?.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'clear_all') {
          memoryCache.clear();
          inFlightQueries.clear();
        } else if (msg.type === 'invalidate' && Array.isArray(msg.prefixes)) {
          removeFromMemoryByPrefixes(msg.prefixes);
        }
      };
    }
  } catch {
    // Ignore BroadcastChannel unavailability
  }
}

function getIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (idbPromise) return idbPromise;

  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          idbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });

  return idbPromise;
}

function sanitizeForCache(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === 'string' || t === 'number' || t === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (t === 'object' && typeof (value as { toDate?: unknown }).toDate === 'function') {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return String(value);
    }
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForCache(item));
  }
  if (t === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined && typeof v !== 'function') {
        out[k] = sanitizeForCache(v);
      }
    }
    return out;
  }
  return undefined;
}

async function readIdbEntry<T>(key: string): Promise<CacheEntry<T> | null> {
  const db = await getIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const result = req.result as CacheEntry<T> | undefined;
        resolve(result || null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

const pendingIdbWrites = new Map<string, CacheEntry>();
let idbWriteTimer: number | null = null;

function flushPendingIdbWrites(): void {
  idbWriteTimer = null;
  if (pendingIdbWrites.size === 0) return;
  const batch = Array.from(pendingIdbWrites.values());
  pendingIdbWrites.clear();

  void getIdb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      for (const entry of batch) {
        store.put({
          key: entry.key,
          ts: entry.ts,
          empty: entry.empty,
          data: sanitizeForCache(entry.data),
        });
      }
    } catch {
      // Ignore IDB write errors
    }
  });
}

function writeIdbEntry<T>(entry: CacheEntry<T>): Promise<void> {
  pendingIdbWrites.set(entry.key, entry);
  if (idbWriteTimer === null && typeof window !== 'undefined') {
    idbWriteTimer = window.setTimeout(flushPendingIdbWrites, 120);
  }
  return Promise.resolve();
}

/**
 * Read multiple cache entries in a single IndexedDB transaction and warm L1 memory cache.
 * Returns data regardless of TTL so callers can render cached state immediately (stale-while-revalidate).
 */
export async function readCachedBatch(
  keys: string[]
): Promise<Record<string, { data: unknown; empty: boolean; ts: number }>> {
  const result: Record<string, { data: unknown; empty: boolean; ts: number }> = {};
  const missingKeys: string[] = [];

  for (const key of keys) {
    const l1 = memoryCache.get(key);
    if (l1) {
      result[key] = { data: l1.data, empty: l1.empty, ts: l1.ts };
    } else {
      missingKeys.push(key);
    }
  }

  if (missingKeys.length === 0) return result;

  const db = await getIdb();
  if (!db) return result;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      for (const key of missingKeys) {
        const req = store.get(key);
        req.onsuccess = () => {
          const entry = req.result as CacheEntry | undefined;
          if (entry) {
            if (!memoryCache.has(key)) {
              memoryCache.set(key, entry);
            }
            result[key] = { data: entry.data, empty: entry.empty, ts: entry.ts };
          }
        };
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => resolve(result);
      tx.onabort = () => resolve(result);
    } catch {
      resolve(result);
    }
  });
}

/**
 * Update L1 memory and L2 IndexedDB cache with fresh data (e.g., from onSnapshot listeners)
 * without wiping existing cache entries.
 */
export function writeFsCache<T>(cacheKey: string, data: T): void {
  const empty = Array.isArray(data) ? data.length === 0 : data === null || data === undefined;
  const entry: CacheEntry<T> = {
    key: cacheKey,
    ts: Date.now(),
    empty,
    data,
  };
  memoryCache.set(cacheKey, entry);
  void writeIdbEntry(entry);
}

async function deleteIdbByPrefixes(prefixes: string[]): Promise<void> {
  const db = await getIdb();
  if (!db || prefixes.length === 0) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = (keysReq.result || []) as string[];
        for (const k of keys) {
          if (typeof k === 'string' && prefixes.some((p) => k.startsWith(p))) {
            store.delete(k);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function clearIdbAll(): Promise<void> {
  const db = await getIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

function isEntryFresh(entry: CacheEntry | null | undefined, ttlMs: number): boolean {
  if (!entry || ttlMs <= 0) return false;
  const age = Date.now() - entry.ts;
  return Number.isFinite(age) && age >= 0 && age < ttlMs;
}

function removeFromMemoryByPrefixes(prefixes: string[]): void {
  for (const key of Array.from(memoryCache.keys())) {
    if (prefixes.some((p) => key.startsWith(p))) {
      memoryCache.delete(key);
    }
  }
  for (const key of Array.from(inFlightQueries.keys())) {
    if (prefixes.some((p) => key.includes(p))) {
      inFlightQueries.delete(key);
    }
  }
}

export interface SmartReadOptions {
  ttlMs?: number;
  forceRefresh?: boolean;
}

/**
 * Two-tier cache-first collection/query reader (L1 memory + L2 IndexedDB).
 * Survives page reloads and new tabs without Firestore primary-lease contention,
 * and falls back gracefully to stale cached data if Firestore is offline or quota-limited.
 */
export async function getDocsSmart<T extends DocumentData = DocumentData>(
  q: Query<DocumentData>,
  cacheKey: string,
  options: SmartReadOptions = {}
): Promise<Array<T & { id: string }>> {
  const { ttlMs = FS_TTL_OPERATIONAL, forceRefresh = false } = options;

  let staleFallback: CacheEntry<Array<T & { id: string }>> | null = null;

  if (!forceRefresh && ttlMs > 0) {
    const l1 = memoryCache.get(cacheKey) as CacheEntry<Array<T & { id: string }>> | undefined;
    if (isEntryFresh(l1, ttlMs)) {
      return l1!.empty ? [] : l1!.data;
    }
    if (l1) staleFallback = l1;

    const l2 = await readIdbEntry<Array<T & { id: string }>>(cacheKey);
    if (l2) {
      if (!staleFallback) staleFallback = l2;
      if (isEntryFresh(l2, ttlMs)) {
        memoryCache.set(cacheKey, l2);
        return l2.empty ? [] : l2.data;
      }
    }
  }

  const flightKey = `docs:${cacheKey}:${forceRefresh ? 'force' : 'std'}`;
  const existing = inFlightQueries.get(flightKey);
  if (existing) {
    return existing as Promise<Array<T & { id: string }>>;
  }

  const promise = (async () => {
    try {
      const serverSnap = await getDocs(q);
      const items = serverSnap.docs.map((d) => ({ ...d.data(), id: d.id } as T & { id: string }));
      const entry: CacheEntry<Array<T & { id: string }>> = {
        key: cacheKey,
        ts: Date.now(),
        empty: serverSnap.empty,
        data: items,
      };
      memoryCache.set(cacheKey, entry);
      void writeIdbEntry(entry);
      return items;
    } catch (err) {
      if (staleFallback) {
        memoryCache.set(cacheKey, staleFallback);
        return staleFallback.empty ? [] : staleFallback.data;
      }
      const l2Emergency = await readIdbEntry<Array<T & { id: string }>>(cacheKey);
      if (l2Emergency) {
        memoryCache.set(cacheKey, l2Emergency);
        return l2Emergency.empty ? [] : l2Emergency.data;
      }
      try {
        const fallbackSnap = await getDocsFromCache(q);
        if (!fallbackSnap.empty) {
          return fallbackSnap.docs.map((d) => ({ ...d.data(), id: d.id } as T & { id: string }));
        }
      } catch {
        // Ignore secondary cache error
      }
      throw err;
    } finally {
      inFlightQueries.delete(flightKey);
    }
  })();

  inFlightQueries.set(flightKey, promise);
  return promise;
}

/**
 * Two-tier cache-first single-document reader (L1 memory + L2 IndexedDB).
 */
export async function getDocSmart<T extends DocumentData = DocumentData>(
  ref: DocumentReference<DocumentData>,
  cacheKey: string,
  options: SmartReadOptions = {}
): Promise<(T & { id: string }) | null> {
  const { ttlMs = FS_TTL_STATIC, forceRefresh = false } = options;

  let staleFallback: CacheEntry<(T & { id: string }) | null> | null = null;

  if (!forceRefresh && ttlMs > 0) {
    const l1 = memoryCache.get(cacheKey) as CacheEntry<(T & { id: string }) | null> | undefined;
    if (isEntryFresh(l1, ttlMs)) {
      return l1!.empty ? null : l1!.data;
    }
    if (l1) staleFallback = l1;

    const l2 = await readIdbEntry<(T & { id: string }) | null>(cacheKey);
    if (l2) {
      if (!staleFallback) staleFallback = l2;
      if (isEntryFresh(l2, ttlMs)) {
        memoryCache.set(cacheKey, l2);
        return l2.empty ? null : l2.data;
      }
    }
  }

  const flightKey = `doc:${cacheKey}:${forceRefresh ? 'force' : 'std'}`;
  const existing = inFlightQueries.get(flightKey);
  if (existing) {
    return existing as Promise<(T & { id: string }) | null>;
  }

  const promise = (async () => {
    try {
      const serverSnap = await getDoc(ref);
      const exists = serverSnap.exists();
      const item = exists ? ({ ...serverSnap.data(), id: serverSnap.id } as T & { id: string }) : null;
      const entry: CacheEntry<(T & { id: string }) | null> = {
        key: cacheKey,
        ts: Date.now(),
        empty: !exists,
        data: item,
      };
      memoryCache.set(cacheKey, entry);
      void writeIdbEntry(entry);
      return item;
    } catch (err) {
      if (staleFallback) {
        memoryCache.set(cacheKey, staleFallback);
        return staleFallback.empty ? null : staleFallback.data;
      }
      const l2Emergency = await readIdbEntry<(T & { id: string }) | null>(cacheKey);
      if (l2Emergency) {
        memoryCache.set(cacheKey, l2Emergency);
        return l2Emergency.empty ? null : l2Emergency.data;
      }
      try {
        const fallbackSnap = await getDocFromCache(ref);
        if (fallbackSnap.exists()) {
          return { ...fallbackSnap.data(), id: fallbackSnap.id } as T & { id: string };
        }
      } catch {
        // Ignore secondary cache error
      }
      throw err;
    } finally {
      inFlightQueries.delete(flightKey);
    }
  })();

  inFlightQueries.set(flightKey, promise);
  return promise;
}

/**
 * Invalidate one or more cache prefixes after a Firestore mutation across L1, L2 IndexedDB, and open tabs.
 */
export function invalidateFsCache(prefixes: string | string[]): void {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  removeFromMemoryByPrefixes(list);
  for (const key of Array.from(pendingIdbWrites.keys())) {
    if (list.some((p) => key.startsWith(p))) {
      pendingIdbWrites.delete(key);
    }
  }
  void deleteIdbByPrefixes(list);
  try {
    broadcastChannel?.postMessage({ type: 'invalidate', prefixes: list });
  } catch {
    // Ignore broadcast errors
  }
}

/**
 * Clear all Firestore caches (memory + IndexedDB + other tabs) to force a fresh sync on user request.
 */
export function clearAllFsCaches(): void {
  memoryCache.clear();
  inFlightQueries.clear();
  pendingIdbWrites.clear();
  if (idbWriteTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(idbWriteTimer);
    idbWriteTimer = null;
  }
  void clearIdbAll();
  try {
    broadcastChannel?.postMessage({ type: 'clear_all' });
  } catch {
    // Ignore broadcast errors
  }
}
