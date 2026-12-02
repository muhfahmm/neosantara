<div align="center">

# Neosantara

### Bangun negara. Bentuk dunia.

Game simulasi pemerintahan dan geopolitik: pimpin negara pilihanmu, kelola kehidupan domestik, dan hadapi dinamika dunia yang terus berubah.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-WASM-000000?logo=rust)](https://www.rust-lang.org/)
[![GitHub stars](https://img.shields.io/github/stars/muhfahmm/neosantara?style=social)](https://github.com/muhfahmm/neosantara/stargazers)

[Jelajahi fitur](#fitur-utama) · [Jalankan aplikasi](#jalankan-aplikasi) · [FAQ](#faq)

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
- [FAQ](#faq)

## Fitur utama

<details>
<summary><strong>👥 Masyarakat & pemerintahan</strong> — kepuasan, populasi, kementerian, sosial-budaya</summary>

Pantau kepuasan dan dinamika populasi; kelola kementerian, agama, ideologi, serta kebijakan keterbukaan.

</details>

<details>
<summary><strong>📈 Ekonomi & pembangunan</strong> — anggaran, perdagangan, produksi, infrastruktur</summary>

Atur pajak, pendapatan dalam NEO, pinjaman, harga, subsidi, dan perdagangan. Kembangkan produksi pangan dan listrik, material, fasilitas umum, serta permukiman.

</details>

<details>
<summary><strong>🛡️ Pertahanan & diplomasi</strong> — militer, hubungan bilateral, organisasi dunia</summary>

Bangun armada, jalankan intelijen dan operasi militer, serta kelola wilayah yang direbut dan ICBM. Jalin hubungan melalui kedutaan, bantuan, PBB, dan organisasi internasional.

</details>

<details>
<summary><strong>🌐 Dunia dinamis</strong> — NPC, berita, notifikasi, dan peristiwa</summary>

Negara NPC menjalankan simulasi pemerintahan dan dapat bereaksi terhadap dinamika global. Berita, inbox, notifikasi, misi, penelitian, dan reward membantu pemain mengikuti perkembangan.

</details>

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

Pilih target untuk melihat perintah pengembangan:

<details>
<summary><strong>Web</strong> — jalankan Next.js di browser</summary>

```bash
npm run dev:web
```

</details>

<details>
<summary><strong>Desktop Windows</strong> — jalankan shell Electron</summary>

```bash
npm run dev
```

</details>

<details>
<summary><strong>API Rust/Axum</strong> — jalankan backend opsional</summary>

```bash
npm run api:dev
```

Jika `API_SERVER_URL` diarahkan ke server Rust lokal, skrip frontend dapat menjalankan server tersebut. Tanpa konfigurasi itu, route API Next.js tetap digunakan.

</details>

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

## FAQ

<details>
<summary><strong>Apakah Firebase wajib untuk mencoba aplikasi?</strong></summary>

Firebase diperlukan untuk autentikasi dan cloud save. Untuk mencoba antarmuka dalam pengembangan, jalankan aplikasi web tanpa konfigurasi Firebase; fitur yang memerlukan akun tetap membutuhkan setup Firebase.

</details>

<details>
<summary><strong>Apakah save lokal sama dengan cloud save?</strong></summary>

Tidak. Cloud save tersimpan melalui API dan terikat ke akun Firebase. Snapshot IndexedDB hanya untuk memulihkan sesi aktif di perangkat/browser yang sama.

</details>

<details>
<summary><strong>Apakah aplikasi Android dapat berjalan tanpa server?</strong></summary>

Panduan Android saat ini menjelaskan mode pengembangan yang memakai frontend dan API di komputer pengembang. APK mandiri tanpa server belum dinyatakan tersedia.

</details>

---

<div align="center">

Dibuat untuk penggemar strategi, pemerintahan, dan geopolitik.

</div>
