import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  UserAccount,
  ProjectInput,
  Printer,
  Filament,
  CompetitorItem,
  SavedQuote,
  PaymentTransaction,
  MercadoPagoConfig,
  InventoryProduct,
  StockMovement
} from '../types';
import {
  DEFAULT_PRINTERS,
  DEFAULT_FILAMENTS,
  INITIAL_PROJECT,
  DEFAULT_INVENTORY_PRODUCTS,
  DEFAULT_STOCK_MOVEMENTS
} from '../data/defaults';

import { configuredAdminEmail as MASTER_ADMIN_EMAIL } from '../lib/firebase';

export interface AuthIdentitySnapshot {
  uid: string;
  email?: string | null;
  emailVerified?: boolean;
}

export interface FirestoreOperationResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
  skipped?: boolean;
}

export interface UserCloudData {
  user: UserAccount | null;
  profile?: UserAccount | null;
  project: ProjectInput;
  printers: Printer[];
  filaments: Filament[];
  competitors: CompetitorItem[];
  savedQuotes: SavedQuote[];
  transactions: PaymentTransaction[];
  mpConfig?: MercadoPagoConfig;
  inventoryProducts?: InventoryProduct[];
  stockMovements?: StockMovement[];
  hadPermissionError?: boolean;
  errors?: string[];
}

// ----------------------------------------------------
// AUTH IDENTITY & ACCESS POLICY GUARDS
// ----------------------------------------------------
export function isMasterAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === MASTER_ADMIN_EMAIL);
}

export function isVerifiedMasterAdmin(identity: AuthIdentitySnapshot | null): boolean {
  return Boolean(identity?.uid && identity.emailVerified === true && isMasterAdminEmail(identity.email));
}

export function getAuthenticatedIdentity(): AuthIdentitySnapshot | null {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.uid) return null;
  return {
    uid: fbUser.uid,
    email: fbUser.email,
    emailVerified: Boolean(fbUser.emailVerified),
  };
}

export function canAccessUserPath(
  identity: AuthIdentitySnapshot | null,
  targetUserId: string,
  isAdminRole: boolean = false
): { allowed: boolean; code?: string; reason?: string } {
  if (!identity || !identity.uid) {
    return {
      allowed: false,
      code: 'auth/unauthenticated',
      reason: 'Usuário não autenticado no Firebase Auth.',
    };
  }
  const cleanTarget = String(targetUserId || '').trim();
  if (!cleanTarget) {
    return {
      allowed: false,
      code: 'invalid-argument',
      reason: 'ID de usuário inválido para operação no Firestore.',
    };
  }
  if (identity.uid === cleanTarget || isVerifiedMasterAdmin(identity) || isAdminRole) {
    return { allowed: true };
  }
  return {
    allowed: false,
    code: 'permission-denied',
    reason: 'Acesso negado: caminho pertence a outro usuário.',
  };
}

export function canWriteSystemConfig(
  identity: AuthIdentitySnapshot | null,
  isAdminRole: boolean = false
): { allowed: boolean; code?: string; reason?: string } {
  if (!identity || !identity.uid) {
    return {
      allowed: false,
      code: 'auth/unauthenticated',
      reason: 'Usuário não autenticado no Firebase Auth.',
    };
  }
  if (isVerifiedMasterAdmin(identity) || isAdminRole) {
    return { allowed: true };
  }
  return {
    allowed: false,
    code: 'permission-denied',
    reason: 'Apenas administradores autenticados e verificados podem acessar ou salvar configurações de sistema.',
  };
}

export function canReadSystemConfig(
  identity: AuthIdentitySnapshot | null,
  isAdminRole: boolean = false
): { allowed: boolean; code?: string; reason?: string } {
  return canWriteSystemConfig(identity, isAdminRole);
}

// ----------------------------------------------------
// PERMISSION DENIED TRACKING & HELPERS
// ----------------------------------------------------
let permissionDeniedListeners: Array<(denied: boolean, detail?: string) => void> = [];
let hasPermissionDeniedFlag = false;
let lastPermissionDetail: string | undefined;

export function onFirestorePermissionStatus(
  callback: (denied: boolean, detail?: string) => void
): () => void {
  permissionDeniedListeners.push(callback);
  callback(hasPermissionDeniedFlag, lastPermissionDetail);
  return () => {
    permissionDeniedListeners = permissionDeniedListeners.filter(cb => cb !== callback);
  };
}

