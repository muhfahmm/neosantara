# Laporan Audit UI/UX & Design System — Neosantara (Fase 1: Read-Only)

**Tanggal:** 5 Desember 2026  
**Cakupan:** 372 file `.tsx` dan 11 file `.css` di `apps/src/`  
**Stack UI:** Next.js 16 (App Router), React 19, Tailwind CSS, CSS Custom Properties (`apps/src/app/page/root_design/rootColors.css`, `modalResponsiveTokens.css`), `lucide-react` (272 file), `framer-motion` (2 file).

---

## 1. Ringkasan Eksekutif

Neosantara sudah memiliki fondasi design token yang baik di `apps/src/app/page/root_design/rootColors.css` (`:root` dark & `:root[data-theme='light']` dengan `--root-color-*` dan `--root-radius-*`), serta pola modal bersama (`NotebookModalWrapper` & `RootInfoModalHeader`) dan satu library ikon utama (`lucide-react`). Namun, implementasi di 372 komponen `.tsx` banyak mem-bypass token tersebut sehingga muncul fragmentasi visual, z-index arms race, teks mikro di bawah batas keterbacaan, dan warna hardcoded yang merusak tema terang.

### Skor Konsistensi per Kategori (0–100)
| Kategori | Skor | Ringkasan |
| :--- | :---: | :--- |
| **Warna & Theming** | **42 / 100** | Token `:root` ada, tetapi 189 warna hex hardcoded dipakai langsung (merusak light mode) |
| **Tipografi & Hierarki** | **38 / 100** | 1.599 pemakaian ukuran font mikro arbitrary (`text-[5.5px]` s.d. `text-[11px]`) |
| **Elevasi & Z-Index** | **35 / 100** | 98 variasi `shadow-*` dan 43 nilai arbitrary `z-[...]` hingga `z-[2147483647]` |
| **Radius & Spacing** | **62 / 100** | Mayoritas `rounded-xl`/`rounded-lg`, namun masih tersebar di 19 variasi radius |
| **Ikonografi & Motion** | **70 / 100** | Konsisten memakai `lucide-react` (272 file), tetapi masih ada emoji sebagai ikon & 163 `scale` |
| **Aksesibilitas (A11y)** | **45 / 100** | Banyak `outline-none` tanpa `focus-visible`, target sentuh < 44px, `prefers-reduced-motion` minim |
| **Skor Keseluruhan** | **49 / 100** | Fondasi token kuat, tetapi penegakan di level komponen masih lemah |

### 3 Masalah Terbesar
1. **Perang `z-index` Arbitrary (43 nilai unik, hingga `z-[2147483647]`)**: `z-[200]` (34x), `z-[100000001]` (24x), `z-[2147483647]` (6x), `z-[99999999]` (4x), `z-[500000]` (4x), `z-[100000]`, `z-[100020]` membuat tumpukan modal/toast/overlay rapuh dan sulit diprediksi.
2. **189 Warna Hex Hardcoded Mem-bypass `rootColors.css`**: Warna seperti `#0EA5E9` (51x), `#F97316` (49x), `#00FFAA` (46x), `#38BDF8` (36x), `#EF4444` (34x), `#051111` (26x) ditulis langsung di TSX/inline style, membuat mode terang (`:root[data-theme='light']`) tidak konsisten.
3. **Epidemi Teks Mikro Arbitrary (1.599 kemunculan `text-[5.5px]`–`text-[11px]`)**: `text-[10px]` (857x), `text-[9px]` (363x), `text-[11px]` (282x), `text-[8px]` (75x), `text-[7px]` (12x) menurunkan keterbacaan di laptop/mobile dan melanggar praktik baik aksesibilitas.

---

## 2. Tabel Inventaris Nilai Visual

