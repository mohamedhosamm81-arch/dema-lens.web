interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const revokedUsers = new Map<string, number>(); // userId -> revokedAt ms timestamp

export function getCached<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs: number): T {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function invalidateCache(prefix: string): void {
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) {
      store.delete(k);
    }
  }
}

export function markUserRevoked(userId: string): void {
  revokedUsers.set(userId, Date.now());
}

export function clearUserRevocation(userId: string): void {
  revokedUsers.delete(userId);
}

export function isTokenIssuedBeforeRevocation(userId: string, issuedAtMs: number): boolean {
  const revokedAt = revokedUsers.get(userId);
  if (!revokedAt) return false;
  return issuedAtMs <= revokedAt;
}
