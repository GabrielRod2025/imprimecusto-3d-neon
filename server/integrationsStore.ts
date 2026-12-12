import fs from 'node:fs';
import path from 'node:path';
import { encryptToken, decryptTokenSafe } from './encryption.js';
import {
  IntegrationAccountInfo,
  MercadoLivreListing,
  MercadoPagoWebhookEvent,
  IntegrationStatusResponse,
  MercadoLivreConnectedAccount
} from '../src/types.js';

export interface IntegrationRecord {
  userId: string;
  accountId?: string;
  plataforma: 'mercadolivre' | 'mercadopago';
  accessTokenEncrypted: string;
  refreshTokenEncrypted?: string;
  expiraEm?: string; // ISO string
  status: 'conectado' | 'desconectado' | 'erro' | 'expirado';
  criadoEm: string;
  atualizadoEm: string;
  accountInfo?: IntegrationAccountInfo;
  syncData?: {
    lastSync?: string;
    itemCount?: number;
    items?: MercadoLivreListing[];
    webhookEvents?: MercadoPagoWebhookEvent[];
    lastError?: string;
  };
}

export interface RecordAuthInspection {
  effectiveStatus: 'conectado' | 'desconectado' | 'erro' | 'expirado';
  publicStatus: 'connected' | 'disconnected' | 'error' | 'expired';
  decryptionFailed: boolean;
  hasValidToken: boolean;
  reason?: string;
}

export interface ListingCountBreakdown {
  totalItemCount: number;
  activeItemCount: number;
  pausedItemCount: number;
  closedItemCount: number;
}

const NEON_PRIVATE_DATA_DIR = process.env.NEON_DATA_DIR
  ? path.resolve(process.env.NEON_DATA_DIR)
  : path.join(process.cwd(), '.neon-runtime-data');
const DATA_DIR = NEON_PRIVATE_DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'integrations_neon.json');

// In-memory store; isolated mode prevents any disk read/write during isolated tests
let isIsolatedMemoryMode = process.env.INTEGRATIONS_STORE_ISOLATED === '1';
let inMemoryStore: IntegrationRecord[] = [];

export function computeListingCounts(items?: MercadoLivreListing[]): ListingCountBreakdown {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      totalItemCount: 0,
      activeItemCount: 0,
      pausedItemCount: 0,
      closedItemCount: 0,
    };
  }
  let activeItemCount = 0;
  let pausedItemCount = 0;
  let closedItemCount = 0;
  for (const item of items) {
    if (!item) continue;
    if (item.status === 'active') activeItemCount++;
    else if (item.status === 'paused') pausedItemCount++;
    else if (item.status === 'closed') closedItemCount++;
  }
  return {
    totalItemCount: items.length,
    activeItemCount,
    pausedItemCount,
    closedItemCount,
  };
}