| Properti | Variasi Unik | Nilai Terbanyak (Pemakaian) | Standar yang Direkomendasikan |
| :--- | :---: | :--- | :--- |
| **Border Radius** | **19** | `rounded-xl` (790), `rounded-lg` (441), `rounded-full` (385), `rounded` (181), `rounded-2xl` (164), `rounded-md` (99), `rounded-sm` (67) | 4 level: `sm` (`6px`), `md` (`8px`), `lg` (`12px`), `full` (`9999px`) |
| **Box Shadow / Elevasi** | **98** | `shadow-sm` (195), `shadow-md` (176), `shadow-lg` (106), `shadow` (68), `shadow-inner` (62), `shadow-2xl` (57), `shadow-root` (30) | 4 level: `elevation-0` (none), `elevation-1` (card), `elevation-2` (popover/dropdown), `elevation-3` (modal) |
| **Z-Index** | **49** (6 standar + 43 arbitrary) | `z-10` (231), `z-[200]` (34), `z-[100000001]` (24), `z-20` (30), `z-50` (19), `z-[70]` (18), `z-[2147483647]` (6) | 6 token semantik: `base (0)`, `hud (20)`, `sticky (30)`, `dropdown (40)`, `modal (50)`, `toast (60)` |
| **Warna Hex Hardcoded** | **189** | `#0EA5E9` (51), `#F97316` (49), `#00FFAA` (46), `#38BDF8` (36), `#EF4444` (34), `#10B981` (32), `#FBBF24` (28), `#051111` (26) | 100% via `--root-color-*` (canvas, surface, surface-hover, text, body, muted, accent, success, warning, danger, info) |
| **Tipografi Arbitrary** | **13** | `text-[10px]` (857), `text-[9px]` (363), `text-[11px]` (282), `text-[8px]` (75), `text-[12px]` (19), `text-[7px]` (12) | Minimal `12px` (`text-xs`) untuk caption/badge, `14px` (`text-sm`) untuk body, `16px–24px` untuk heading |
| **Durasi Transisi** | **7** | `duration-150` (62), `duration-200` (34), `duration-300` (25), `duration-500` (14), `duration-700` (8) | 3 token: `fast (150ms)`, `normal (200ms)`, `slow (300ms)` |
| **Ikon & Animasi** | **2 lib + emoji** | `lucide-react` (272 file), `framer-motion` (2 file), emoji di JSX (15+ lokasi) | Standarkan `lucide-react` (`16px` / `20px` / `24px`), hapus emoji sebagai ikon UI |
| **Tinggi Interaktif** | Beragam | `h-10` (69), `h-8` (58), `h-11` (49), `h-6` (127) | `sm: 36px`, `md: 40px`, `lg/touch: 44px` (`h-11`) |

---

## 3. Daftar Temuan (Diurutkan Severity)

### UI-001 — Perang `z-index` Arbitrary Tanpa Skala Layering
- **Kategori**: Inkonsistensi Sistem | **Severity**: **Critical**
- **Lokasi**: `apps/src/app/page/menus/shop/shopModals.tsx:146,378` (`z-[100000]`), `apps/src/app/page/menus/shop/LoadGameOfferModal.tsx:157` (`z-[100020]`), dan 41 nilai arbitrary lain (`z-[200]` 34x, `z-[100000001]` 24x, `z-[2147483647]` 6x).
- **Yang ditemukan**: Penggunaan angka `z-[...]` raksasa yang saling menimpa antar modal, tutorial, dan overlay.
- **Kenapa bermasalah**: Setiap fitur baru terpaksa menaikkan z-index lebih tinggi lagi; menyebabkan bug modal tertutup overlay lain atau tooltip tidak muncul.
- **Perbaikan yang disarankan**: Definisikan token `--root-z-hud`, `--root-z-dropdown`, `--root-z-modal`, `--root-z-modal-top`, `--root-z-toast` di `rootColors.css` dan ganti seluruh `z-[...]` arbitrary.

