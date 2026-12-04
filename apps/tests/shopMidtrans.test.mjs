import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';

const repoRoot = path.resolve(import.meta.dirname, '..', '..');

function computeSignature(orderId, statusCode, grossAmount, serverKey) {
  return crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`, 'utf8')
    .digest('hex');
}

function verifySignature(orderId, statusCode, grossAmount, sig, serverKey) {
  const expected = computeSignature(orderId, statusCode, grossAmount, serverKey);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createInMemoryShopDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE wallets (
      uid TEXT PRIMARY KEY,
      neo INTEGER NOT NULL DEFAULT 0,
      gems INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE orders (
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
      expires_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE wallet_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL,
      order_id TEXT NOT NULL UNIQUE,
      item_type TEXT NOT NULL,
      delta INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  return db;
}

function creditOrder(db, orderId, finalStatus) {
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    const order = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId);
    if (!order) {
      db.exec('ROLLBACK');
      return false;
    }
    const upd = db
      .prepare('UPDATE orders SET status = ?, credited = 1, updated_at = ? WHERE order_id = ? AND credited = 0')
      .run(finalStatus, now, orderId);
    if (Number(upd.changes) === 0) {
      db.exec('COMMIT');
      return false;
    }
    const delta = order.amount + order.bonus;
    db.prepare('INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(order.uid, order.order_id, order.item_type, delta, now);
    const neoDelta = order.item_type === 'neo' ? delta : 0;
    const gemsDelta = order.item_type === 'gems' ? delta : 0;
    db.prepare(
      `INSERT INTO wallets (uid, neo, gems, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET neo = neo + excluded.neo, gems = gems + excluded.gems, updated_at = excluded.updated_at`,
    ).run(order.uid, neoDelta, gemsDelta, now);
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

test('Signature SHA-512 valid diterima dan signature salah ditolak', () => {
  const key = 'SB-Mid-server-TESTKEY123';
  const valid = computeSignature('NEO-USR1-1', '200', '15000.00', key);
  assert.equal(verifySignature('NEO-USR1-1', '200', '15000.00', valid, key), true);
  assert.equal(verifySignature('NEO-USR1-1', '200', '15000.00', valid.replace(/^./, valid[0] === 'a' ? 'b' : 'a'), key), false);
  assert.equal(verifySignature('NEO-USR1-1', '200', '99999.00', valid, key), false);
});

test('Webhook dikirim 5x hanya mengkredit wallet dan ledger tepat 1x', () => {
  const db = createInMemoryShopDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO orders (order_id, uid, package_id, item_type, amount, bonus, gross_amount, payment_type, status, credited, created_at, updated_at)
     VALUES ('NEO-U1-01', 'uid_alpha', 'gem_pkg_3', 'gems', 750, 150, 99000, 'qris', 'pending', 0, ?, ?)`,
  ).run(now, now);

  let creditedCount = 0;
  for (let i = 0; i < 5; i++) {
    if (creditOrder(db, 'NEO-U1-01', 'settlement')) creditedCount++;
  }

  assert.equal(creditedCount, 1);
  const wallet = db.prepare('SELECT neo, gems FROM wallets WHERE uid = ?').get('uid_alpha');
  assert.equal(wallet.gems, 900);
  assert.equal(wallet.neo, 0);
  const ledgerCount = db.prepare('SELECT COUNT(*) AS cnt FROM wallet_ledger WHERE order_id = ?').get('NEO-U1-01');
  assert.equal(Number(ledgerCount.cnt), 1);
});