export function inspectRecordAuth(record?: IntegrationRecord): RecordAuthInspection {
  if (!record || record.status === 'desconectado') {
    return {
      effectiveStatus: 'desconectado',
      publicStatus: 'disconnected',
      decryptionFailed: false,
      hasValidToken: false,
      reason: 'Conta desconectada.',
    };
  }

  const accessCheck = record.accessTokenEncrypted
    ? decryptTokenSafe(record.accessTokenEncrypted)
    : { value: null, failed: false };
  const refreshCheck = record.refreshTokenEncrypted
    ? decryptTokenSafe(record.refreshTokenEncrypted)
    : { value: null, failed: false };

  const decryptionFailed = Boolean(
    (record.accessTokenEncrypted && accessCheck.failed) ||
      (!accessCheck.value && record.refreshTokenEncrypted && refreshCheck.failed)
  );

  // Sem chave válida para descriptografar o token: mostrar desconectado e preservar o registro intacto
  if (decryptionFailed) {
    return {
      effectiveStatus: 'desconectado',
      publicStatus: 'disconnected',
      decryptionFailed: true,
      hasValidToken: false,
      reason:
        'Chave de criptografia indisponível ou incompatível para descriptografar o token salvo. Reconecte a conta neste ambiente para sincronizar.',
    };
  }

  const hasValidToken = Boolean(accessCheck.value || refreshCheck.value);
  if (!hasValidToken) {
    return {
      effectiveStatus: 'desconectado',
      publicStatus: 'disconnected',
      decryptionFailed: false,
      hasValidToken: false,
      reason: 'Nenhuma credencial OAuth ativa encontrada para esta conta. Conecte via OAuth para sincronizar.',
    };
  }

  if (record.expiraEm && record.status === 'conectado') {
    const expiry = new Date(record.expiraEm).getTime();
    if (!Number.isNaN(expiry) && Date.now() >= expiry && !refreshCheck.value) {
      return {
        effectiveStatus: 'expirado',
        publicStatus: 'expired',
        decryptionFailed: false,
        hasValidToken: false,
        reason: 'Token de acesso expirado. Necessário renovar ou reconectar.',
      };
    }
  }

  if (record.status === 'expirado') {
    return {
      effectiveStatus: 'expirado',
      publicStatus: 'expired',
      decryptionFailed: false,
      hasValidToken,
      reason: record.syncData?.lastError || 'Token de acesso expirado.',
    };
  }

  if (record.status === 'erro') {
    return {
      effectiveStatus: 'erro',
      publicStatus: 'error',
      decryptionFailed: false,
      hasValidToken,
      reason: record.syncData?.lastError || 'Erro de sincronização com a API.',
    };
  }

  return {
    effectiveStatus: 'conectado',
    publicStatus: 'connected',
    decryptionFailed: false,
    hasValidToken: true,
  };
}

/**
 * Read-only initialization on startup:
 * - Never recreates default stores automatically
 * - Never embeds credentials
 * - Never rewrites, purges, or overwrites existing data/integrations_database.json on load
 */
function loadStoreReadOnly() {
  if (isIsolatedMemoryMode) {
    inMemoryStore = [];
    return;
  }
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      inMemoryStore = Array.isArray(parsed) ? parsed : [];
    } else {
      inMemoryStore = [];
    }
  } catch (err) {
    console.warn('[Store] Unable to read integrations database (preserving disk file intact):', err);
    inMemoryStore = [];
  }
}

function saveToDisk() {
  if (isIsolatedMemoryMode) {
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(inMemoryStore, null, 2), 'utf-8');
  } catch (err) {
    console.error('[Store] Error saving integrations to disk:', err);
  }
}

// Read-only initialize on module load
loadStoreReadOnly();

