# Laporan White-Box Security Audit & Threat Modeling — Neosantara (Fase 1: Read-Only)

**Tanggal Audit:** 5 Desember 2026  
**Target:** Ekonomi NEO & Gems, Save Game (`game_saves`), Pembayaran Midtrans (`/api/shop/*`), Reward/Misi, dan Backend Ganda (Next.js 16 + Rust Axum + SQLite).  
**Status:** Fase 1 (Read-Only, tanpa mengubah kode aplikasi).

---

## 1. Ringkasan Eksekutif

- **Tingkat Risiko Keseluruhan:** **TINGGI (High)** — Khususnya pada batas integrasi antara **Dompet Akun Server (`wallets`)** yang sudah aman vs **State Simulasi & Save Game (`game_saves`)** yang masih menganut model **"klien dipercaya" (*client-authoritative*)**.
- **Apakah model "klien dipercaya" berlaku?** **YA, untuk saldo in-game (`countryDetail.anggaran`, `player_diamonds` dari misi/reward, bangunan, dan `game_saves`).** Sebaliknya, untuk **pembelian uang asli (Midtrans Core API → `wallets`, `orders`, `wallet_ledger`, `user_entitlements`)**, sistem sudah menggunakan model **server-authoritative** (terutama setelah hardening P0 terbaru).
- **3 Celah Terbesar (Prioritas Tertinggi):**
  1. **[SEC-001 — Critical] Save Game & Kas Negara (`anggaran`) Sepenuhnya Client-Authoritative Tanpa Validasi Delta/HMAC:** Pemain dapat mengirim `POST /api/game-save` dengan `anggaran` sembarang (mis. `999_999_999` NEO) atau memicu `window.dispatchEvent(new CustomEvent('wallet_neo_claimed', ...))` untuk mem-bypass pembelian paket NEO.
  2. **[SEC-002 — High] Reward Misi & Achievement Dihitung dan Diklaim Sepenuhnya di Klien (`localStorage`):** `missionModals.tsx:796-814` menambahkan `diamond` dan `neo` langsung ke `countryDetail.anggaran` dan `gameStateStorage` tanpa verifikasi server, sehingga mudah direkayasa atau diklaim berulang.
  3. **[SEC-003 — High] Ketiadaan Rate Limit pada `order/[orderId]` (Amplifikasi Midtrans), `wallet`, `claim-neo`, `spend-gems`, serta `expectedVersion` Opsional pada `POST /api/game-save`:** Memungkinkan amplifikasi request ke Midtrans Status API, spam SQLite lock, serta penimpaan/rollback save game dengan menghilangkan `expectedVersion`.

---

## 2. Peta Aliran Uang (NEO, Gems, & Entitlements)

| Sumber Nilai | Dihitung Oleh | Disimpan Di | Divalidasi Oleh | Status Otoritas |
| :--- | :---: | :--- | :---: | :---: |
| **Top Up NEO & Gems (Midtrans)** | **Server** (`shopCatalog.ts` / `shop.rs`) | SQLite `wallets`, `orders`, `wallet_ledger` | **Server** (SHA-512 + Status API + `BEGIN IMMEDIATE`) | **Server-Authoritative** ✅ |
| **Item Premium (7 Fitur)** | **Server** (`shopCatalog.ts` / `shop.rs`) | SQLite `user_entitlements` (mirror di `gameStateStorage`) | **Server** (`GET /api/shop/wallet` + `409` anti-beli ulang) | **Server-Authoritative** ✅ |
| **Pencairan NEO (`claim-neo`)** | **Server** (potong `wallets.neo`), **Klien** (tambah `anggaran`) | SQLite `wallets` → React state `countryDetail.anggaran` → `game_saves` | **Server** (potong atomik), **Klien** (penambahan kas negara) | **Hibrida (celah sinkron `saveId`)** ⚠️ |
| **Kas Negara (`countryDetail.anggaran`)** | **Klien** (`map-system.tsx`, pajak, subsidi, pinjaman, dagang) | Memori klien, IndexedDB snapshot, SQLite `game_saves.country_detail` | **Tidak ada validasi delta/simulasi** di server (`roundNeo` saja) | **Client-Authoritative** ❌ |
| **Reward Misi & Achievement** | **Klien** (`missionModals.tsx:305-355,796-814`) | `gameStateStorage` (`neosantara_achievements_state`, `player_diamonds`, `anggaran`) | **Klien saja** | **Client-Authoritative** ❌ |
| **Pemakaian Gems (`spend-gems`)** | **Server** (`shopDb.ts` / `shop.rs`) | SQLite `wallets.gems` & `wallet_ledger` | **Server** (`WHERE gems >= ?` + idempotensi `spend:{uid}:{spendId}`) | **Server-Authoritative** ✅ |

