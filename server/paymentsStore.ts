import fs from 'node:fs';
import path from 'node:path';
import { PaymentOrder } from '../src/types.js';

export type { PaymentOrder };

const NEON_PRIVATE_DATA_DIR = process.env.NEON_DATA_DIR
  ? path.resolve(process.env.NEON_DATA_DIR)
  : path.join(process.cwd(), '.neon-runtime-data');
const DATA_DIR = NEON_PRIVATE_DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'payments_neon.json');

let isIsolatedMemoryMode =
  process.env.PAYMENTS_STORE_ISOLATED === '1' || process.env.INTEGRATIONS_STORE_ISOLATED === '1';
let inMemoryPayments: PaymentOrder[] = [];

/**
 * Read-only initialization on startup from this Neon copy's private directory.
 * Never reads or writes legacy Remix data/payments_database.json files.
 */
function loadPaymentsReadOnly() {
  if (isIsolatedMemoryMode) {
    inMemoryPayments = [];
    return;
  }
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      inMemoryPayments = Array.isArray(parsed) ? parsed : [];
    } else {
      inMemoryPayments = [];
    }
  } catch {
    console.warn('[PaymentsStore] Falha ao ler banco privado de pagamentos; iniciando vazio sem sobrescrever disco.');
    inMemoryPayments = [];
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
    fs.writeFileSync(DB_FILE, JSON.stringify(inMemoryPayments, null, 2), 'utf-8');
  } catch (err) {
    console.error('[PaymentsStore] Erro ao salvar pagamentos no armazenamento privado:', err);
  }
}

loadPaymentsReadOnly();

export const PaymentsStore = {
  getStorageFilePath(): string {
    return DB_FILE;
  },

  /**
   * Isolated in-memory mode for regression tests — never touches disk.
   */
  enableIsolatedMemoryMode(initialOrders: PaymentOrder[] = []): void {
    isIsolatedMemoryMode = true;
    inMemoryPayments = initialOrders.map(o => JSON.parse(JSON.stringify(o)));
  },

  createOrder(order: Omit<PaymentOrder, 'createdAt' | 'updatedAt'>): PaymentOrder {
    const now = new Date().toISOString();
    const newOrder: PaymentOrder = {
      ...order,
      createdAt: now,
      updatedAt: now,
    };
    inMemoryPayments.push(newOrder);
    saveToDisk();
    return newOrder;
  },

  getById(id: string): PaymentOrder | undefined {
    return inMemoryPayments.find(p => p.id === id);
  },

  getByMpPaymentId(mpPaymentId: string): PaymentOrder | undefined {
    return inMemoryPayments.find(p => p.mercadoPagoPaymentId === String(mpPaymentId));
  },

  getByUserId(userId: string): PaymentOrder[] {
    return inMemoryPayments
      .filter(p => p.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  updateStatus(
    idOrMpId: string,
    status: PaymentOrder['status'],
    extra?: Partial<Pick<PaymentOrder, 'approvedAt' | 'failureReason' | 'mercadoPagoPaymentId'>>
  ): PaymentOrder | null {
    const idx = inMemoryPayments.findIndex(
      p => p.id === idOrMpId || p.mercadoPagoPaymentId === String(idOrMpId)
    );
    if (idx === -1) return null;

    inMemoryPayments[idx].status = status;
    if (extra?.mercadoPagoPaymentId) {
      inMemoryPayments[idx].mercadoPagoPaymentId = String(extra.mercadoPagoPaymentId);
    }
    if (extra?.approvedAt) {
      inMemoryPayments[idx].approvedAt = extra.approvedAt;
    }
    if (extra?.failureReason) {
      inMemoryPayments[idx].failureReason = extra.failureReason;
    }
    inMemoryPayments[idx].updatedAt = new Date().toISOString();
    saveToDisk();
    return inMemoryPayments[idx];
  },

  getAll(): PaymentOrder[] {
    return [...inMemoryPayments];
  },
};
