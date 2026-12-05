import { getSqliteDb } from './db';
import type { ClientPaymentPayload, SupportedBank, SupportedPaymentType } from './midtransServer';
import type { ShopItemType } from './shopCatalog';

export interface WalletRecord {
  uid: string;
  neo: number;
  gems: number;
  updated_at: string;
}

export interface ShopOrderRecord {
  order_id: string;
  uid: string;
  package_id: string;
  item_type: ShopItemType;
  amount: number;
  bonus: number;
  gross_amount: number;
  payment_type: SupportedPaymentType;
  bank: SupportedBank | null;
  status: string;
  credited: number;
  payment_payload: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

let schemaInitialized = false;

export function ensureShopSchema(): void {
  const db = getSqliteDb();
  if (schemaInitialized) return;

  db.exec(`
    CREATE TABLE IF NOT EXISTS wallets (
      uid TEXT PRIMARY KEY,
      neo INTEGER NOT NULL DEFAULT 0,
      gems INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      order_id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      package_id TEXT NOT NULL,
      item_type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      bonus INTEGER NOT NULL DEFAULT 0,
      gross_amount INTEGER NOT NULL,
      payment_type TEXT NOT NULL,
      bank TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      credited INTEGER NOT NULL DEFAULT 0,
      payment_payload TEXT,
      expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_orders_uid_status ON orders (uid, status);
    CREATE INDEX IF NOT EXISTS idx_orders_uid_created ON orders (uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS wallet_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL,
      order_id TEXT NOT NULL UNIQUE,
      item_type TEXT NOT NULL,
      delta INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_wallet_ledger_uid ON wallet_ledger (uid, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_entitlements (
      uid TEXT NOT NULL,
      item_id TEXT NOT NULL,
      order_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT,
      PRIMARY KEY (uid, item_id)
    );

    CREATE TABLE IF NOT EXISTS payment_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      order_id TEXT,
      uid TEXT,
      detail TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pending_neo_credits (
      claim_id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      save_id TEXT,
      amount INTEGER NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      applied_at TEXT
    );
  `);

  schemaInitialized = true;
}

export function getActiveEntitlementsForUser(uid: string): string[] {
  ensureShopSchema();
  const db = getSqliteDb();
  const rows = db
    .prepare(`SELECT item_id FROM user_entitlements WHERE uid = ? AND status = 'active'`)
    .all(uid) as Array<{ item_id?: string }>;
  return rows.map((r) => String(r.item_id || '')).filter(Boolean);
}

export function hasActiveEntitlement(uid: string, itemId: string): boolean {
  ensureShopSchema();
  const db = getSqliteDb();
  const row = db
    .prepare(`SELECT 1 AS ok FROM user_entitlements WHERE uid = ? AND item_id = ? AND status = 'active' LIMIT 1`)
    .get(uid, itemId) as { ok?: number } | undefined;
  return Boolean(row?.ok);
}

export interface PendingNeoCreditRecord {
  claim_id: string;
  uid: string;
  save_id: string | null;
  amount: number;
  status: string;
  created_at: string;
}

export function getPendingNeoCreditsForUser(uid: string): PendingNeoCreditRecord[] {
  ensureShopSchema();
  const db = getSqliteDb();
  return db
    .prepare(
      `SELECT claim_id, uid, save_id, amount, status, created_at
       FROM pending_neo_credits WHERE uid = ? AND status = 'pending' ORDER BY created_at ASC`,
    )
    .all(uid) as unknown as PendingNeoCreditRecord[];
}

export function confirmPendingNeoCredit(uid: string, claimId: string): { confirmed: boolean; alreadyApplied: boolean } {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  const row = db
    .prepare(`SELECT status FROM pending_neo_credits WHERE claim_id = ? AND uid = ?`)
    .get(claimId, uid) as { status?: string } | undefined;
  if (!row) return { confirmed: false, alreadyApplied: false };
  if (row.status === 'applied') return { confirmed: true, alreadyApplied: true };
  db.prepare(
    `UPDATE pending_neo_credits SET status = 'applied', applied_at = ? WHERE claim_id = ? AND uid = ? AND status = 'pending'`,
  ).run(now, claimId, uid);
  return { confirmed: true, alreadyApplied: false };
}

/**
 * SEC-006: Cek kuota pending order + INSERT order baru secara atomik dalam satu transaksi BEGIN IMMEDIATE.
 */
export function createPendingOrderAtomically(
  params: Parameters<typeof createPendingOrder>[0] & { maxPendingOrders: number },
): { ok: boolean; quotaExceeded?: boolean } {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE orders SET status = 'expire', updated_at = ?
       WHERE uid = ? AND status = 'pending' AND expires_at IS NOT NULL AND expires_at < ?`,
    ).run(now, params.uid, now);
    const row = db
      .prepare(`SELECT COUNT(*) AS cnt FROM orders WHERE uid = ? AND status = 'pending'`)
      .get(params.uid) as { cnt?: number } | undefined;
    if (Number(row?.cnt ?? 0) >= params.maxPendingOrders) {
      db.exec('COMMIT');
      return { ok: false, quotaExceeded: true };
    }
    db.prepare(
      `INSERT INTO orders (
        order_id, uid, package_id, item_type, amount, bonus, gross_amount,
        payment_type, bank, status, credited, expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`,
    ).run(
      params.orderId,
      params.uid,
      params.packageId,
      params.itemType,
      params.amount,
      params.bonus,
      params.grossAmount,
      params.paymentType,
      params.bank ?? null,
      params.expiresAt,
      now,
      now,
    );
    db.exec('COMMIT');
    return { ok: true };
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw error;
  }
}

export function getOrCreateWallet(uid: string): WalletRecord {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO wallets (uid, neo, gems, updated_at) VALUES (?, 0, 0, ?)`,
  ).run(uid, now);
  return db
    .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
    .get(uid) as unknown as WalletRecord;
}

export function countActivePendingOrders(uid: string): number {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  // Auto-mark expired pending orders first
  db.prepare(
    `UPDATE orders SET status = 'expire', updated_at = ?
     WHERE uid = ? AND status = 'pending' AND expires_at IS NOT NULL AND expires_at < ?`,
  ).run(now, uid, now);

  const row = db
    .prepare(`SELECT COUNT(*) AS cnt FROM orders WHERE uid = ? AND status = 'pending'`)
    .get(uid) as { cnt?: number } | undefined;
  return Number(row?.cnt ?? 0);
}

export function createPendingOrder(params: {
  orderId: string;
  uid: string;
  packageId: string;
  itemType: ShopItemType;
  amount: number;
  bonus: number;
  grossAmount: number;
  paymentType: SupportedPaymentType;
  bank?: SupportedBank;
  expiresAt: string;
}): void {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO orders (
      order_id, uid, package_id, item_type, amount, bonus, gross_amount,
      payment_type, bank, status, credited, payment_payload, expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, NULL, ?, ?, ?)`,
  ).run(
    params.orderId,
    params.uid,
    params.packageId,
    params.itemType,
    params.amount,
    params.bonus,
    params.grossAmount,
    params.paymentType,
    params.bank ?? null,
    params.expiresAt,
    now,
    now,
  );
}

export function updateOrderPaymentPayload(
  orderId: string,
  payload: ClientPaymentPayload,
  expiresAt?: string,
): void {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE orders SET payment_payload = ?, expires_at = COALESCE(?, expires_at), updated_at = ?
     WHERE order_id = ?`,
  ).run(JSON.stringify(payload), expiresAt ?? null, now, orderId);
}