---

## 3. Daftar Temuan (Diurutkan Severity)

### SEC-001 — Payload `POST /api/game-save` Mempercayai `anggaran` & State Ekonomi Mentah dari Klien Tanpa Validasi Delta / HMAC
- **Kategori:** Manipulasi Save Game (Uang Asli / Ekonomi) | **Severity:** **Critical (CVSS ~8.6)**
- **Lokasi:**
  - `apps/src/app/api/game-save/route.ts:209-213`
  - `apps/api-server/src/routes/save.rs:259-269`
  - `apps/src/app/page/map_system/map-system.tsx:4122-4133` (`wallet_neo_claimed` DOM event)
- **Deskripsi Celah:** Server menerima objek `countryDetail` lengkap dari klien dan hanya melakukan pembulatan (`roundNeo`) tanpa memeriksa apakah lonjakan `anggaran` wajar dibanding save sebelumnya, tanpa tanda tangan HMAC server pada snapshot, dan menerima DOM event `wallet_neo_claimed` di klien tanpa bukti respons server.
- **Skenario Serangan:** Pemain membuka DevTools atau mengirim request `POST /api/game-save` dengan token Firebase sah namun mengubah `anggaran: 999999999` → server menyimpan nilai tersebut ke `game_saves` → saat di-load ulang, negara memiliki 1 miliar NEO gratis tanpa top up.
- **Dampak:** Bypass total terhadap pembelian paket NEO (hingga Rp 2.499.000) dan rusaknya integritas ekonomi cloud save.
- **Rekomendasi Perbaikan:**
  1. Simpan `hmac_sha256(owner_uid + save_id + version + anggaran + timestamp, SAVE_HMAC_SECRET)` pada setiap save dan validasi batas delta wajar (`max_delta_per_game_day`) di `POST /api/game-save`; tandai/tolak anomali ekstrem.
  2. Ikat pencairan `claim-neo` langsung ke `saveId` milik `owner_uid` di server dalam satu transaksi SQLite agar penambahan NEO berbayar ke `game_saves` dilakukan server, bukan DOM event klien.

### SEC-002 — Klaim Reward Misi & Achievement Sepenuhnya Client-Side Tanpa Verifikasi Server
- **Kategori:** Manipulasi Reward & Penyimpanan Klien | **Severity:** **High (CVSS ~7.5)**
- **Lokasi:**
  - `apps/src/app/page/menus/mission/missionModals.tsx:305-355, 796-814`
  - `apps/src/app/page/menus/mission/achievementProgressLogic.ts:3`
- **Deskripsi Celah:** Perhitungan hadiah (`MIN_NEO_REWARD = 10000`, `MAX_NEO_REWARD = 20000`, `diamond: 20`) dan status klaim disimpan murni di `gameStateStorage` (`localStorage`) lalu ditambahkan langsung ke `next.anggaran`.
- **Skenario Serangan:** Pemain menghapus key `neosantara_achievements_state` di `localStorage` atau memanipulasi jam sistem/progres klien untuk mengklaim ulang hadiah misi berkali-kali, lalu menyimpan hasil `anggaran` ke `game_saves`.
- **Dampak:** Farming NEO dan XP/Gems tak terbatas (berdampak langsung bila Gems misi digabungkan dengan ekonomi toko).
- **Rekomendasi Perbaikan:** Jika reward misi berdampak pada mata uang premium (Gems), pindahkan klaim ke endpoint server `POST /api/missions/claim` dengan tabel `claimed_missions (uid, mission_id UNIQUE)` dan kreditkan ke `wallets` secara atomik.