### UI-002 — 189 Warna Hex Hardcoded Mem-bypass `rootColors.css` (Light Mode Rusak)
- **Kategori**: Inkonsistensi Sistem / AI Slop | **Severity**: **Critical**
- **Lokasi**: `apps/src/app/page/menus/shop/premiumItems.tsx:24-75`, `apps/src/app/page/menus/shop/discountItems.tsx:24-65`, `apps/src/app/page/map_system/map-system.tsx:14800` (`#00FFAA`), serta 180+ variasi hex lain (`#0EA5E9`, `#38BDF8`, `#F59E0B`, `#051111`, `#142A2A`).
- **Yang ditemukan**: Warna aksen, status, dan teks ditulis sebagai hex/Tailwind palette hardcoded (`text-slate-400`, `bg-slate-800`, `#020617`) padahal `rootColors.css` sudah menyediakan `:root[data-theme='light']`.
- **Kenapa bermasalah**: Saat user mengaktifkan Light Mode, komponen dengan `bg-slate-800` atau `text-slate-300` tetap gelap/kontrasnya hancur.
- **Perbaikan yang disarankan**: Ganti warna hardcoded dengan token semantik `--root-color-surface`, `--root-color-text`, `--root-color-accent`, `--root-color-success`, `--root-color-warning`, `--root-color-danger`.

### UI-003 — Penggunaan 1.599 Ukuran Font Mikro Arbitrary (`5.5px` – `11px`)
- **Kategori**: Tipografi & Aksesibilitas | **Severity**: **High**
- **Lokasi**: `apps/src/app/page/map_system/pilih-negara/pilih-negara.tsx:754` (`text-[7px] lg:text-[8px] xl:text-[9px]`), `apps/src/app/page/map_system/map-system.tsx:14788` (`text-[9px]`), dan 1.590+ lokasi `text-[10px]` / `text-[11px]`.
- **Yang ditemukan**: Teks label, badge, dan angka penting menggunakan ukuran `7px–10px`.
- **Kenapa bermasalah**: Sulit dibaca pada layar laptop 1080p maupun mobile, serta gagal memenuhi pedoman keterbacaan WCAG.
- **Perbaikan yang disarankan**: Tetapkan batas bawah tipografi `11px` hanya untuk micro-badge sekunder dan `12px` (`text-xs`) untuk label utama; petakan ke skala tipografi standar.

### UI-004 — 98 Variasi `shadow-*` dan Efek Neon Glow Berlebihan
- **Kategori**: Inkonsistensi Sistem / AI Slop | **Severity**: **High**
- **Lokasi**: `apps/src/app/page/map_system/map-system.tsx:14800` (`shadow-[0_0_6px_#00FFAA]`), `apps/src/app/page/menus/shop/premiumItems.tsx:64`, `apps/src/app/page/menus/shop/LoadGameOfferModal.tsx`, serta 90+ kelas shadow berbeda.
- **Yang ditemukan**: Kombinasi `rounded-2xl + shadow-* + colored glow` muncul di banyak kartu tanpa hierarki elevasi yang konsisten.
- **Kenapa bermasalah**: Membuat UI terasa generik ("AI-generated"), ramai secara visual, dan tidak membedakan mana elemen datar vs mengambang.
- **Perbaikan yang disarankan**: Sederhanakan menjadi 4 token elevasi (`--root-shadow-0` s.d. `--root-shadow-3`) dan batasi glow hanya pada 1 elemen fokus/CTA utama.