export function resetPermissionDeniedStatus() {
  hasPermissionDeniedFlag = false;
  lastPermissionDetail = undefined;
  permissionDeniedListeners.forEach(cb => cb(false, undefined));
}

export function notifyPermissionDenied(detail?: string) {
  hasPermissionDeniedFlag = true;
  if (detail) {
    lastPermissionDetail = detail;
  }
  permissionDeniedListeners.forEach(cb => cb(true, lastPermissionDetail));
}

export function isPermissionDeniedError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

function handleFirestoreError(context: string, error: any): FirestoreOperationResult<never> {
  const code = String(error?.code || 'firestore-error');
  const message = String(error?.message || 'Erro desconhecido no Firestore');
  if (isPermissionDeniedError(error)) {
    notifyPermissionDenied(`Permissão negada em '${context}'.`);
    console.warn(`[Firestore] Permissão negada em '${context}':`, message);
    return {
      ok: false,
      code: 'permission-denied',
      error: `Permissão negada ao acessar '${context}' no Firestore.`,
    };
  }
  console.warn(`[Firestore] Falha em '${context}':`, message);
  return {
    ok: false,
    code,
    error: message,
  };
}

/**
 * Recursively strips `undefined` properties so Firestore SDK never throws
 * "Unsupported field value: undefined" during setDoc / batch.set.
 */
function cleanFirestoreData<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => cleanFirestoreData(item)) as unknown as T;
  }
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj as Record<string, any>)) {
    if (value !== undefined) {
      cleaned[key] = cleanFirestoreData(value);
    }
  }
  return cleaned as T;
}

/**
 * Strips plaintext password or transient secret fields before persisting a user profile.
 */
export function sanitizeUserProfileForStorage(user: UserAccount): Omit<UserAccount, 'password'> {
  const { password: _omittedPassword, ...safeUser } = user;
  return safeUser;
}

/**
 * Strips privileged role & subscription fields when a non-admin user updates their own profile,
 * matching firestore.rules protection against self-promotion and subscription tampering.
 */
export function stripProtectedProfileFields(
  user: Omit<UserAccount, 'password'>
): Partial<Omit<UserAccount, 'password'>> {
  const {
    role: _role,
    subscriptionStatus: _subscriptionStatus,
    subscriptionPlan: _subscriptionPlan,
    subscriptionEndsAt: _subscriptionEndsAt,
    trialEndsAt: _trialEndsAt,
    ...editableFields
  } = user;
  return editableFields;
}

// ----------------------------------------------------
// USER PROFILE CRUD
// ----------------------------------------------------
export async function fetchUserProfile(userId: string): Promise<UserAccount | null> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return null;

  try {
    const userDocRef = doc(db, 'users', userId);
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      const data = snap.data() as UserAccount;
      return sanitizeUserProfileForStorage(data);
    }
    return null;
  } catch (error) {
    handleFirestoreError('fetchUserProfile', error);
    return null;
  }
}

export async function saveUserProfile(
  user: UserAccount,
  options?: { isAdmin?: boolean }
): Promise<FirestoreOperationResult> {
  const identity = getAuthenticatedIdentity();
  const isValidatedAdmin = Boolean(options?.isAdmin || isVerifiedMasterAdmin(identity));
  const check = canAccessUserPath(identity, user.id, isValidatedAdmin);
  if (!check.allowed) {
    return {
      ok: false,
      skipped: true,
      code: check.code,
      error: check.reason,
    };
  }

  try {
    const userDocRef = doc(db, 'users', user.id);
    const safeProfile = sanitizeUserProfileForStorage(user);
    const payload = isValidatedAdmin ? safeProfile : stripProtectedProfileFields(safeProfile);
    await setDoc(
      userDocRef,
      cleanFirestoreData({
        ...payload,
        lastUpdated: new Date().toISOString(),
      }),
      { merge: true }
    );
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserProfile', error);
  }
}

// ----------------------------------------------------
// PROJECT / CALCULATOR ACTIVE STATE CRUD
// ----------------------------------------------------
export async function fetchUserProject(userId: string): Promise<ProjectInput | null> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return null;

  try {
    const projectRef = doc(db, 'users', userId, 'data', 'project');
    const snap = await getDoc(projectRef);
    if (snap.exists()) {
      return snap.data() as ProjectInput;
    }
    return null;
  } catch (error) {
    handleFirestoreError('fetchUserProject', error);
    return null;
  }
}