### SEC-003 — Ketiadaan Rate Limit pada `GET /api/shop/order/[orderId]`, `wallet`, `claim-neo`, `spend-gems`, & Proxy IP Spoofing
- **Kategori:** Rate Limit & Anti-Abuse | **Severity:** **High (CVSS ~7.4)**
- **Lokasi:**
  - `apps/src/app/api/shop/order/[orderId]/route.ts:37-40` & `apps/api-server/src/routes/shop.rs:592-600`
  - `apps/api-server/src/rate_limit.rs:75-85` & `apps/src/lib/rateLimit.ts:82-96`
- **Deskripsi Celah:** Polling `order/[orderId]` langsung memanggil `GET /v2/{order_id}/status` Midtrans tanpa rate limit/cooldown; `claim-neo` dan `spend-gems` belum di-rate-limit; serta `client_ip` mempercayai `CF-Connecting-IP` / `X-Forwarded-For` tanpa validasi proxy tepercaya.
- **Skenario Serangan:** Pemain membuat 1 order `pending` lalu mengirim ratusan request/detik ke `GET /api/shop/order/{id}` sambil mengubah header `CF-Connecting-IP` → memicu amplifikasi request ke Midtrans API hingga kuota/IP server terblokir.
- **Dampak:** DoS pada layanan pembayaran dan potensi pemblokiran IP server oleh Midtrans.
- **Rekomendasi Perbaikan:** Terapkan rate limit dual-key (`uid` + `SocketAddr` / trusted proxy IP) di seluruh `/api/shop/*` dan tambahkan cooldown minimal 3 detik per `order_id` sebelum memanggil Midtrans `/status`.

### SEC-004 — Optimistic Locking (`expectedVersion`) Opsional pada `POST /api/game-save` (Risiko Rollback & Overwrite)
- **Kategori:** Integritas Save & Rollback | **Severity:** **Medium (CVSS ~6.1)**
- **Lokasi:**
  - `apps/src/app/api/game-save/route.ts:223-225`
  - `apps/api-server/src/routes/save.rs:294-296`
- **Deskripsi Celah:** Ketika menimpa save existing (`saveId` diisi), `expectedVersion` bersifat opsional. Jika klien menghilangkan field `expectedVersion`, pengecekan konflik versi (`409 SAVE_CONFLICT`) dilewati seluruhnya.
- **Skenario Serangan:** Pemain membuka 2 tab atau mengirim `POST /api/game-save` tanpa `expectedVersion` menggunakan snapshot lama untuk menimpa versi save yang lebih baru (rollback progres/pengeluaran in-game).
- **Dampak:** Rollback save game tanpa terdeteksi konflik versi.
- **Rekomendasi Perbaikan:** Wajibkan `expectedVersion` (integer `>= 1`) setiap kali `saveId` disertakan pada `POST /api/game-save` di Next.js dan Rust.

### SEC-005 — Pemisahan Fisik DB Master vs DB Transaksi Belum Penuh & `claim-neo` Mengabaikan `saveId`
- **Kategori:** Infrastruktur & Integritas Saldo | **Severity:** **Medium (CVSS ~5.8)**
- **Lokasi:**
  - `apps/src/lib/db.ts:40-47`, `apps/api-server/src/state.rs:55-69`
  - `apps/src/app/api/shop/wallet/claim-neo/route.ts:27-31`, `apps/api-server/src/routes/shop.rs:856`