### UI-005 — `outline-none` Tanpa Pengganti `focus-visible` pada Input & Kontrol Modal
- **Kategori**: Aksesibilitas & State UX | **Severity**: **High**
- **Lokasi**: `apps/src/app/page/detail_negara/2_geopolitik/1_beri_tentara/beriTentaraModals.tsx:612`, `apps/src/app/page/detail_negara/2_geopolitik/2_beri_hadiah/beriHadiahModals.tsx:267`, `apps/src/app/page/detail_negara/2_geopolitik/3_tingkatkan_hubungan/tingkatkanHubunganModals.tsx:174`, `apps/src/app/page/detail_negara/3_operasi_militer/2_spionase/RekrutMataMataModal.tsx:109`, `apps/src/app/page/detail_negara/3_operasi_militer/3_sabotase/RekrutPenyabotModal.tsx:110` (15+ file).
- **Yang ditemukan**: Fokus keyboard bawaan browser dihapus dengan `outline-none` tanpa `focus-visible:ring-2`.
- **Kenapa bermasalah**: Pengguna keyboard tidak bisa melihat elemen mana yang sedang aktif/terfokus (pelanggaran WCAG 2.4.7).
- **Perbaikan yang disarankan**: Tambahkan utilitas/rule global `:focus-visible { outline: 2px solid var(--root-color-accent); outline-offset: 2px; }` di `globals.css` dan hapus `outline-none` yang tidak punya `focus-visible:ring`.

### UI-006 — Emoji Dipakai sebagai Ikon UI (Pola AI Slop)
- **Kategori**: Pola AI Slop | **Severity**: **Medium**
- **Lokasi**: `apps/src/app/page/detail_negara/1_informasi_umum/2_pakta_non_agresi/paktaNonAgresiModals.tsx:39`, `apps/src/app/page/detail_negara/1_informasi_umum/4_perjanjian_dagang/BuildTradeModal.tsx:36`, `apps/src/app/page/detail_negara/3_operasi_militer/operasi_militer.tsx:298,330`, `apps/src/app/page/detail_negara/3_operasi_militer/6_minta_serang_negara/mintaSerangNegaraModals.tsx:155`, `apps/src/app/page/map_system/map-system.tsx:2960,2986,3003`.
- **Yang ditemukan**: Emoji Unicode digunakan sebagai pengganti ikon di tombol/header padahal 272 file lain sudah memakai `lucide-react`.
- **Kenapa bermasalah**: Rendering emoji berbeda antar OS (Windows/macOS/Android) dan merusak konsistensi gaya ikon vektor `lucide-react`.
- **Perbaikan yang disarankan**: Ganti emoji ikon UI dengan ikon `lucide-react` berukuran standar (`16px` / `20px`). *(Perlu konfirmasi untuk emoji bendera negara di `pilih-negara.tsx` jika memang disengaja sebagai fallback bendera.)*

### UI-007 — Efek `hover:scale` / `active:scale` Seragam Berlebihan & Minim `prefers-reduced-motion`
- **Kategori**: Pola AI Slop & Aksesibilitas | **Severity**: **Medium**
- **Lokasi**: Tersebar di **163 lokasi** (`hover:scale-*` / `active:scale-*`); dukungan `prefers-reduced-motion` hanya ditemukan di **3 file**.
- **Yang ditemukan**: Banyak tombol dan kartu memakai animasi scale seragam tanpa menghormati preferensi reduced motion sistem operasi.
- **Kenapa bermasalah**: Memicu ketidaknyamanan bagi pengguna sensitif gerak dan terasa repetitif.
- **Perbaikan yang disarankan**: Tambahkan global media query `@media (prefers-reduced-motion: reduce)` di `globals.css` untuk menonaktifkan transisi/animasi non-esensial.

### UI-008 — Target Sentuh Tombol di Bawah 44px pada Kontrol HUD & Modal
- **Kategori**: Aksesibilitas & Responsif | **Severity**: **Medium**
- **Lokasi**: `apps/src/app/page/map_system/map-system.tsx:14788` (`w-6 h-6` = 24px untuk tombol kecepatan), dan 127 pemakaian `h-6` / 58 pemakaian `h-8` pada kontrol interaktif.
- **Yang ditemukan**: Beberapa tombol kontrol utama berukuran 24–32px.
- **Kenapa bermasalah**: Sulit disentuh akurat pada perangkat layar sentuh / Android Tauri.
- **Perbaikan yang disarankan**: Pastikan tombol interaktif utama minimal `min-h-[40px]` di desktop dan `min-h-[44px]` pada breakpoint mobile/touch.

