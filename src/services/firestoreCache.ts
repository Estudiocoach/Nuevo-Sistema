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
export const FS_TTL_OPERATIONAL = 60 * 60 * 1000; // 60 minutes for operational collections (invalidated immediately on local writes)
export const FS_TTL_MEDIUM = 30 * 60 * 1000; // 30 minutes for campaigns/shared feeds
export const FS_TTL_SHORT = 15 * 60 * 1000; // 15 minutes for logs & user self-profile

const TTL_PREFIX = 'fs_ttl_';
const EMPTY_PREFIX = 'fs_empty_';

const inFlightQueries = new Map<string, Promise<unknown>>();

function isCacheFresh(cacheKey: string, ttlMs: number): boolean {
  if (typeof window === 'undefined' || ttlMs <= 0) return false;
  try {
    const rawTs = localStorage.getItem(TTL_PREFIX + cacheKey);
    if (!rawTs) return false;
    const age = Date.now() - Number(rawTs);
    return Number.isFinite(age) && age >= 0 && age < ttlMs;
  } catch {
    return false;
  }
}

function markCacheMeta(cacheKey: string, isEmpty: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TTL_PREFIX + cacheKey, String(Date.now()));
    if (isEmpty) {
      localStorage.setItem(EMPTY_PREFIX + cacheKey, '1');
    } else {
      localStorage.removeItem(EMPTY_PREFIX + cacheKey);
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function isMarkedEmpty(cacheKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(EMPTY_PREFIX + cacheKey) === '1';
  } catch {
    return false;
  }
}

export interface SmartReadOptions {
  ttlMs?: number;
  forceRefresh?: boolean;
}

/**
 * Cache-first collection/query reader using Firestore's IndexedDB persistentLocalCache
 * paired with localStorage TTL tracking and single-flight Promise deduplication.
 * Avoids repeated server reads on browser reloads and tab switches.
 */
export async function getDocsSmart<T extends DocumentData = DocumentData>(
  q: Query<DocumentData>,
  cacheKey: string,
  options: SmartReadOptions = {}
): Promise<Array<T & { id: string }>> {
  const { ttlMs = FS_TTL_OPERATIONAL, forceRefresh = false } = options;

  if (!forceRefresh && isCacheFresh(cacheKey, ttlMs)) {
    if (isMarkedEmpty(cacheKey)) {
      return [];
    }
    try {
      const cachedSnap = await getDocsFromCache(q);
      if (!cachedSnap.empty) {
        return cachedSnap.docs.map((d) => ({ ...d.data(), id: d.id } as T & { id: string }));
      }
    } catch {
      // Cache miss in IndexedDB -> fall through to deduplicated server read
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
      markCacheMeta(cacheKey, serverSnap.empty);
      return items;
    } catch (err) {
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
 * Cache-first single-document reader using Firestore's IndexedDB cache + TTL + single-flight dedupe.
 */
export async function getDocSmart<T extends DocumentData = DocumentData>(
  ref: DocumentReference<DocumentData>,
  cacheKey: string,
  options: SmartReadOptions = {}
): Promise<(T & { id: string }) | null> {
  const { ttlMs = FS_TTL_STATIC, forceRefresh = false } = options;

  if (!forceRefresh && isCacheFresh(cacheKey, ttlMs)) {
    if (isMarkedEmpty(cacheKey)) {
      return null;
    }
    try {
      const cachedSnap = await getDocFromCache(ref);
      if (cachedSnap.exists()) {
        return { ...cachedSnap.data(), id: cachedSnap.id } as T & { id: string };
      }
    } catch {
      // Cache miss -> fall through to server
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
      markCacheMeta(cacheKey, !exists);
      return exists ? ({ ...serverSnap.data(), id: serverSnap.id } as T & { id: string }) : null;
    } catch (err) {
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
 * Invalidate one or more cache prefixes after a Firestore mutation so the next load refreshes from server.
 */
export function invalidateFsCache(prefixes: string | string[]): void {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  if (typeof window !== 'undefined') {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        for (const p of list) {
          if (key.startsWith(TTL_PREFIX + p) || key.startsWith(EMPTY_PREFIX + p)) {
            keysToRemove.push(key);
            break;
          }
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
  }

  for (const key of Array.from(inFlightQueries.keys())) {
    if (list.some((p) => key.includes(p))) {
      inFlightQueries.delete(key);
    }
  }
}

/**
 * Clear all Firestore TTL metadata to force a full fresh sync on user request.
 */
export function clearAllFsCaches(): void {
  if (typeof window !== 'undefined') {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith(TTL_PREFIX) || key.startsWith(EMPTY_PREFIX))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore
    }
  }
  inFlightQueries.clear();
}