export async function saveUserProject(
  userId: string,
  project: ProjectInput
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const projectRef = doc(db, 'users', userId, 'data', 'project');
    await setDoc(
      projectRef,
      cleanFirestoreData({
        ...project,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserProject', error);
  }
}

// ----------------------------------------------------
// PRINTERS CRUD
// ----------------------------------------------------
export async function fetchUserPrinters(userId: string): Promise<Printer[]> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return [];

  try {
    const printersCol = collection(db, 'users', userId, 'printers');
    const snap = await getDocs(printersCol);
    if (snap.empty) {
      return [];
    }
    return snap.docs.map(d => d.data() as Printer);
  } catch (error) {
    handleFirestoreError('fetchUserPrinters', error);
    return [];
  }
}

export async function saveUserPrinter(
  userId: string,
  printer: Printer
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const printerRef = doc(db, 'users', userId, 'printers', printer.id);
    await setDoc(printerRef, cleanFirestoreData(printer), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserPrinter', error);
  }
}

export async function deleteUserPrinter(
  userId: string,
  printerId: string
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const printerRef = doc(db, 'users', userId, 'printers', printerId);
    await deleteDoc(printerRef);
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('deleteUserPrinter', error);
  }
}

export async function saveAllUserPrinters(
  userId: string,
  printers: Printer[]
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const batch = writeBatch(db);
    for (const printer of printers) {
      const pRef = doc(db, 'users', userId, 'printers', printer.id);
      batch.set(pRef, cleanFirestoreData(printer), { merge: true });
    }
    await batch.commit();
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveAllUserPrinters', error);
  }
}

// ----------------------------------------------------
// FILAMENTS CRUD
// ----------------------------------------------------
export async function fetchUserFilaments(userId: string): Promise<Filament[]> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return [];

  try {
    const filamentsCol = collection(db, 'users', userId, 'filaments');
    const snap = await getDocs(filamentsCol);
    if (snap.empty) {
      return [];
    }
    return snap.docs.map(d => d.data() as Filament);
  } catch (error) {
    handleFirestoreError('fetchUserFilaments', error);
    return [];
  }
}

export async function saveUserFilament(
  userId: string,
  filament: Filament
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const filamentRef = doc(db, 'users', userId, 'filaments', filament.id);
    await setDoc(filamentRef, cleanFirestoreData(filament), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserFilament', error);
  }
}

export async function deleteUserFilament(
  userId: string,
  filamentId: string
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const filamentRef = doc(db, 'users', userId, 'filaments', filamentId);
    await deleteDoc(filamentRef);
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('deleteUserFilament', error);
  }
}

export async function saveAllUserFilaments(
  userId: string,
  filaments: Filament[]
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const batch = writeBatch(db);
    for (const filament of filaments) {
      const fRef = doc(db, 'users', userId, 'filaments', filament.id);
      batch.set(fRef, cleanFirestoreData(filament), { merge: true });
    }
    await batch.commit();
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveAllUserFilaments', error);
  }
}

// ----------------------------------------------------
// COMPETITORS CRUD
// ----------------------------------------------------
export async function fetchUserCompetitors(userId: string): Promise<CompetitorItem[]> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return [];

  try {
    const competitorsCol = collection(db, 'users', userId, 'competitors');
    const snap = await getDocs(competitorsCol);
    if (snap.empty) {
      return [];
    }
    return snap.docs.map(d => d.data() as CompetitorItem);
  } catch (error) {
    handleFirestoreError('fetchUserCompetitors', error);
    return [];
  }
}

export async function saveUserCompetitor(
  userId: string,
  competitor: CompetitorItem
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const compRef = doc(db, 'users', userId, 'competitors', competitor.id);
    await setDoc(compRef, cleanFirestoreData(competitor), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserCompetitor', error);
  }
}

export async function deleteUserCompetitor(
  userId: string,
  competitorId: string
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const compRef = doc(db, 'users', userId, 'competitors', competitorId);
    await deleteDoc(compRef);
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('deleteUserCompetitor', error);
  }
}

