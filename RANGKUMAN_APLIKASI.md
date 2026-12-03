# Rangkuman Aplikasi Neosantara

## Gambaran umum

**Neosantara** adalah game simulasi pemerintahan dan geopolitik berbasis negara. Pemain memilih negara, mengelola kebijakan dalam permainan berbasis waktu, dan berinteraksi dengan negara lain melalui diplomasi, perdagangan, organisasi internasional, serta konflik militer. Perkembangan negara dipengaruhi oleh anggaran, populasi, produksi, layanan publik, kepuasan, dan keputusan negara-negara non-pemain (NPC).

Aplikasi memiliki antarmuka web berbasis Next.js dan juga integrasi aplikasi desktop. Kode Tauri mencakup konfigurasi desktop serta Android; alur pengembangan Android yang didokumentasikan saat ini menjalankan frontend dan API di komputer pengembang, sehingga bukan APK mandiri yang bekerja tanpa server.

## Alur permainan

1. Pemain membuka menu utama, lalu memulai permainan baru atau melanjutkan permainan tersimpan.
2. Untuk permainan baru, pemain memilih negara dari peta dunia.
3. Di dalam permainan, pemain memantau negara dan dunia melalui peta taktis, panel informasi, notifikasi, berita, serta menu-menu pemerintahan.
4. Pemain mengubah kebijakan dan mengambil tindakan; waktu simulasi bergerak dan memicu pembaruan kondisi negara serta aktivitas NPC.
5. Permainan dapat disimpan ke akun atau dipulihkan dari snapshot lokal jika sesi terganggu.

Antarmuka memiliki menu pengaturan, kredit, bantuan/tutorial, serta menu jeda yang mencakup simpan, muat, mulai ulang, pengaturan, pintasan, dan autentikasi.

## Fitur permainan

Navigasi utama di dalam permainan dibagi ke sembilan kelompok:

- **Kepuasan:** ringkasan kepuasan masyarakat dan tindakan untuk meningkatkannya.
- **Populasi:** ringkasan jumlah penduduk dan simulasi perubahan populasi.
- **Produksi & konsumsi:** kelistrikan nasional dan industri pangan.
- **Ekonomi:** perdagangan, pajak, pinjaman, pendapatan, daya beli/harga, dan sistem ekonomi.
- **Pembangunan:** produksi material, fasilitas umum, serta hunian dan permukiman.
- **Pertahanan:** operasi serangan, intelijen, wilayah yang direbut, armada, dan ICBM.
- **Geopolitik:** PBB, kedutaan, organisasi internasional, dan hubungan bilateral.
- **Sosial & budaya:** agama, ideologi, serta doktrin keterbukaan.
- **Kementerian:** pengelolaan dan tampilan kementerian.

Fitur lain yang terhubung dengan permainan meliputi:

- **Peta dunia interaktif** dengan data negara, ibu kota, wilayah/provinsi, hubungan diplomatik, dan penyesuaian tampilan untuk perangkat berbeda.
- **Profil dan detail negara** yang merangkum informasi umum, kondisi geopolitik, operasi militer, serta pengembangan atau kebijakan negara.
- **Diplomasi dan hubungan bilateral,** termasuk kedutaan, bantuan, hadiah, pengiriman tentara, perjanjian perdagangan, serta permintaan dan tawaran antarnegara.
- **Perdagangan dan pasar** dengan histori harga, pencatatan volume, dan pengaruh peristiwa seperti perang atau embargo.
- **Ekonomi domestik** yang menghubungkan anggaran dalam mata uang NEO, pajak, harga barang, subsidi, produksi, stok material, konsumsi, dan dampak kebijakan terhadap penduduk.
- **Militer dan konflik** dengan operasi perang, armada, kerugian dan hasil pertempuran, pergerakan pasukan, wilayah yang direbut, bantuan pertahanan, serta operasi intelijen.
- **Simulasi negara NPC** yang mencakup indikator pemerintahan, demografi, pembangunan sipil, perdagangan, pertahanan, dan kejadian geopolitik atau bencana.
- **Berita, inbox, notifikasi, misi, reward, penelitian, dan shop** sebagai umpan informasi dan aktivitas permainan.
- **Tutorial dan lokalisasi antarmuka** melalui overlay tutorial serta sistem teks terjemahan.

Daftar di atas menggambarkan kelompok fitur yang tampak pada struktur aplikasi; ketersediaan tindakan tertentu dapat bergantung pada konteks permainan, negara, atau syarat dalam game.

## Shop dan top up

