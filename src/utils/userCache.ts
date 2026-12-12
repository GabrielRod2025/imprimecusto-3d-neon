import { UserAccount } from '../types';

export type UserCacheSlice =
  | 'project'
  | 'printers'
  | 'filaments'
  | 'competitors'
  | 'saved_quotes'
  | 'inventory_products'
  | 'stock_movements'
  | 'transactions';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const CACHE_PREFIX = 'imprimecusto_uid_v2';

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

/**
 * Builds a strictly UID-scoped cache key so different accounts never share or leak local cache.
 * Returns null if uid is empty/invalid.
 */
export function getUserScopedCacheKey(uid: string | null | undefined, slice: UserCacheSlice): string | null {
  const cleanUid = typeof uid === 'string' ? uid.trim() : '';
  if (!cleanUid) return null;
  return `${CACHE_PREFIX}:${encodeURIComponent(cleanUid)}:${slice}`;
}

export function readUserScopedCache<T>(
  uid: string | null | undefined,
  slice: UserCacheSlice,
  fallback: T,
  storage: StorageLike | null = getDefaultStorage()
): T {
  const key = getUserScopedCacheKey(uid, slice);
  if (!key || !storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeUserScopedCache<T>(
  uid: string | null | undefined,
  slice: UserCacheSlice,
  value: T,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const key = getUserScopedCacheKey(uid, slice);
  if (!key || !storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clearUserScopedCache(
  uid: string | null | undefined,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  const slices: UserCacheSlice[] = [
    'project',
    'printers',
    'filaments',
    'competitors',
    'saved_quotes',
    'inventory_products',
    'stock_movements',
    'transactions',
  ];
  for (const slice of slices) {
    const key = getUserScopedCacheKey(uid, slice);
    if (key) {
      try {
        storage.removeItem(key);
      } catch {
        // ignore
      }
    }
  }
}

export interface FirebaseIdentityMinimal {
  uid: string;
  email?: string | null;
  emailVerified?: boolean;
  displayName?: string | null;
  photoURL?: string | null;
  creationTime?: string | null;
}

/**
 * Builds a safe authenticated UserAccount directly from Firebase Auth identity when Firestore
 * profile loading is unavailable or fails.
 * Guarantees ZERO extra privileges: regular users stay role='user' and subscriptionStatus='trial'
 * (which opens the Calculator while keeping PRO/Admin features strictly locked).
 */
export function buildResilientAccountFromFirebaseAuth(
  fbUser: FirebaseIdentityMinimal,
  isVerifiedMasterAdmin: boolean
): UserAccount {
  const cleanEmail = (fbUser.email || '').trim().toLowerCase();
  return {
    id: fbUser.uid,
    name: fbUser.displayName || cleanEmail.split('@')[0] || 'Usuário 3D',
    email: cleanEmail,
    avatarUrl: fbUser.photoURL || undefined,
    createdAt: fbUser.creationTime || new Date().toISOString(),
    lastLogin: new Date().toISOString(),
    subscriptionStatus: isVerifiedMasterAdmin ? 'active' : 'trial',
    subscriptionPlan: isVerifiedMasterAdmin ? 'annual' : undefined,
    role: isVerifiedMasterAdmin ? 'admin' : 'user',
    trialEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  };
}
