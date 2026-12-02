<div align="center">

# Neosantara

### Bangun negara. Bentuk dunia.

Game simulasi pemerintahan dan geopolitik: pimpin negara pilihanmu, kelola kehidupan domestik, dan hadapi dinamika dunia yang terus berubah.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-WASM-000000?logo=rust)](https://www.rust-lang.org/)
[![GitHub stars](https://img.shields.io/github/stars/muhfahmm/neosantara?style=social)](https://github.com/muhfahmm/neosantara/stargazers)

</div>

---

## Tentang game

Pilih negara dari peta dunia dan pimpin perkembangannya dalam simulasi berbasis waktu. Seimbangkan ekonomi, kebutuhan masyarakat, produksi, dan pembangunan; jalin hubungan dengan negara lain melalui diplomasi dan perdagangan; atau hadapi krisis geopolitik dan konflik militer.

Neosantara menggabungkan peta dunia interaktif, pengelolaan pemerintahan, simulasi negara non-pemain (NPC), serta sistem save yang dapat dipulihkan.

## Daftar isi

- [Fitur utama](#fitur-utama)
- [Teknologi](#teknologi)
- [Mulai cepat](#mulai-cepat)
- [Build dan pemeriksaan](#build-dan-pemeriksaan)
- [Konfigurasi dan keamanan](#konfigurasi-dan-keamanan)
- [Struktur repositori](#struktur-repositori)

## Fitur utama

| Bidang | Yang dapat dikelola |
| --- | --- |
| **Masyarakat** | Kepuasan, populasi, agama, ideologi, dan keterbukaan |
| **Ekonomi** | Pajak, anggaran NEO, pendapatan, pinjaman, harga, subsidi, dan perdagangan |
| **Produksi & pembangunan** | Pangan, kelistrikan, material, fasilitas umum, dan permukiman |
| **Pertahanan** | Armada, intelijen, operasi militer, wilayah yang direbut, dan ICBM |
| **Diplomasi** | Hubungan bilateral, kedutaan, PBB, organisasi internasional, dan bantuan |
| **Dunia dinamis** | Simulasi NPC, berita, inbox, notifikasi, misi, penelitian, dan peristiwa global |

Permainan juga menyediakan tutorial interaktif, antarmuka multibahasa, pengaturan, dan tampilan responsif untuk berbagai ukuran layar.

## Teknologi

| Area | Teknologi |
| --- | --- |
| Antarmuka | Next.js App Router, React, TypeScript, Tailwind CSS |
| API | Next.js Route Handlers dan layanan Rust/Axum opsional |
| Simulasi | TypeScript, Rust/WebAssembly, Web Workers |
| Data | SQLite, data JSON/TypeScript, IndexedDB untuk pemulihan lokal |
| Login & cloud save | Firebase Authentication |
| Aplikasi | Web, desktop Electron untuk Windows, serta Tauri untuk desktop dan pengembangan Android |

### Penyimpanan permainan

- **Cloud save:** beberapa slot permainan yang terikat ke akun Firebase. Operasi save memeriksa kepemilikan akun dan mendukung deteksi konflik perubahan.
- **Pemulihan sesi lokal:** snapshot sesi aktif disimpan ke IndexedDB secara terpisah dari cloud save. Snapshot diperbarui setiap lima menit saat state berubah dan saat halaman akan ditutup atau dimuat ulang.
- Android Tauri saat ini didokumentasikan untuk pengembangan dengan server frontend/API yang berjalan di komputer; jangan menganggap APK mandiri sudah tersedia.

## Mulai cepat

### Prasyarat

- Node.js dan npm
- Rust/Cargo jika menjalankan atau mengembangkan API Rust

### Instalasi

```bash
git clone https://github.com/muhfahmm/neosantara.git
cd neosantara
npm install
```

Salin `apps/.env.example` menjadi `apps/.env.local`, lalu isi konfigurasi yang diperlukan untuk targetmu. Jalankan web tanpa konfigurasi Firebase jika hanya ingin mencoba antarmuka; autentikasi dan cloud save memerlukan konfigurasi Firebase.

### Jalankan aplikasi

```bash
# Aplikasi web Next.js
npm run dev:web

# Aplikasi desktop Electron dalam mode pengembangan
npm run dev

# Layanan API Rust/Axum secara terpisah
npm run api:dev
```

Perintah `npm run dev` menjalankan desktop Electron. Untuk menjalankan Next.js di browser, gunakan `npm run dev:web`. Jika `API_SERVER_URL` diarahkan ke API Rust lokal, skrip pengembangan frontend dapat menjalankan layanan tersebut; tanpa konfigurasi itu, route API Next.js tetap digunakan.

## Build dan pemeriksaan

```bash
# Build frontend
npm run build -w frontend

# Periksa dan uji API Rust
npm run api:check
npm run api:test

# Build installer Electron untuk Windows
npm run electron:build

# Siapkan dan jalankan aplikasi di perangkat Android
npm run tauri:android:prepare -w frontend
npm run tauri:android:dev -w frontend
```

Build installer Electron Windows memerlukan sertifikat code-signing dari environment atau secret store yang aman. Pengembangan Android memerlukan Android SDK/NDK, JDK, Rust Android targets, dan perangkat/emulator yang dikonfigurasi.

## Konfigurasi dan keamanan

Konfigurasi lokal disimpan di `apps/.env.local` dan tidak boleh dikomit.

- Firebase client config dipakai untuk login di klien.
- `FIREBASE_SERVICE_ACCOUNT_JSON` adalah kredensial server; jangan pernah menaruhnya di kode klien atau variabel `NEXT_PUBLIC_*`.
- `API_SERVER_URL` dapat menunjuk ke layanan Rust lokal.
- `SQLITE_DB_PATH` dapat mengubah lokasi database SQLite.
- `NEXT_PUBLIC_API_URL` digunakan oleh frontend statis yang perlu mengakses backend terpisah.
- Rahasia OAuth, service account, dan sertifikat code-signing harus disimpan di secret store, bukan di source code atau paket klien.

Panduan setup lebih lengkap:

- [Pengembangan web, Firebase, dan build Tauri](apps/README.md)
- [Pengembangan Android](apps/ANDROID.md)
- [Backend Rust/Axum](apps/api-server/README.md)

## Struktur repositori

```text
apps/
├── api-server/    # Backend alternatif Rust/Axum
├── data/          # Database master SQLite
├── src-tauri/     # Shell Tauri dan proyek Android
└── src/
    ├── app/api/   # API Next.js
    ├── app/logic/ # Simulasi, ekonomi, populasi, dan state game
    ├── app/page/  # Peta, halaman, navigasi, dan fitur permainan
    ├── lib/       # Database, Firebase, cache, dan utilitas
    └── wasm/      # Binding WebAssembly
json/              # Registry dan data permainan
scripts/           # Skrip desktop dan build
```

Untuk ringkasan fitur dan arsitektur yang lebih detail, lihat [RANGKUMAN_APLIKASI.md](RANGKUMAN_APLIKASI.md).

---

<div align="center">

Dibuat untuk penggemar strategi, pemerintahan, dan geopolitik.

</div>