- Shop menampilkan paket NEO dan Gems dengan nominal, bonus, dan harga dalam rupiah yang ditentukan statis di kode antarmuka. Paket NEO berkisar dari 50.000 NEO seharga Rp15.000 hingga 7.000.000 NEO dengan bonus 2.450.000 seharga Rp899.000; paket Gems berkisar dari 100 Gems seharga Rp15.000 hingga 10.000 Gems dengan bonus 4.000 seharga Rp999.000.
- Tombol harga saat ini hanya memanggil callback opsional. `ShopModal` tidak memasang handler pembelian, sehingga katalog belum memulai pembayaran atau mengkreditkan NEO/Gems ke akun pemain.
- Direktori `doku_payment_nodejs` berisi contoh terpisah untuk membuat tautan checkout DOKU (dengan contoh metode QRIS) dan memeriksa status transaksi berdasarkan nomor invoice. Contoh tersebut masih memakai kredensial dan URL callback placeholder; belum terhubung ke alur shop atau mekanisme verifikasi pembayaran dan pemberian saldo di aplikasi.

## Arsitektur teknis

### Klien dan antarmuka

- **Next.js 16 App Router**, **React 19**, dan **TypeScript** membentuk aplikasi web dan halaman permainan.
- **Tailwind CSS 4**, **Lucide React**, **Headless UI**, dan **Framer Motion** digunakan untuk gaya, ikon, komponen interaksi, dan animasi.
- Halaman awal menampilkan menu utama; rute peta menjadi pintu masuk permainan setelah pemilihan negara.
- Navigasi dan modal permainan dipecah menjadi modul untuk menu negara, ekonomi, pertahanan, geopolitik, sosial-budaya, serta fitur pendukung.

### Backend dan data

- Backend Next.js menyediakan route API untuk bootstrap permainan, profil negara, perang, harga, pajak, subsidi, kedutaan, hubungan diplomatik, persyaratan produksi, serta data permainan lainnya.
- Ada pula layanan API terpisah berbasis **Rust** dengan **Axum**. Layanan ini menyediakan `/api/*`, memakai SQLite yang sama, dan dapat menjadi target proxy backend Next.js saat dikonfigurasi.
- **SQLite** menjadi penyimpanan utama untuk data referensi negara dan data terkait. Database master bernama `apps/data/neosantara_master.db`.
- Data bootstrap mencakup, antara lain, matriks hubungan antarnegara, kedutaan, perjanjian perdagangan, metadata bangunan, dan kebijakan subsidi.
- Data tambahan juga tersimpan sebagai JSON dan TypeScript di direktori `json/` serta aset data aplikasi.
- Cache respons API digunakan untuk mengurangi pembacaan data berulang.

### Simulasi dan kinerja

- Sebagian besar logika negosiasi, pertempuran, ekonomi, populasi, dan simulasi NPC ditulis dalam TypeScript.
- Beberapa jalur komputasi berat menggunakan modul **Rust/WebAssembly (WASM)** dan worker, termasuk mesin peta, simulasi NPC, waktu simulasi, dan perhitungan rute.
- Jam dan kalender simulasi mengoordinasikan perubahan harian serta efek yang bergantung pada tanggal permainan.
- Peta dunia memuat geometri dan aset peta terpisah dari komponen navigasi dan menu.

### Kemasan aplikasi

- **Electron** digunakan untuk menjalankan aplikasi desktop dan menyediakan konfigurasi build installer Windows.
- **Tauri 2** memiliki konfigurasi frontend statis untuk desktop dan dukungan proyek Android. Build desktop Tauri menghasilkan aset frontend di `apps/out`.
- Saat build Tauri, frontend statis dapat membawa snapshot baca-saja data master; operasi yang masih memerlukan backend, termasuk save akun, tetap diarahkan ke API yang dikonfigurasi.

## Akun, penyimpanan, dan pemulihan