export const IntegrationsStore = {
  getStorageFilePath(): string {
    return DB_FILE;
  },

  /**
   * Isolated in-memory mode for regression tests — never reads or writes data/*.json on disk.
   */
  enableIsolatedMemoryMode(initialRecords: IntegrationRecord[] = []): void {
    isIsolatedMemoryMode = true;
    inMemoryStore = initialRecords.map(r => JSON.parse(JSON.stringify(r)));
  },

  inspectRecordAuth,

  getAllMercadoLivreAccounts(userId?: string, options?: { includeDisconnected?: boolean }): IntegrationRecord[] {
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) {
      return [];
    }
    const includeDisconnected = options?.includeDisconnected ?? true;
    return inMemoryStore.filter(r => {
      if (r.plataforma !== 'mercadolivre') return false;
      if (r.userId !== cleanUserId) return false;
      if (!includeDisconnected && r.status === 'desconectado') return false;
      return true;
    });
  },

  toConnectedAccountsList(userId?: string): MercadoLivreConnectedAccount[] {
    const records = this.getAllMercadoLivreAccounts(userId, { includeDisconnected: true });
    return records.map((r, idx) => {
      const accId = String(r.accountId || r.accountInfo?.id || `ml-acc-${idx + 1}`);
      const authInspection = inspectRecordAuth(r);
      const counts = computeListingCounts(r.syncData?.items);

      return {
        accountId: accId,
        nickname: r.accountInfo?.nickname || `Loja ML #${accId}`,
        email: r.accountInfo?.email,
        companyName: r.accountInfo?.companyName,
        cnpj: r.accountInfo?.cnpj,
        city: r.accountInfo?.city,
        state: r.accountInfo?.state,
        siteId: r.accountInfo?.siteId || 'MLB',
        status: authInspection.publicStatus,
        connectedAt: r.criadoEm,
        lastSync: r.syncData?.lastSync || r.atualizadoEm,
        expiresAt: r.expiraEm,
        itemCount: counts.totalItemCount,
        totalItemCount: counts.totalItemCount,
        activeItemCount: counts.activeItemCount,
        pausedItemCount: counts.pausedItemCount,
        closedItemCount: counts.closedItemCount,
        authError: authInspection.publicStatus !== 'connected' ? authInspection.reason : undefined,
        reputationBadge: r.accountInfo?.reputationBadge,
        reputationLevel: r.accountInfo?.reputationLevel,
        completedSales: r.accountInfo?.completedSales,
        claimsRate: r.accountInfo?.claimsRate,
        delayedRate: r.accountInfo?.delayedRate,
        cancellationsRate: r.accountInfo?.cancellationsRate,
        cancellationsValue: r.accountInfo?.cancellationsValue,
        canceledTransactions: r.accountInfo?.canceledTransactions,
        cancellationsLimitPercent: r.accountInfo?.cancellationsLimitPercent,
        isDefault: idx === 0,
      };
    });
  },

  get(userId: string, plataforma: 'mercadolivre' | 'mercadopago', accountId?: string): IntegrationRecord | undefined {
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) return undefined;

    if (plataforma === 'mercadolivre') {
      const userMl = this.getAllMercadoLivreAccounts(cleanUserId, { includeDisconnected: true });
      if (accountId !== undefined && accountId !== '') {
        // Strict store & owner isolation: never silently fall back to another store or another user
        return userMl.find(r => String(r.accountId || r.accountInfo?.id) === String(accountId));
      }
      const connectedMatch = userMl.find(r => inspectRecordAuth(r).publicStatus === 'connected');
      return connectedMatch || userMl[0];
    }

    return inMemoryStore.find(r => r.userId === cleanUserId && r.plataforma === plataforma);
  },

  getAllForUser(userId: string, accountId?: string): { mercadolivre?: IntegrationRecord; mercadopago?: IntegrationRecord } {
    return {
      mercadolivre: this.get(userId, 'mercadolivre', accountId),
      mercadopago: this.get(userId, 'mercadopago'),
    };
  },

  save(record: {
    userId: string;
    accountId?: string;
    plataforma: 'mercadolivre' | 'mercadopago';
    accessToken: string;
    refreshToken?: string;
    expiresInSeconds?: number;
    accountInfo?: IntegrationAccountInfo;
    status?: 'conectado' | 'desconectado' | 'erro' | 'expirado';
    items?: MercadoLivreListing[];
    error?: string;
  }): IntegrationRecord {
    const now = new Date().toISOString();
    const expiraEm = record.expiresInSeconds
      ? new Date(Date.now() + record.expiresInSeconds * 1000).toISOString()
      : undefined;

    const targetAccountId = record.accountId || (record.accountInfo?.id ? String(record.accountInfo.id) : undefined);

    let existingIndex = -1;
    if (record.plataforma === 'mercadolivre' && targetAccountId) {
      existingIndex = inMemoryStore.findIndex(
        r =>
          r.userId === record.userId &&
          r.plataforma === 'mercadolivre' &&
          String(r.accountId || r.accountInfo?.id) === String(targetAccountId)
      );
    } else {
      existingIndex = inMemoryStore.findIndex(
        r => r.userId === record.userId && r.plataforma === record.plataforma
      );
    }

    const accessTokenEncrypted = record.accessToken ? encryptToken(record.accessToken) : '';
    const refreshTokenEncrypted = record.refreshToken ? encryptToken(record.refreshToken) : undefined;

    const existing = existingIndex >= 0 ? inMemoryStore[existingIndex] : null;
    const finalItems = record.items || existing?.syncData?.items || [];

    const updatedRecord: IntegrationRecord = {
      userId: record.userId,
      accountId: targetAccountId || existing?.accountId,
      plataforma: record.plataforma,
      accessTokenEncrypted: accessTokenEncrypted || (existing ? existing.accessTokenEncrypted : ''),
      refreshTokenEncrypted: refreshTokenEncrypted || (existing ? existing.refreshTokenEncrypted : undefined),
      expiraEm: expiraEm || (existing ? existing.expiraEm : undefined),
      status: record.status || 'conectado',
      criadoEm: existing ? existing.criadoEm : now,
      atualizadoEm: now,
      accountInfo: record.accountInfo
        ? { ...(existing?.accountInfo || {}), ...record.accountInfo }
        : existing?.accountInfo,
      syncData: {
        lastSync: now,
        itemCount: finalItems.length,
        items: finalItems,
        webhookEvents: existing?.syncData?.webhookEvents || [],
        lastError: record.error || undefined,
      },
    };

    if (existingIndex >= 0) {
      inMemoryStore[existingIndex] = updatedRecord;
    } else {
      inMemoryStore.push(updatedRecord);
    }

    saveToDisk();
    return updatedRecord;
  },

  updateSyncData(
    userId: string,
    plataforma: 'mercadolivre' | 'mercadopago',
    syncDataUpdates: {
      items?: MercadoLivreListing[];
      lastError?: string;
      status?: 'conectado' | 'desconectado' | 'erro' | 'expirado';
    },
    accountId?: string
  ): IntegrationRecord | undefined {
    const record = this.get(userId, plataforma, accountId);
    if (!record) return undefined;

    record.atualizadoEm = new Date().toISOString();
    if (!record.syncData) {
      record.syncData = {};
    }
    record.syncData.lastSync = new Date().toISOString();

    if (syncDataUpdates.items) {
      record.syncData.items = syncDataUpdates.items;
      record.syncData.itemCount = syncDataUpdates.items.length;
    }
    if (syncDataUpdates.lastError !== undefined) {
      record.syncData.lastError = syncDataUpdates.lastError;
    }
    if (syncDataUpdates.status) {
      record.status = syncDataUpdates.status;
    }

    saveToDisk();
    return record;
  },

  disconnect(userId: string, plataforma: 'mercadolivre' | 'mercadopago', accountId?: string): boolean {
    let index = -1;
    if (plataforma === 'mercadolivre' && accountId) {
      index = inMemoryStore.findIndex(
        r =>
          r.userId === userId &&
          r.plataforma === 'mercadolivre' &&
          String(r.accountId || r.accountInfo?.id) === String(accountId)
      );
    } else {
      index = inMemoryStore.findIndex(r => r.userId === userId && r.plataforma === plataforma);
    }

    if (index >= 0) {
      inMemoryStore[index].status = 'desconectado';
      inMemoryStore[index].accessTokenEncrypted = '';
      inMemoryStore[index].refreshTokenEncrypted = undefined;
      inMemoryStore[index].expiraEm = undefined;
      inMemoryStore[index].atualizadoEm = new Date().toISOString();
      if (inMemoryStore[index].syncData) {
        inMemoryStore[index].syncData.lastError = undefined;
      }
      saveToDisk();
      return true;
    }
    return false;
  },

  getDecryptedTokens(userId: string, plataforma: 'mercadolivre' | 'mercadopago', accountId?: string): {
    accessToken: string | null;
    refreshToken: string | null;
    decryptionFailed: boolean;
  } {
    const record = this.get(userId, plataforma, accountId);
    if (!record) return { accessToken: null, refreshToken: null, decryptionFailed: false };

    const accessRes = record.accessTokenEncrypted
      ? decryptTokenSafe(record.accessTokenEncrypted)
      : { value: null, failed: false };
    const refreshRes = record.refreshTokenEncrypted
      ? decryptTokenSafe(record.refreshTokenEncrypted)
      : { value: null, failed: false };

    return {
      accessToken: accessRes.value,
      refreshToken: refreshRes.value,
      decryptionFailed: Boolean(accessRes.failed || refreshRes.failed),
    };
  },

  addWebhookEvent(userId: string, event: MercadoPagoWebhookEvent): void {
    let record = this.get(userId, 'mercadopago');
    if (!record) {
      record = this.save({
        userId,
        plataforma: 'mercadopago',
        accessToken: '',
        status: 'desconectado',
        accountInfo: { nickname: 'Mercado Pago Webhook' },
      });
    }

    if (!record.syncData) {
      record.syncData = { webhookEvents: [] };
    }
    if (!record.syncData.webhookEvents) {
      record.syncData.webhookEvents = [];
    }

    record.syncData.webhookEvents.unshift(event);
    if (record.syncData.webhookEvents.length > 50) {
      record.syncData.webhookEvents.pop();
    }
    record.syncData.lastSync = new Date().toISOString();
    record.atualizadoEm = new Date().toISOString();

    saveToDisk();
  },

  toPublicStatus(
    record?: IntegrationRecord,
    isEnvConfigured = false,
    fallbackPlatform: 'mercadolivre' | 'mercadopago' = 'mercadolivre',
    ownerUserId?: string
  ): IntegrationStatusResponse {
    const resolvedOwnerId = record?.userId || ownerUserId;
    const connectedAccounts =
      fallbackPlatform === 'mercadolivre' || record?.plataforma === 'mercadolivre'
        ? this.toConnectedAccountsList(resolvedOwnerId)
        : undefined;

    if (!record) {
      return {
        platform: fallbackPlatform,
        status: 'disconnected',
        isConfiguredInEnv: isEnvConfigured,
        connectedAccounts,
        itemCount: 0,
        activeItemCount: 0,
        pausedItemCount: 0,
        totalItemCount: 0,
      };
    }

    const authInspection = inspectRecordAuth(record);
    const counts = computeListingCounts(record.syncData?.items);

    if (authInspection.publicStatus === 'disconnected') {
      return {
        platform: record.plataforma,
        status: 'disconnected',
        connectedAt: record.criadoEm,
        lastSync: record.syncData?.lastSync,
        account: record.accountInfo,
        errorMessage: authInspection.reason || record.syncData?.lastError,
        itemCount: counts.totalItemCount,
        totalItemCount: counts.totalItemCount,
        activeItemCount: counts.activeItemCount,
        pausedItemCount: counts.pausedItemCount,
        hasRefreshToken: false,
        isConfiguredInEnv: isEnvConfigured,
        connectedAccounts,
        activeAccountId: String(record.accountId || record.accountInfo?.id || ''),
      };
    }

    return {
      platform: record.plataforma,
      status: authInspection.publicStatus,
      connectedAt: record.criadoEm,
      lastSync: record.syncData?.lastSync,
      expiresAt: record.expiraEm,
      account: record.accountInfo,
      errorMessage: authInspection.reason || record.syncData?.lastError,
      itemCount: counts.totalItemCount,
      totalItemCount: counts.totalItemCount,
      activeItemCount: counts.activeItemCount,
      pausedItemCount: counts.pausedItemCount,
      hasRefreshToken: Boolean(record.refreshTokenEncrypted && !authInspection.decryptionFailed),
      isConfiguredInEnv: isEnvConfigured,
      connectedAccounts,
      activeAccountId: String(record.accountId || record.accountInfo?.id || ''),
    };
  },
};
