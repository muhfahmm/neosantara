Neosantara

Neosantara adalah game simulasi pemerintahan dan geopolitik berbasis negara. Pemain memilih negara dari peta dunia, mengelola kebijakan domestik dalam simulasi berbasis waktu, serta berinteraksi dengan negara lain (NPC) melalui diplomasi, perdagangan, organisasi internasional, hingga konflik militer.

Fitur Utama

9 Pilar Navigasi Pemerintahan

Kepuasan: Pemantauan kepuasan masyarakat dan kebijakan peningkatan stabilitas.

Populasi: Simulasi pertumbuhan dan dinamika demografi penduduk.

Produksi & Konsumsi: Pengelolaan kelistrikan nasional dan industri pangan.

Ekonomi: Pajak, perdagangan, pinjaman, pendapatan (mata uang NEO), harga/daya beli, subsidi, dan sistem ekonomi.

Pembangunan: Produksi material, fasilitas umum, serta hunian dan permukiman.

Pertahanan: Operasi serangan, intelijen, wilayah pendudukan, armada, dan ICBM.

Geopolitik: PBB, kedutaan, organisasi internasional, dan hubungan bilateral.

Sosial & Budaya: Agama, ideologi, dan doktrin keterbukaan.

Kementerian: Pengelolaan struktur dan tampilan kementerian.

Sistem Permainan Pendukung

Peta Dunia Interaktif: Menampilkan negara, ibu kota, provinsi, dan hubungan diplomatik dengan tata letak adaptif.

Simulasi NPC & Geopolitik: Negara NPC mengelola pemerintahan, ekonomi, pertahanan, dan merespons peristiwa global maupun bencana.

Pasar & Perdagangan: Histori harga, volume transaksi, serta dampak perang atau embargo.

Umpan Aktivitas: Berita, inbox, notifikasi, misi, reward, penelitian, shop, tutorial interaktif, dan dukungan lokalisasi.

Arsitektur & Tech Stack

Lapisan

Teknologi

Frontend & UI

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Headless UI, Framer Motion, Lucide React

Backend & API

Next.js API Routes, Rust + Axum (/api/* opsional sebagai proxy target)

Simulasi & Komputasi

TypeScript, Rust / WebAssembly (WASM), Web Workers

Database & Storage

SQLite (apps/data/neosantara_master.db), JSON/TS assets, IndexedDB (snapshot pemulihan lokal)

Autentikasi & Save

Firebase Authentication (Web & Google Play Games untuk Android Tauri)

Packaging

Electron (Desktop/Windows), Tauri 2 (Desktop & Android dev)

Penyimpanan & Pemulihan

Cloud Save (game_saves): Terikat dengan UID Firebase, mendukung multi-slot, manajemen versi, kunci idempotensi, dan deteksi konflik antarperangkat.

Pemulihan Lokal (IndexedDB): Snapshot state aktif disimpan otomatis setiap 5 menit saat ada perubahan dan ketika halaman ditutup/dimuat ulang (terpisah dari cloud save).

Struktur Direktori

├── apps/
│   ├── api-server/          # Backend alternatif berbasis Rust/Axum
│   ├── data/                # Database master SQLite (neosantara_master.db)
│   ├── src-tauri/           # Konfigurasi shell Tauri & proyek Android
│   └── src/
│       ├── app/api/         # Next.js API route handlers
│       ├── app/logic/       # Logika ekonomi, populasi, NPC, dan state game
│       ├── app/page/        # Halaman, peta interaktif, navigasi, modal, tutorial
│       ├── lib/             # Utilitas DB, cache, Firebase, rate limit
│       └── wasm/            # Binding & modul komputasi WebAssembly
├── json/                    # Registry dan data permainan tambahan
└── scripts/                 # Skrip Electron dan utilitas build


Konfigurasi Lingkungan

Salin apps/.env.example menjadi apps/.env.local dan sesuaikan variabel berikut sesuai target:

Firebase Client Config: Diperlukan untuk autentikasi login di klien.

Firebase Service Account JSON: Khusus server (jangan dipublikasikan).

API_SERVER_URL: URL layanan API Rust lokal (jika Next.js bertindak sebagai proxy).

SQLITE_DB_PATH: Path ke file database SQLite.

NEXT_PUBLIC_API_URL: Endpoint backend jarak jauh untuk build statis Tauri.

Kredensial Tambahan: Konfigurasi Google/Play Games untuk Android dan sertifikat code-signing untuk distribusi installer Windows.

Keamanan: Jangan pernah menyimpan rahasia server, service-account JSON, atau sertifikat code-signing di dalam source code, variabel NEXT_PUBLIC_*, maupun paket aplikasi klien.

Menjalankan & Membangun Aplikasi

Jalankan perintah berikut dari direktori root repositori:

Pengembangan (Development)

# Menjalankan aplikasi desktop (mode dev)
npm run dev

# Menjalankan aplikasi web Next.js
npm run dev:web

# Menjalankan layanan API Rust/Axum
npm run api:dev


Pengujian & Pemeriksaan Backend Rust

npm run api:check
npm run api:test


Build Produksi

# Build frontend Next.js
npm run build -w frontend

# Build installer desktop Windows (Electron)
# Membutuhkan sertifikat code-signing via environment/secret
npm run electron:build

# Build frontend statis untuk Tauri (output di apps/out)
npm run tauri:build-frontend -w frontend


Pengembangan Android (Tauri 2)

# Persiapan proyek Android
npm run tauri:android:prepare

# Menjalankan di perangkat Android terhubung
npm run tauri:android:dev


Catatan Android: Alur pengembangan Android saat ini menjalankan frontend dan API dari mesin pengembang (bukan APK mandiri tanpa server) serta memerlukan konfigurasi SDK/JDK sesuai standar proyek.