export function markOrderFailed(orderId: string, status: string): void {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ? AND credited = 0`,
  ).run(status, now, orderId);
}

export function getOrderById(orderId: string): ShopOrderRecord | null {
  ensureShopSchema();
  const db = getSqliteDb();
  const row = db
    .prepare(`SELECT * FROM orders WHERE order_id = ?`)
    .get(orderId) as ShopOrderRecord | undefined;
  return row ?? null;
}

export function getOrderByIdForOwner(orderId: string, uid: string): ShopOrderRecord | null {
  ensureShopSchema();
  const db = getSqliteDb();
  const row = db
    .prepare(`SELECT * FROM orders WHERE order_id = ? AND uid = ?`)
    .get(orderId, uid) as ShopOrderRecord | undefined;
  return row ?? null;
}

/**
 * Mengkreditkan saldo ke wallets + wallet_ledger dalam SATU transaksi SQLite atomik.
 * Idempoten: jika order sudah credited=1 atau order_id sudah ada di wallet_ledger, tidak mengkredit ulang.
 */
export function creditOrderAtomically(orderId: string, finalStatus: string): { creditedNow: boolean; wallet: WalletRecord | null } {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const order = db
      .prepare(`SELECT * FROM orders WHERE order_id = ?`)
      .get(orderId) as ShopOrderRecord | undefined;
    if (!order) {
      db.exec('ROLLBACK');
      return { creditedNow: false, wallet: null };
    }

    const updateResult = db
      .prepare(
        `UPDATE orders SET status = ?, credited = 1, updated_at = ?
         WHERE order_id = ? AND credited = 0`,
      )
      .run(finalStatus, now, orderId);

    if (Number(updateResult.changes ?? 0) === 0) {
      db.exec('COMMIT');
      const wallet = db
        .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
        .get(order.uid) as WalletRecord | undefined;
      return { creditedNow: false, wallet: wallet ?? null };
    }

    const totalDelta = order.amount + order.bonus;
    db.prepare(
      `INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(order.uid, order.order_id, order.item_type, totalDelta, now);

    const neoDelta = order.item_type === 'neo' ? totalDelta : 0;
    const gemsDelta = order.item_type === 'gems' ? totalDelta : 0;

    db.prepare(
      `INSERT INTO wallets (uid, neo, gems, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET
         neo = neo + excluded.neo,
         gems = gems + excluded.gems,
         updated_at = excluded.updated_at`,
    ).run(order.uid, neoDelta, gemsDelta, now);

    if (order.item_type === 'premium' && order.package_id.startsWith('premium_')) {
      const itemId = order.package_id.slice('premium_'.length);
      db.prepare(
        `INSERT INTO user_entitlements (uid, item_id, order_id, status, created_at, revoked_at)
         VALUES (?, ?, ?, 'active', ?, NULL)
         ON CONFLICT(uid, item_id) DO UPDATE SET
           order_id = excluded.order_id,
           status = 'active',
           revoked_at = NULL`,
      ).run(order.uid, itemId, order.order_id, now);
    }

    const wallet = db
      .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
      .get(order.uid) as unknown as WalletRecord;

    db.exec('COMMIT');
    return { creditedNow: true, wallet };
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore secondary rollback error if SQLite already rolled back
    }
    throw error;
  }
}