// ----------------------------------------------------
// SAVED QUOTES CRUD
// ----------------------------------------------------
export async function fetchUserSavedQuotes(userId: string): Promise<SavedQuote[]> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return [];

  try {
    const quotesCol = collection(db, 'users', userId, 'quotes');
    const snap = await getDocs(quotesCol);
    if (snap.empty) {
      return [];
    }
    const quotes = snap.docs.map(d => d.data() as SavedQuote);
    return quotes.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error) {
    handleFirestoreError('fetchUserSavedQuotes', error);
    return [];
  }
}

export async function saveUserQuote(
  userId: string,
  quote: SavedQuote
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const quoteRef = doc(db, 'users', userId, 'quotes', quote.id);
    await setDoc(quoteRef, cleanFirestoreData(quote), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserQuote', error);
  }
}

export async function deleteUserQuote(
  userId: string,
  quoteId: string
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const quoteRef = doc(db, 'users', userId, 'quotes', quoteId);
    await deleteDoc(quoteRef);
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('deleteUserQuote', error);
  }
}

// ----------------------------------------------------
// TRANSACTIONS CRUD
// ----------------------------------------------------
export async function fetchUserTransactions(userId: string): Promise<PaymentTransaction[]> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return [];

  try {
    const txCol = collection(db, 'users', userId, 'transactions');
    const snap = await getDocs(txCol);
    if (snap.empty) {
      return [];
    }
    const txs = snap.docs.map(d => d.data() as PaymentTransaction);
    return txs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError('fetchUserTransactions', error);
    return [];
  }
}

export async function saveUserTransaction(
  userId: string,
  tx: PaymentTransaction,
  options?: { isAdmin?: boolean }
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId, options?.isAdmin);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const txRef = doc(db, 'users', userId, 'transactions', tx.id);
    await setDoc(txRef, cleanFirestoreData(tx), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserTransaction', error);
  }
}

// ----------------------------------------------------
// SYSTEM / MERCADO PAGO SETTINGS (ADMIN ONLY FOR WRITE)
// ----------------------------------------------------
export async function fetchSystemMpConfig(options?: { isAdmin?: boolean }): Promise<MercadoPagoConfig | null> {
  const check = canReadSystemConfig(getAuthenticatedIdentity(), options?.isAdmin);
  if (!check.allowed) return null;

  try {
    const ref = doc(db, 'system', 'mercadopago');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as MercadoPagoConfig;
    }
    return null;
  } catch (error) {
    handleFirestoreError('fetchSystemMpConfig', error);
    return null;
  }
}

export async function saveSystemMpConfig(
  config: MercadoPagoConfig,
  options?: { isAdmin?: boolean }
): Promise<FirestoreOperationResult> {
  const check = canWriteSystemConfig(getAuthenticatedIdentity(), options?.isAdmin);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const ref = doc(db, 'system', 'mercadopago');
    await setDoc(ref, cleanFirestoreData(config), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveSystemMpConfig', error);
  }
}

// ----------------------------------------------------
// INVENTORY PRODUCTS CRUD (MERCADO LIVRE ERP)
// ----------------------------------------------------
export async function fetchUserInventoryProducts(userId: string): Promise<InventoryProduct[]> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return [];

  try {
    const col = collection(db, 'users', userId, 'inventory_products');
    const snap = await getDocs(col);
    if (snap.empty) {
      return [];
    }
    return snap.docs.map(d => d.data() as InventoryProduct);
  } catch (error) {
    handleFirestoreError('fetchUserInventoryProducts', error);
    return [];
  }
}

export async function saveUserInventoryProduct(
  userId: string,
  product: InventoryProduct
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const ref = doc(db, 'users', userId, 'inventory_products', product.id);
    await setDoc(ref, cleanFirestoreData(product), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserInventoryProduct', error);
  }
}

export async function deleteUserInventoryProduct(
  userId: string,
  productId: string
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const ref = doc(db, 'users', userId, 'inventory_products', productId);
    await deleteDoc(ref);
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('deleteUserInventoryProduct', error);
  }
}

export async function saveAllUserInventoryProducts(
  userId: string,
  products: InventoryProduct[]
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const batch = writeBatch(db);
    for (const prod of products) {
      const ref = doc(db, 'users', userId, 'inventory_products', prod.id);
      batch.set(ref, cleanFirestoreData(prod), { merge: true });
    }
    await batch.commit();
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveAllUserInventoryProducts', error);
  }
}

