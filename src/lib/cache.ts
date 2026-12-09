// Lightweight in-memory Stale-While-Revalidate cache for instant tab switches
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const store = new Map<string, CacheEntry<any>>();

export function getCached<T>(key: string, maxAgeMs = 60_000): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > maxAgeMs) {
    return entry.data; // Return stale data; caller can revalidate in background
  }
  return entry.data;
}

export function isCacheFresh(key: string, maxAgeMs = 60_000): boolean {
  const entry = store.get(key);
  if (!entry) return false;
  return Date.now() - entry.timestamp <= maxAgeMs;
}

export function setCache<T>(key: string, data: T): void {
  store.set(key, { data, timestamp: Date.now() });
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