/**
 * Membalikkan order yang sudah dikreditkan saat terjadi refund / partial_refund / chargeback.
 * Append-only ke wallet_ledger (reversal:<orderId>), memotong saldo (boleh negatif untuk blokir belanja),
 * mencabut entitlement premium, dan mencatat payment_audit_logs.
 */
export function reverseOrderAtomically(
  orderId: string,
  reversalStatus: string,
): { reversedNow: boolean; wallet: WalletRecord | null } {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  const reversalKey = `reversal:${orderId}`;

  db.exec('BEGIN IMMEDIATE');
  try {
    const order = db
      .prepare(`SELECT * FROM orders WHERE order_id = ?`)
      .get(orderId) as unknown as ShopOrderRecord | undefined;

    if (!order) {
      db.exec('COMMIT');
      return { reversedNow: false, wallet: null };
    }

    const alreadyReversed = db
      .prepare(`SELECT 1 AS ok FROM wallet_ledger WHERE order_id = ?`)
      .get(reversalKey) as { ok?: number } | undefined;

    db.prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ?`).run(
      reversalStatus,
      now,
      orderId,
    );

    if (order.credited === 0 || alreadyReversed?.ok) {
      const wallet = db
        .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
        .get(order.uid) as unknown as WalletRecord | undefined;
      db.exec('COMMIT');
      return { reversedNow: false, wallet: wallet ?? null };
    }

    const totalDelta = order.amount + order.bonus;
    const neoDelta = order.item_type === 'neo' ? totalDelta : 0;
    const gemsDelta = order.item_type === 'gems' ? totalDelta : 0;

    db.prepare(
      `INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(order.uid, reversalKey, order.item_type, -totalDelta, now);

    db.prepare(
      `INSERT INTO wallets (uid, neo, gems, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET
         neo = neo - ?,
         gems = gems - ?,
         updated_at = excluded.updated_at`,
    ).run(order.uid, -neoDelta, -gemsDelta, now, neoDelta, gemsDelta);

    if (order.item_type === 'premium' && order.package_id.startsWith('premium_')) {
      const itemId = order.package_id.slice('premium_'.length);
      db.prepare(
        `UPDATE user_entitlements SET status = 'revoked', revoked_at = ? WHERE uid = ? AND item_id = ?`,
      ).run(now, order.uid, itemId);
    }

    db.prepare(
      `INSERT INTO payment_audit_logs (actor, action, order_id, uid, detail, created_at)
       VALUES ('midtrans_webhook', ?, ?, ?, ?, ?)`,
    ).run(reversalStatus, orderId, order.uid, `Reversed ${totalDelta} ${order.item_type}`, now);

    const wallet = db
      .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
      .get(order.uid) as unknown as WalletRecord;

    db.exec('COMMIT');
    return { reversedNow: true, wallet };
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore secondary rollback error
    }
    throw error;
  }
}