- **Deskripsi Celah:** Tabel keuangan (`wallets`, `orders`, `wallet_ledger`, `user_entitlements`, `game_saves`) masih berada di file SQLite yang sama dengan master data (`neosantara_master.db`), dan `saveId` pada `claim-neo` masih diabaikan (`let _ = &body.save_id;`). *(Catatan: `prepare-standalone.mjs` sudah membersihkan tabel runtime saat build `.exe`.)*
- **Dampak:** Risiko kehilangan NEO hasil pencairan jika klien crash sebelum save manual, serta kesulitan backup/isolasi izin DB keuangan di server produksi.
- **Rekomendasi Perbaikan:** Pisahkan koneksi `SQLITE_RUNTIME_DB_PATH` (atau PostgreSQL di server) khusus tabel transaksi/save dan pasang listener `neosantara_force_recovery_snapshot` + ikatan `saveId` pada `claim-neo`.

### SEC-006 — Kuota Pending Order (Maks. 3) Belum Atomik & Tidak Ada `CHECK (neo >= 0)` di Skema DB
- **Kategori:** Race Condition & Defense-in-Depth | **Severity:** **Low (CVSS ~4.3)**
- **Lokasi:** `apps/src/app/api/shop/checkout/route.ts:82-93`, `apps/api-server/src/routes/shop.rs:267-307`, `apps/src/lib/shopDb.ts:37-42`
- **Deskripsi Celah:** Pengecekan `COUNT(*) < 3` dan `INSERT INTO orders` berada di luar transaksi `BEGIN IMMEDIATE`, sehingga 5 request checkout paralel dapat sedikit melampaui batas 3 pending order.
- **Rekomendasi Perbaikan:** Bungkus cek kuota pending + `INSERT` dalam satu transaksi `BEGIN IMMEDIATE`.

---

## 4. Hal yang Sudah Aman dan Dilakukan dengan Benar

1. **Katalog Harga & Promo Server-Authoritative (`shopCatalog.ts` & `shop.rs`):** Harga IDR, nominal, bonus, dan diskon kalender WIB dihitung murni di server; field asing ditolak (`.strict()` / `deny_unknown_fields`).
2. **Verifikasi Webhook Midtrans Ketat:** Signature SHA-512 constant-time, konfirmasi ulang via `GET /v2/{order_id}/status`, validasi `order_id`, `currency === 'IDR'`, format `gross_amount` ketat, `capture` wajib `fraud_status === 'accept'`, dan penanganan reversal `refund`/`chargeback` + `payment_audit_logs`.
3. **Atomisitas Transaksi Wallet & Anti-Replay:** `BEGIN IMMEDIATE` di Next.js & Rust, `PRAGMA busy_timeout = 5000`, `WHERE neo >= ?` / `gems >= ?`, kunci ledger per-`uid` (`claim:{uid}:{claimId}`), dan `409` untuk replay dengan `amount` berbeda.
4. **Server-Authoritative Entitlements & Gems:** Tabel `user_entitlements` di server mencegah pembelian ulang item premium (`409`) dan `wallets.gems` menjadi otoritas tunggal saldo Gems (tanpa bug duplikasi delta).
5. **Autentikasi Firebase & Isolasi IDOR:** `uid` murni dari token terverifikasi (`checkRevoked = true` di Admin SDK, fail-closed `aud`/`iss`/`alg=RS256`/`exp`), filter `owner_uid` pada `orders` & `game_saves`, serta 0 kebocoran key di 487 chunk bundle klien.
6. **Hardening Desktop Electron:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `electronFuses` aktif, `NEXT_PUBLIC_GOOGLE_DESKTOP_CLIENT_SECRET` sudah dihapus dari klien, dan `prepare-standalone.mjs` membersihkan tabel transaksi sebelum packaging `.exe`. *(Catatan: `doku_payment_nodejs` tidak ada di repositori.)*

---

## 5. Asumsi dan Batas Audit
- Audit dilakukan pada mode **read-only** terhadap kode sumber lokal tanpa menyentuh server produksi, kredensial live, atau layanan pihak ketiga.
- Konfigurasi infrastruktur produksi (reverse proxy/Cloudflare, firewall port `8000`, backup offsite, dan Google Play Billing) perlu diverifikasi langsung pada lingkungan staging/produksi sebelum go-live.

---

## 6. Rencana Perbaikan Berurutan (Fase 3 — Menunggu Persetujuan)

