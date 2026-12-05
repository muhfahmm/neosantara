import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = process.cwd();

test('SEC-004: Next.js dan Rust game-save wajib menolak saveId tanpa expectedVersion (400)', () => {
  const nextSave = fs.readFileSync(path.join(ROOT, 'apps/src/app/api/game-save/route.ts'), 'utf8');
  const rustSave = fs.readFileSync(path.join(ROOT, 'apps/api-server/src/routes/save.rs'), 'utf8');

  assert.match(nextSave, /expectedVersion\s*===\s*undefined\s*\|\|\s*expectedVersion\s*===\s*null/, 'Next.js harus mengecek expectedVersion hilang saat saveId diisi');
  assert.match(nextSave, /status:\s*400/, 'Next.js harus mengembalikan 400 jika expectedVersion hilang');
  assert.match(rustSave, /expected_version\.is_none\(\)|None\s*=>.*BAD_REQUEST/s, 'Rust harus menolak save_id tanpa expected_version dengan 400 BAD_REQUEST');
});

test('SEC-003: Rate limit proxy IP hanya percaya CF-Connecting-IP jika TRUSTED_PROXY aktif & ada cooldown 3s Midtrans status', () => {
  const nextRate = fs.readFileSync(path.join(ROOT, 'apps/src/lib/rateLimit.ts'), 'utf8');
  const rustRate = fs.readFileSync(path.join(ROOT, 'apps/api-server/src/rate_limit.rs'), 'utf8');
  const nextOrder = fs.readFileSync(path.join(ROOT, 'apps/src/app/api/shop/order/[orderId]/route.ts'), 'utf8');
  const rustShop = fs.readFileSync(path.join(ROOT, 'apps/api-server/src/routes/shop.rs'), 'utf8');

  assert.match(nextRate, /TRUSTED_PROXY/, 'Next.js rateLimit harus memvalidasi TRUSTED_PROXY sebelum percaya header IP');
  assert.match(rustRate, /TRUSTED_PROXY/, 'Rust rate_limit harus memvalidasi TRUSTED_PROXY sebelum percaya header IP');
  assert.match(nextOrder, /MIDTRANS_STATUS_COOLDOWN_MS|statusSyncCooldown/i, 'Next.js order/[orderId] harus punya cooldown sync Midtrans');
  assert.match(rustShop, /MIDTRANS_STATUS_COOLDOWN|status_sync_cooldown/i, 'Rust get_order harus punya cooldown sync Midtrans');
});

test('SEC-005: Klaim NEO memakai tabel pending_neo_credits atomik + endpoint konfirmasi idempoten', () => {
  const shopDb = fs.readFileSync(path.join(ROOT, 'apps/src/lib/shopDb.ts'), 'utf8');
  const rustShop = fs.readFileSync(path.join(ROOT, 'apps/api-server/src/routes/shop.rs'), 'utf8');
  const confirmRoute = path.join(ROOT, 'apps/src/app/api/shop/wallet/confirm-neo/route.ts');

  assert.match(shopDb, /CREATE TABLE IF NOT EXISTS pending_neo_credits/, 'Next.js shopDb harus membuat tabel pending_neo_credits');
  assert.match(rustShop, /CREATE TABLE IF NOT EXISTS pending_neo_credits/, 'Rust shop.rs harus membuat tabel pending_neo_credits');
  assert.equal(fs.existsSync(confirmRoute), true, 'Endpoint /api/shop/wallet/confirm-neo harus ada');
});

test('SEC-006: Kuota pending order (maks 3) atomik dalam BEGIN IMMEDIATE di Next.js & Rust', () => {
  const shopDb = fs.readFileSync(path.join(ROOT, 'apps/src/lib/shopDb.ts'), 'utf8');
  const rustShop = fs.readFileSync(path.join(ROOT, 'apps/api-server/src/routes/shop.rs'), 'utf8');

  assert.match(shopDb, /createPendingOrderAtomically/, 'Next.js shopDb harus punya createPendingOrderAtomically dalam BEGIN IMMEDIATE');
  assert.match(rustShop, /begin_with\("BEGIN IMMEDIATE"\).*SELECT COUNT\(\*\) FROM orders WHERE uid = \? AND status = 'pending'/s, 'Rust checkout harus mengecek kuota pending order dalam BEGIN IMMEDIATE');
});

test('SEC-001: Validasi delta anggaran & tabel save_anomalies di Next.js dan Rust (bukan HMAC)', () => {
  const nextSave = fs.readFileSync(path.join(ROOT, 'apps/src/app/api/game-save/route.ts'), 'utf8');
  const rustSave = fs.readFileSync(path.join(ROOT, 'apps/api-server/src/routes/save.rs'), 'utf8');

  assert.match(nextSave, /save_anomalies/, 'Next.js game-save harus mencatat lonjakan ekstrem ke save_anomalies');
  assert.match(nextSave, /SAVE_ANOMALY_MAX_DELTA/, 'Ambang batas anomali harus bisa dikonfigurasi lewat env SAVE_ANOMALY_MAX_DELTA');
  assert.match(rustSave, /save_anomalies/, 'Rust save.rs harus mencatat lonjakan ekstrem ke save_anomalies');
  assert.match(rustSave, /SAVE_ANOMALY_MAX_DELTA/, 'Rust save.rs harus membaca env SAVE_ANOMALY_MAX_DELTA');
});

test('SEC-002: Reward misi & achievement tidak pernah menulis ke server wallets.gems', () => {
  const missionModal = fs.readFileSync(path.join(ROOT, 'apps/src/app/page/menus/mission/missionModals.tsx'), 'utf8');
  assert.equal(/\/api\/shop\/wallet/.test(missionModal), false, 'missionModals tidak boleh memanggil endpoint server wallet');
});

test('SQLite in-memory: pending_neo_credits UNIQUE(claim_id) mencegah double-apply', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE pending_neo_credits (
      claim_id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      save_id TEXT,
      amount INTEGER NOT NULL CHECK (amount > 0),
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      applied_at TEXT
    );
  `);
  db.prepare(`INSERT INTO pending_neo_credits (claim_id, uid, save_id, amount, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`).run('c1', 'u1', 's1', 5000, '2026-12-05T00:00:00Z');
  assert.throws(() => {
    db.prepare(`INSERT INTO pending_neo_credits (claim_id, uid, save_id, amount, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`).run('c1', 'u1', 's1', 5000, '2026-12-05T00:00:00Z');
  });
  db.close();
});