### Yang Sudah Baik & Konsisten
- **Satu sumber token warna & tema**: `apps/src/app/page/root_design/rootColors.css` sudah terstruktur dengan `:root` dan `:root[data-theme='light']`.
- **Satu library ikon dominan**: `lucide-react` dipakai konsisten di 272 file (tidak campur `react-icons` atau `heroicons`).
- **Pembungkus modal seragam**: `NotebookModalWrapper` dan `RootInfoModalHeader` sudah menjadi standar mayoritas modal utama.
- **Tidak ditemukan `div onClick` polos pada pola umum** (mayoritas sudah menggunakan `<button type="button">`).

---

## 4. Proposal Design Tokens Minimal

Tambahkan / rapikan di `apps/src/app/page/root_design/rootColors.css`:

```css
:root {
  /* 1. Radius (4 level) */
  --ds-radius-sm: 6px;
  --ds-radius-md: 8px;
  --ds-radius-lg: 12px;
  --ds-radius-full: 9999px;

  /* 2. Elevasi (0-3) */
  --ds-shadow-0: none;
  --ds-shadow-1: 0 2px 8px rgb(0 0 0 / 18%);
  --ds-shadow-2: 0 8px 24px rgb(0 0 0 / 28%);
  --ds-shadow-3: 0 16px 48px rgb(0 0 0 / 42%);

  /* 3. Spacing (skala 4/8px) */
  --ds-space-1: 4px;
  --ds-space-2: 8px;
  --ds-space-3: 12px;
  --ds-space-4: 16px;
  --ds-space-6: 24px;

  /* 4. Z-Index (6 level semantik) */
  --ds-z-base: 0;
  --ds-z-hud: 20;
  --ds-z-sticky: 30;
  --ds-z-dropdown: 40;
  --ds-z-modal: 50;
  --ds-z-toast: 60;

  /* 5. Tipografi */
  --ds-text-xs: 0.75rem;   /* 12px - minimum label/badge */
  --ds-text-sm: 0.875rem;  /* 14px - body */
  --ds-text-base: 1rem;    /* 16px - subheading */
  --ds-text-lg: 1.25rem;   /* 20px - modal title */

  /* 6. Durasi Transisi */
  --ds-duration-fast: 150ms;
  --ds-duration-normal: 200ms;
  --ds-duration-slow: 300ms;
}
```

---

## 5. Rencana Perbaikan Berurutan (Dampak Terbesar × Usaha Terkecil)

| Tahap | Fokus Perbaikan | Estimasi File | Usaha |
| :---: | :--- | :---: | :---: |
| **Tahap 1** | Rapikan token di `rootColors.css` & `globals.css` (tambah skala `--ds-z-*`, `--ds-shadow-*`, global `:focus-visible`, dan `@media (prefers-reduced-motion: reduce)`) | **2 file** | **S** |
| **Tahap 2** | Standarkan `z-index` seluruh modal & overlay dari 43 nilai arbitrary ke 6 token semantik | **~25 file** | **M** |
| **Tahap 3** | Ganti warna hex hardcoded di menu Shop & Modal utama (`premiumItems`, `discountItems`, `LoadGameOfferModal`, `ShopPaymentFlow`) ke token `--root-color-*` agar Light/Dark mode konsisten | **~15 file** | **M** |
| **Tahap 4** | Perbaiki `outline-none` tanpa `focus-visible` dan ganti emoji ikon UI ke `lucide-react` | **~20 file** | **S–M** |
| **Tahap 5** | Naikkan ukuran teks mikro kritis (`text-[7px]`–`text-[9px]`) ke minimal `11px–12px` & perbesar target sentuh tombol HUD mobile | **~30 file** | **M–L** |
