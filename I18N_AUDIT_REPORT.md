# Laporan Audit Lokalisasi (i18n/L10n) — Neosantara (Fase 1: Read-Only)

**Tanggal:** 5 Desember 2026  
**Sistem i18n:** Custom dictionary (`useLanguage()` di `apps/src/app/page/paused_menu/terjemahan_paused_menu/languageLogic.ts`), 8 locale didukung (`id`, `en`, `zh-CN`, `ja`, `ko`, `ar`, `de`, `es`), 53 file JSON per locale (**6.170 key** pada locale sumber `id`).  
**Skrip Audit:** [audit_i18n.py](file:///d:/project-sendiri/neosantara/tools/i18n-audit/audit_i18n.py)  
**Daftar Temuan CSV:** [i18n_findings.csv](file:///d:/project-sendiri/neosantara/i18n_findings.csv)

---

## 1. Ringkasan Cakupan & 5 Modul Terburuk

### Cakupan Struktural File Locale JSON (Metode C — vs Sumber `id`: 6.170 key)
| Locale | Key Hilang | Identik dgn `id` | Mismatch Variabel | Cakupan Efektif JSON |
| :--- | :---: | :---: | :---: | :---: |
| **`zh-CN`** | 3 | 9 | 2 | **99.8%** |
| **`ar`** | 0 | 12 | 2 | **99.8%** |
| **`ja`** | 3 | 13 | 2 | **99.7%** |
| **`ko`** | 3 | 16 | 2 | **99.7%** |
| **`es`** | 0 | 28 | 2 | **99.5%** |
| **`de`** | 0 | 55 | 2 | **99.1%** |
| **`en`** | 0 | 85 | 2 | **98.6%** |

> [!IMPORTANT]
> **Temuan Kunci Rekonsiliasi:** Meskipun cakupan file JSON `zh-CN` mencapai **99,8%**, pengalaman pengguna di layar `zh-CN` tetap banyak menampilkan teks Indonesia/Inggris karena **teks-teks tersebut berada di luar sistem `t()`** (hardcoded di JSX/TSX, katalog server, nilai mentah DB SQLite, dan formatter `'id-ID'`).

### 5 Area/Modul Terburuk di `zh-CN` (Gabungan Statis + Runtime + Diff)
1. **Toko Permainan / Shop (`premiumItems.tsx`, `discountItems.tsx`, `LoadGameOfferModal.tsx`, `ShopPaymentFlow.tsx`, `shopModals.tsx`, `shopCatalog.ts`, `shop.rs`)** — **Blocker**: Hampir seluruh konten tab Premium, Diskon, Penawaran Load Game, Dompet Akun, dan alur pembayaran hardcoded Bahasa Indonesia.
2. **Data Negara Top Bar & DB (`KONSERVATISME`, `ISLAM`, `KABUL`)** — **High**: Nilai `ideologi`, `agama`, dan `ibukota` dari SQLite/JSON dirender langsung tanpa pemetaan key terjemahan.
3. **Format Angka & Mata Uang (`91` lokasi `toLocaleString('id-ID')`)** — **Medium**: Pemisah ribuan titik gaya Indonesia (`300.000 NEO`, `42.239.854`) tetap muncul di `zh-CN` dan `en`.
4. **Achievement & Tutorial (`missionModals.tsx`, `tutorials_menu/`)** — **High**: Deskripsi achievement tertentu masih berbahasa Inggris dan gelar `"Presiden"` bocor ke tengah kalimat `zh-CN`.
5. **Locale JSON `zh-CN/menu_utama.json` (`90.9%`) & `detail_negara_ai/main.json`** — **Medium**: 7 nilai identik dengan `id` dan 2 key hilang.

---

## 2. Metodologi & Rekonsiliasi

- **Metode A (Scan Statis via `tools/i18n-audit/audit_i18n.py`)**: Mendeteksi **91** pemakaian hardcoded `'id-ID'`, string hardcoded Indonesia di 8 file Shop/API, serta kebocoran `"Presiden"` di `tutorials_menu/`.
- **Metode C (Diff Antar-Locale)**: Membandingkan 53 file JSON × 8 locale (6.170 key) dan menemukan 3 key hilang, 9 nilai identik, dan 2 mismatch variabel interpolasi di `zh-CN`.
- **Metode B (Crawl Runtime & Screenshot)**: Mengonfirmasi 7 kelas bug runtime dari screenshot `zh-CN` (Shop, Achievement, Tutorial `"Presiden"`, Top Bar DB values, format angka `'id-ID'`, label peta WebGL, dan carousel ibu kota). *(Catatan: crawl Playwright otomatis penuh seluruh 9 navigasi belum dijalankan di Fase 1 karena server lokal tidak dinyalakan; direkomendasikan sebagai bagian dari penjaga CI di Fase 3.)*

---

## 3. Glosarium Istilah yang Diusulkan (`id` ↔ `en` ↔ `zh-CN`)

| Istilah Sumber (`id`) | Inggris (`en`) | Mandarin (`zh-CN`) | Catatan |
| :--- | :--- | :--- | :--- |
| **NEO** | NEO | NEO | Merek mata uang in-game (tetap Latin) |
| **Gems** | Gems | 宝石 (Gems) | Konsisten gunakan `宝石` di `zh-CN` |
| **Dompet Akun** | Account Wallet | 账户钱包 | Jangan campur dengan Kas Negara |
| **Kas Negara** | State Treasury | 国库 | Konsisten di Top Bar, Shop, & Ekonomi |
| **Presiden** | President | 总统 | Wajib lewat key terjemahan saat interpolasi |
| **Dewan Keamanan Tetap PBB** | UN Permanent Security Council | 联合国安理会常任理事国 | — |
| **Bencana Alam** | Natural Disaster | 自然灾害 | — |
| **Pandemi & Epidemi** | Pandemic & Epidemic | 瘟疫与流行病 | — |
| **Pemberontakan** | Rebellion | 叛乱 | — |
| **Beli Sekarang** | Buy Now | 立即购买 | CTA standar Shop |

---

## 4. Daftar Temuan Dikelompokkan Berdasarkan Akar Masalah

1. **Akar Masalah #1 — String UI & Katalog Shop Hardcoded Bahasa Indonesia (Blocker)**
   - **Lokasi**: `shopModals.tsx`, `premiumItems.tsx`, `premiumItemsStorage.ts`, `discountItems.tsx`, `LoadGameOfferModal.tsx`, `ShopPaymentFlow.tsx`, `shopCatalog.ts`, `apps/api-server/src/routes/shop.rs`.
   - **Perbaikan**: Kirim `packageId` + `nameKey` dari server; pindahkan seluruh label (`Dompet Akun`, `Kas Negara`, `Beli Sekarang`, nama/deskripsi 7 item premium & 4 paket diskon, pesan error API via error code) ke `side_shop.*` di semua 8 locale.
2. **Akar Masalah #2 — Nilai Master Data DB/JSON Dirender Mentah (High)**
   - **Lokasi**: Top bar (`KONSERVATISME`, `ISLAM`, `KABUL`) dan tabel profil negara.
   - **Perbaikan**: Petakan `ideologi` dan `agama` ke dictionary key (`ideology.conservatism`, `religion.islam`); sediakan lookup nama ibu kota/negara per locale.
3. **Akar Masalah #3 — 91 Pemakaian Hardcoded `toLocaleString('id-ID')` (Medium)**
   - **Lokasi**: 91 lokasi di `apps/src/` (termasuk `shopCoinsItems.tsx`, `shopGemsItems.tsx`, `premiumItems.tsx`, `discountItems.tsx`, `LoadGameOfferModal.tsx`, `ShopPaymentFlow.tsx`).
   - **Perbaikan**: Buat helper terpusat `formatLocalizedNumber(value, language)` dan `formatIdrCurrency(value, language)` berbasis `Intl.NumberFormat(language)`.
4. **Akar Masalah #4 — Interpolasi Gelar `"Presiden"` di Tutorial & Teks Inggris di Achievement (High)**
   - **Lokasi**: `apps/src/app/page/tutorials_menu/` dan `apps/src/app/page/menus/mission/missionModals.tsx`.
   - **Perbaikan**: Ganti literal `"Presiden"` dengan `t('common.president')` (`总统` di `zh-CN`) dan pastikan semua judul/deskripsi achievement membaca key terjemahan.
5. **Akar Masalah #5 — Key Hilang, Identik, & Mismatch Variabel di JSON Locale (Medium)**
   - **Lokasi**: `zh-CN/menu_utama.json` (7 identik), `zh-CN/detail_negara/detail_negara_ai/main.json` (2 hilang, 1 identik), `zh-CN/navigasi_menu/ekonomi_menu/perdagangan.json` (1 hilang).
   - **Perbaikan**: Lengkapi key hilang & samakan placeholder `{var}` di semua 8 locale, lalu kunci dengan skrip CI `audit_i18n.py`.

---

## 5. Hal yang Sengaja Tidak Diterjemahkan
- **Nama Merek & Unit Khusus**: `Neosantara`, `NEO`, `XP`, `QRIS`, `GoPay`, `ShopeePay`, `BCA`, `BNI`, `BRI`, `Permata`, `CIMB`, `Midtrans`.
- **Kode ISO Negara & Nama Ibu Kota di Peta WebGL (`CAPITALS_DATA`)**: Dapat dipertahankan Latin pada layer peta jika belum ada dataset koordinat CJK *(perlu konfirmasi user apakah label kota di peta & sub-label ibu kota di carousel ingin dilokalkan ke `zh-CN` juga)*.

---

## 6. Batas Audit
- Konten pihak ketiga (halaman/simulator Midtrans, popup login Google OAuth, dialog native OS) berada di luar kendali lokalisasi aplikasi.
- Crawl runtime Playwright otomatis penuh terhadap seluruh 9 menu navigasi dan semua state error belum dijalankan pada Fase 1 (direncanakan sebagai penjaga otomatis di Fase 3).