export interface ClaimNeoResult {
  ok: boolean;
  creditedNow: boolean;
  alreadyClaimed?: boolean;
  insufficientBalance?: boolean;
  amountMismatch?: boolean;
  claimedAmount: number;
  wallet: WalletRecord;
}

/**
 * Mencairkan NEO dari wallets.neo (Dompet Akun) ke Kas Negara sesi aktif secara atomik & idempoten.
 * Menggunakan UNIQUE order_id = 'claim:<claimId>' pada wallet_ledger.
 */
export function claimNeoFromWalletAtomically(params: {
  uid: string;
  amount: number;
  claimId: string;
  saveId?: string | null;
}): ClaimNeoResult {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  const ledgerKey = `claim:${params.uid}:${params.claimId}`;
  const legacyKey = `claim:${params.claimId}`;

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT OR IGNORE INTO wallets (uid, neo, gems, updated_at) VALUES (?, 0, 0, ?)`).run(
      params.uid,
      now,
    );

    const existingLedger = db
      .prepare(`SELECT uid, delta FROM wallet_ledger WHERE order_id = ? OR (order_id = ? AND uid = ?)`)
      .get(ledgerKey, legacyKey, params.uid) as { uid?: string; delta?: number } | undefined;

    if (existingLedger) {
      const wallet = db
        .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
        .get(params.uid) as unknown as WalletRecord;
      db.exec('COMMIT');
      if (existingLedger.uid !== params.uid) {
        return { ok: false, creditedNow: false, claimedAmount: 0, wallet };
      }
      const recordedAmount = Math.abs(Number(existingLedger.delta ?? 0));
      if (recordedAmount !== params.amount) {
        return {
          ok: false,
          creditedNow: false,
          amountMismatch: true,
          claimedAmount: recordedAmount,
          wallet,
        };
      }
      return {
        ok: true,
        creditedNow: false,
        alreadyClaimed: true,
        claimedAmount: recordedAmount,
        wallet,
      };
    }

    const deduct = db
      .prepare(`UPDATE wallets SET neo = neo - ?, updated_at = ? WHERE uid = ? AND neo >= ?`)
      .run(params.amount, now, params.uid, params.amount);

    if (Number(deduct.changes ?? 0) === 0) {
      const wallet = db
        .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
        .get(params.uid) as unknown as WalletRecord;
      db.exec('COMMIT');
      return {
        ok: false,
        creditedNow: false,
        insufficientBalance: true,
        claimedAmount: 0,
        wallet,
      };
    }

    db.prepare(
      `INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at)
       VALUES (?, ?, 'neo', ?, ?)`,
    ).run(params.uid, ledgerKey, -params.amount, now);

    db.prepare(
      `INSERT OR IGNORE INTO pending_neo_credits (claim_id, uid, save_id, amount, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?)`,
    ).run(params.claimId, params.uid, params.saveId ?? null, params.amount, now);

    const wallet = db
      .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
      .get(params.uid) as unknown as WalletRecord;

    db.exec('COMMIT');
    return {
      ok: true,
      creditedNow: true,
      claimedAmount: params.amount,
      wallet,
    };
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore secondary rollback error if SQLite already rolled back
    }
    throw error;
  }
}

export interface SpendGemsResult {
  ok: boolean;
  spentNow: boolean;
  alreadySpent?: boolean;
  insufficientBalance?: boolean;
  amountMismatch?: boolean;
  spentAmount: number;
  wallet: WalletRecord;
}

/**
 * Memotong Gems dari wallets.gems secara atomik & idempoten di server (UNIQUE spend:<spendId>).
 */
export function spendGemsFromWalletAtomically(params: {
  uid: string;
  amount: number;
  spendId: string;
}): SpendGemsResult {
  ensureShopSchema();
  const db = getSqliteDb();
  const now = new Date().toISOString();
  const ledgerKey = `spend:${params.uid}:${params.spendId}`;
  const legacyKey = `spend:${params.spendId}`;

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT OR IGNORE INTO wallets (uid, neo, gems, updated_at) VALUES (?, 0, 0, ?)`).run(
      params.uid,
      now,
    );

    const existingLedger = db
      .prepare(`SELECT uid, delta FROM wallet_ledger WHERE order_id = ? OR (order_id = ? AND uid = ?)`)
      .get(ledgerKey, legacyKey, params.uid) as { uid?: string; delta?: number } | undefined;

    if (existingLedger) {
      const wallet = db
        .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
        .get(params.uid) as unknown as WalletRecord;
      db.exec('COMMIT');
      if (existingLedger.uid !== params.uid) {
        return { ok: false, spentNow: false, spentAmount: 0, wallet };
      }
      const recordedAmount = Math.abs(Number(existingLedger.delta ?? 0));
      if (recordedAmount !== params.amount) {
        return {
          ok: false,
          spentNow: false,
          amountMismatch: true,
          spentAmount: recordedAmount,
          wallet,
        };
      }
      return {
        ok: true,
        spentNow: false,
        alreadySpent: true,
        spentAmount: recordedAmount,
        wallet,
      };
    }

    const deduct = db
      .prepare(`UPDATE wallets SET gems = gems - ?, updated_at = ? WHERE uid = ? AND gems >= ?`)
      .run(params.amount, now, params.uid, params.amount);

    if (Number(deduct.changes ?? 0) === 0) {
      const wallet = db
        .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
        .get(params.uid) as unknown as WalletRecord;
      db.exec('COMMIT');
      return {
        ok: false,
        spentNow: false,
        insufficientBalance: true,
        spentAmount: 0,
        wallet,
      };
    }

    db.prepare(
      `INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at)
       VALUES (?, ?, 'gems', ?, ?)`,
    ).run(params.uid, ledgerKey, -params.amount, now);

    const wallet = db
      .prepare(`SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?`)
      .get(params.uid) as unknown as WalletRecord;

    db.exec('COMMIT');
    return {
      ok: true,
      spentNow: true,
      spentAmount: params.amount,
      wallet,
    };
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore secondary rollback error if SQLite already rolled back
    }
    throw error;
  }
}
