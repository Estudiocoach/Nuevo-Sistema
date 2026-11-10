/**
 * Unified MySQL Data Service
 * Provides REST API calls to /api/mysql/* to completely decouple the app from Firebase Firestore.
 */

export async function fetchCollectionFromMySQL<T = any>(collectionName: string): Promise<T[]> {
  try {
    const res = await fetch(`/api/mysql/${collectionName}`);
    if (!res.ok) {
      console.warn(`MySQL fetch failed for ${collectionName}: ${res.statusText}`);
      return [];
    }
    const data = await res.json();
    return data.documents || [];
  } catch (err) {
    console.error(`Error fetching collection ${collectionName} from MySQL:`, err);
    return [];
  }
}

export async function saveDocToMySQL(collectionName: string, docId: string, data: any): Promise<boolean> {
  try {
    const res = await fetch(`/api/mysql/${collectionName}/${encodeURIComponent(docId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch (err) {
    console.error(`Error saving doc ${docId} to MySQL collection ${collectionName}:`, err);
    return false;
  }
}

export async function deleteDocFromMySQL(collectionName: string, docId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/mysql/${collectionName}/${encodeURIComponent(docId)}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch (err) {
    console.error(`Error deleting doc ${docId} from MySQL collection ${collectionName}:`, err);
    return false;
  }
}

export async function checkMySQLHealth(): Promise<boolean> {
  try {
    const res = await fetch("/api/mysql/health");
    if (!res.ok) return false;
    const data = await res.json();
    return data.status === "connected";
  } catch {
    return false;
  }
}