// ----------------------------------------------------
// STOCK MOVEMENTS CRUD
// ----------------------------------------------------
export async function fetchUserStockMovements(userId: string): Promise<StockMovement[]> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) return [];

  try {
    const col = collection(db, 'users', userId, 'stock_movements');
    const snap = await getDocs(col);
    if (snap.empty) {
      return [];
    }
    return snap.docs.map(d => d.data() as StockMovement);
  } catch (error) {
    handleFirestoreError('fetchUserStockMovements', error);
    return [];
  }
}

export async function saveUserStockMovement(
  userId: string,
  movement: StockMovement
): Promise<FirestoreOperationResult> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return { ok: false, skipped: true, code: check.code, error: check.reason };
  }

  try {
    const ref = doc(db, 'users', userId, 'stock_movements', movement.id);
    await setDoc(ref, cleanFirestoreData(movement), { merge: true });
    return { ok: true };
  } catch (error) {
    return handleFirestoreError('saveUserStockMovement', error);
  }
}

// ----------------------------------------------------
// FULL USER CLOUD DATA HYDRATION (STRICTLY READ-ONLY)
// Never performs automatic writes or seeds default records on startup.
// ----------------------------------------------------
export async function loadUserCloudData(userId: string): Promise<UserCloudData> {
  const check = canAccessUserPath(getAuthenticatedIdentity(), userId);
  if (!check.allowed) {
    return {
      user: null,
      profile: null,
      project: INITIAL_PROJECT,
      printers: DEFAULT_PRINTERS,
      filaments: DEFAULT_FILAMENTS,
      competitors: [],
      savedQuotes: [],
      transactions: [],
      mpConfig: undefined,
      inventoryProducts: DEFAULT_INVENTORY_PRODUCTS,
      stockMovements: DEFAULT_STOCK_MOVEMENTS,
      hadPermissionError: check.code === 'permission-denied',
      errors: check.reason ? [check.reason] : [],
    };
  }

  resetPermissionDeniedStatus();
  const errors: string[] = [];

  const safeFetch = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err: any) {
      const res = handleFirestoreError(label, err);
      if (res.error) errors.push(res.error);
      return fallback;
    }
  };

  const identity = getAuthenticatedIdentity();
  const [
    userProfile,
    projectDoc,
    printersDocs,
    filamentsDocs,
    competitorsDocs,
    quotesDocs,
    txDocs,
    invDocs,
    movementsDocs,
  ] = await Promise.all([
    safeFetch('fetchUserProfile', () => fetchUserProfile(userId), null),
    safeFetch('fetchUserProject', () => fetchUserProject(userId), null),
    safeFetch('fetchUserPrinters', () => fetchUserPrinters(userId), []),
    safeFetch('fetchUserFilaments', () => fetchUserFilaments(userId), []),
    safeFetch('fetchUserCompetitors', () => fetchUserCompetitors(userId), []),
    safeFetch('fetchUserSavedQuotes', () => fetchUserSavedQuotes(userId), []),
    safeFetch('fetchUserTransactions', () => fetchUserTransactions(userId), []),
    safeFetch('fetchUserInventoryProducts', () => fetchUserInventoryProducts(userId), []),
    safeFetch('fetchUserStockMovements', () => fetchUserStockMovements(userId), []),
  ]);

  const isValidatedAdmin = Boolean(isVerifiedMasterAdmin(identity) || userProfile?.role === 'admin');
  const mpConfigDoc = isValidatedAdmin
    ? await safeFetch('fetchSystemMpConfig', () => fetchSystemMpConfig({ isAdmin: isValidatedAdmin }), null)
    : null;

  return {
    user: userProfile,
    profile: userProfile,
    project: projectDoc || INITIAL_PROJECT,
    printers: printersDocs.length > 0 ? printersDocs : DEFAULT_PRINTERS,
    filaments: filamentsDocs.length > 0 ? filamentsDocs : DEFAULT_FILAMENTS,
    competitors: competitorsDocs || [],
    savedQuotes: quotesDocs || [],
    transactions: txDocs || [],
    mpConfig: mpConfigDoc || undefined,
    inventoryProducts: invDocs.length > 0 ? invDocs : DEFAULT_INVENTORY_PRODUCTS,
    stockMovements: movementsDocs.length > 0 ? movementsDocs : DEFAULT_STOCK_MOVEMENTS,
    hadPermissionError: hasPermissionDeniedFlag,
    errors,
  };
}