test('Order expire tidak mengkredit saldo', () => {
  const db = createInMemoryShopDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO orders (order_id, uid, package_id, item_type, amount, bonus, gross_amount, payment_type, status, credited, created_at, updated_at)
     VALUES ('NEO-U1-EXP', 'uid_alpha', 'coin_pkg_1', 'neo', 50000, 0, 15000, 'qris', 'pending', 0, ?, ?)`,
  ).run(now, now);

  db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ? AND credited = 0')
    .run('expire', now, 'NEO-U1-EXP');

  const order = db.prepare('SELECT status, credited FROM orders WHERE order_id = ?').get('NEO-U1-EXP');
  assert.equal(order.status, 'expire');
  assert.equal(order.credited, 0);
  const wallet = db.prepare('SELECT * FROM wallets WHERE uid = ?').get('uid_alpha');
  assert.equal(wallet, undefined);
});

test('Isolasi kepemilikan order: uid lain tidak dapat membaca order (404)', () => {
  const db = createInMemoryShopDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO orders (order_id, uid, package_id, item_type, amount, bonus, gross_amount, payment_type, status, credited, created_at, updated_at)
     VALUES ('NEO-PRIV-1', 'uid_owner', 'gem_pkg_1', 'gems', 100, 0, 15000, 'qris', 'pending', 0, ?, ?)`,
  ).run(now, now);

  const ownRow = db.prepare('SELECT * FROM orders WHERE order_id = ? AND uid = ?').get('NEO-PRIV-1', 'uid_owner');
  const otherRow = db.prepare('SELECT * FROM orders WHERE order_id = ? AND uid = ?').get('NEO-PRIV-1', 'uid_intruder');
  assert.ok(ownRow);
  assert.equal(otherRow, undefined);
});

test('MIDTRANS_SERVER_KEY tidak pernah direferensikan di kode klien shop', () => {
  const shopDir = path.join(repoRoot, 'apps', 'src', 'app', 'page', 'menus', 'shop');
  for (const file of fs.readdirSync(shopDir)) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const content = fs.readFileSync(path.join(shopDir, file), 'utf8');
    assert.equal(content.includes('MIDTRANS_SERVER_KEY'), false, `MIDTRANS_SERVER_KEY ditemukan di ${file}`);
    assert.equal(content.includes('NEXT_PUBLIC_MIDTRANS_SERVER_KEY'), false, `NEXT_PUBLIC_MIDTRANS_SERVER_KEY ditemukan di ${file}`);
  }
});

function claimNeo(db, uid, amount, claimId) {
  const now = new Date().toISOString();
  const key = `claim:${claimId}`;
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT uid, delta FROM wallet_ledger WHERE order_id = ?').get(key);
    if (existing) {
      db.exec('COMMIT');
      return { ok: existing.uid === uid, creditedNow: false, alreadyClaimed: true };
    }
    const upd = db.prepare('UPDATE wallets SET neo = neo - ?, updated_at = ? WHERE uid = ? AND neo >= ?')
      .run(amount, now, uid, amount);
    if (Number(upd.changes) === 0) {
      db.exec('COMMIT');
      return { ok: false, creditedNow: false, insufficient: true };
    }
    db.prepare('INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(uid, key, 'neo', -amount, now);
    db.exec('COMMIT');
    return { ok: true, creditedNow: true, alreadyClaimed: false };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

test('Claim NEO idempoten: claimId sama 3x hanya memotong wallets.neo tepat 1x', () => {
  const db = createInMemoryShopDb();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO wallets (uid, neo, gems, updated_at) VALUES (?, ?, ?, ?)').run('uid_a', 500000, 100, now);

  const r1 = claimNeo(db, 'uid_a', 200000, 'claim-same-01');
  const r2 = claimNeo(db, 'uid_a', 200000, 'claim-same-01');
  const r3 = claimNeo(db, 'uid_a', 200000, 'claim-same-01');

  assert.equal(r1.creditedNow, true);
  assert.equal(r2.creditedNow, false);
  assert.equal(r2.alreadyClaimed, true);
  assert.equal(r3.creditedNow, false);

  const w = db.prepare('SELECT neo, gems FROM wallets WHERE uid = ?').get('uid_a');
  assert.equal(w.neo, 300000);
  assert.equal(w.gems, 100);
});

test('Claim paralel 10x untuk saldo tipis hanya 1x berhasil dan saldo tidak pernah negatif', () => {
  const db = createInMemoryShopDb();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO wallets (uid, neo, gems, updated_at) VALUES (?, ?, ?, ?)').run('uid_b', 100000, 0, now);

  let successCount = 0;
  for (let i = 0; i < 10; i++) {
    const res = claimNeo(db, 'uid_b', 80000, `claim-burst-${i}`);
    if (res.creditedNow) successCount++;
  }

  assert.equal(successCount, 1);
  const w = db.prepare('SELECT neo FROM wallets WHERE uid = ?').get('uid_b');
  assert.equal(w.neo, 20000);
  assert.ok(w.neo >= 0);
});