| Urutan | Fokus Perbaikan | Temuan | Usaha |
| :---: | :--- | :--- | :---: |
| **1** | Rate limit dual-key (`uid` + IP aman) pada semua `/api/shop/*` + cooldown 3s polling Midtrans `order/[orderId]` | SEC-003 | **M** |
| **2** | Wajibkan `expectedVersion` saat update save di `POST /api/game-save` (Next.js & Rust) + perbaikan listener `neosantara_force_recovery_snapshot` | SEC-004, SEC-005 | **S** |
| **3** | Ikat `claim-neo` ke `saveId` milik `owner_uid` di server & tambahkan validasi delta + HMAC pada `game_saves` | SEC-001, SEC-005 | **M–L** |
| **4** | Pindahkan klaim reward misi/achievement bernilai Gems ke endpoint server idempoten (`POST /api/missions/claim`) | SEC-002 | **M** |
| **5** | Pisahkan file DB runtime (`SQLITE_RUNTIME_DB_PATH`) dari `neosantara_master.db` & bungkus kuota pending order dalam `BEGIN IMMEDIATE` | SEC-005, SEC-006 | **M** |


---

## 7. Status Akhir Setelah Fase 3 (Hardening)

| ID | Status | Bukti Test (`apps/tests/security/securityHardening.test.mjs`) | Catatan & Risiko Residual |
| :--- | :---: | :--- | :--- |
| **SEC-001** | **Mitigated (Opsi A)** | `SEC-001: Validasi delta anggaran & tabel save_anomalies` (**PASS**) | Lonjakan `anggaran` melebihi `SAVE_ANOMALY_MAX_DELTA` (default 500jt) dicatat ke `save_anomalies`. **Risiko residual:** NEO in-game tetap single-player client-authoritative (bukan sumber kebenaran uang asli). |
| **SEC-002** | **Accepted Risk (Low)** | `SEC-002: Reward misi & achievement tidak pernah menulis ke server wallets.gems` (**PASS**) | Terverifikasi murni lokal; tidak ada jalur ke `wallets.gems` server. |
| **SEC-003** | **Fixed** | `SEC-003: Rate limit proxy IP hanya percaya CF-Connecting-IP jika TRUSTED_PROXY aktif & ada cooldown 3s Midtrans status` (**PASS**) | Header proxy hanya dipercaya bila `TRUSTED_PROXY=1`; deploy di belakang Cloudflare wajib membatasi origin hanya dari IP Cloudflare. |
| **SEC-004** | **Fixed** | `SEC-004: Next.js dan Rust game-save wajib menolak saveId tanpa expectedVersion (400)` (**PASS**) | Kedua backend (Next.js & Rust) kini mengembalikan `400` jika `expectedVersion` hilang dan `409` jika konflik. |
| **SEC-005** | **Fixed** | `SEC-005: Klaim NEO memakai tabel pending_neo_credits atomik + endpoint konfirmasi idempoten` (**PASS**) | Tabel `pending_neo_credits` diisi atomik saat `claim-neo`, dikembalikan di `GET /api/shop/wallet`, dan dikonfirmasi via `POST /api/shop/wallet/confirm-neo`. |
| **SEC-006** | **Fixed** | `SEC-006: Kuota pending order (maks 3) atomik dalam BEGIN IMMEDIATE` (**PASS**) | Cek kuota pending + `INSERT` order kini atomik di dalam `BEGIN IMMEDIATE` pada Next.js & Rust. |

### Hal yang Sengaja Tidak Diubah
- **Simulasi ekonomi single-player (`map-system.tsx`)**: Tetap di klien sesuai Keputusan Desain Opsi A; NEO in-game tidak diklaim kebal terhadap edit lokal.
- **Pemisahan fisik dua file SQLite (`SQLITE_RUNTIME_DB_PATH`)**: Ditunda ke tahap setup infrastruktur server produksi (packaging `.exe` sudah membersihkan tabel transaksi secara otomatis via `prepare-standalone.mjs`).