- Google Sign-In berbasis **Firebase Authentication** tersedia di alur web. Android Tauri memiliki integrasi **Google Play Games** yang bertukar kredensial dengan Firebase.
- Permainan tersimpan pada API di tabel `game_saves` dan dikaitkan dengan UID Firebase. Endpoint simpan/muat/daftar/hapus memerlukan token akun yang diverifikasi server; data save dibatasi ke pemiliknya.
- Penyimpanan save mendukung beberapa slot, pembuatan dan penimpaan, serta metadata seperti nama save, negara, tanggal permainan, anggaran, dan detail sesi.
- Versi save, kunci idempotensi, dan pemeriksaan konflik versi digunakan untuk menangani permintaan berulang maupun perubahan dari sesi/perangkat lain.
- State permainan aktif berada di memori selama permainan dan dapat ditulis sebagai snapshot pemulihan lokal ke **IndexedDB**. Snapshot aktif ini berbeda dari save akun dan tidak disinkronkan melalui Firebase.
- Snapshot sesi aktif dicoba disimpan setiap lima menit jika state yang dilacak berubah; aplikasi juga mencoba menyimpannya saat halaman akan ditutup atau dimuat ulang.
- Data permainan warisan di `localStorage` dimigrasikan ke state baru dan dibersihkan setelah penyimpanan server berhasil. Preferensi antarmuka seperti bahasa, tema, pengaturan peta, dan volume dipisahkan dari progres permainan.

## Struktur direktori penting

| Direktori | Isi |
| --- | --- |
| `apps/src/app/page/` | Halaman, peta permainan, navigasi, modal, tutorial, dan fitur gameplay. |
| `apps/src/app/logic/` | Logika ekonomi, populasi, produksi, negara NPC, kepuasan, serta state permainan. |
| `apps/src/app/api/` | Route handler API Next.js. |
| `apps/src/lib/` | Utilitas data, cache, database, Firebase, rate limit, dan fungsi bersama. |
| `apps/api-server/` | Backend Rust/Axum dan endpoint API alternatif. |
| `apps/src-tauri/` | Konfigurasi dan kode shell Tauri, termasuk proyek Android yang dihasilkan. |
| `apps/src/wasm/` dan modul Rust dalam `apps/src/app/page/map_system/` | Binding serta implementasi komputasi WebAssembly. |
| `apps/data/` | Database SQLite master. |
| `json/` | Registry dan data permainan tambahan. |
| `scripts/` | Skrip Electron dan utilitas proses/build pada tingkat repositori. |

## Menjalankan dan membangun

Perintah berikut dijalankan dari root repositori, kecuali disebutkan lain:

| Tujuan | Perintah |
| --- | --- |
| Menjalankan aplikasi desktop dalam mode pengembangan | `npm run dev` |
| Menjalankan aplikasi web Next.js | `npm run dev:web` |
| Menjalankan layanan API Rust | `npm run api:dev` |
| Memeriksa backend Rust | `npm run api:check` |
| Menjalankan tes backend Rust | `npm run api:test` |
| Build frontend Next.js | `npm run build -w frontend` |
| Build desktop Electron Windows | `npm run electron:build` |
| Persiapan pengembangan Android Tauri | `npm run tauri:android:prepare` |
| Menjalankan aplikasi di perangkat Android terhubung | `npm run tauri:android:dev` |
| Build frontend statis untuk Tauri | `npm run tauri:build-frontend -w frontend` |

Build installer Electron Windows mewajibkan sertifikat code-signing yang disediakan melalui environment/secret yang terlindungi. Build Tauri Android untuk pengembangan mengikuti konfigurasi dan persyaratan SDK/JDK proyek.

## Konfigurasi operasional

Konfigurasi lokal diletakkan di `apps/.env.local` (gunakan `apps/.env.example` sebagai acuan). Nilai yang umum diperlukan bergantung pada target:

- Firebase client config untuk login; Firebase service-account JSON hanya untuk server dan tidak boleh dipublikasikan.
- `API_SERVER_URL` bila Next.js perlu meneruskan permintaan API ke layanan Rust lokal.
- `SQLITE_DB_PATH` untuk menentukan lokasi database SQLite.
- `NEXT_PUBLIC_API_URL` untuk build statis Tauri yang memerlukan backend jarak jauh.
- Konfigurasi Google/Play Games khusus Android, serta kredensial penandatanganan untuk distribusi desktop bila dibutuhkan.

Jangan menyimpan rahasia server atau sertifikat penandatanganan di source code, environment variable `NEXT_PUBLIC_*`, maupun paket aplikasi klien.

## Ringkasan singkat

Neosantara adalah game strategi dan simulasi negara yang memadukan peta dunia, pengelolaan pemerintahan, ekonomi, populasi, diplomasi, perdagangan, dan konflik militer. Secara teknis, game berjalan pada Next.js/React/TypeScript, memakai SQLite untuk data, Firebase untuk autentikasi save, dan memanfaatkan Rust/WASM untuk sebagian komputasi. Aplikasi dapat dijalankan sebagai web atau desktop; pengembangan Android tersedia melalui Tauri dengan dependensi server pengembangan yang didokumentasikan.
