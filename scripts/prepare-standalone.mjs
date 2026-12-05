import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const appsDir = path.join(rootDir, "apps");
const standaloneDir = path.join(appsDir, ".next", "standalone");

const targetAppDir = existsSync(path.join(standaloneDir, "apps", "server.js"))
  ? path.join(standaloneDir, "apps")
  : path.join(standaloneDir, "neosantara", "apps");

console.log("Menggunakan target standalone apps:", targetAppDir);

// 1. Salin apps/public
const publicSrc = path.join(appsDir, "public");
const publicDst = path.join(targetAppDir, "public");
if (existsSync(publicSrc)) {
  console.log(`Menyalin ${publicSrc} -> ${publicDst}`);
  cpSync(publicSrc, publicDst, { recursive: true });
}

// 2. Salin apps/.next/static
const staticSrc = path.join(appsDir, ".next", "static");
const staticDst = path.join(targetAppDir, ".next", "static");
if (existsSync(staticSrc)) {
  console.log(`Menyalin ${staticSrc} -> ${staticDst}`);
  cpSync(staticSrc, staticDst, { recursive: true });
}

// 3. Salin apps/data/ (hanya database SQLite master, tanpa file WAL/SHM/runtime)
const dataSrc = existsSync(path.join(appsDir, "data"))
  ? path.join(appsDir, "data")
  : path.join(rootDir, "data");
const dataDst = path.join(standaloneDir, "data");
if (existsSync(dataSrc)) {
  console.log(`Menyalin ${dataSrc} -> ${dataDst}`);
  cpSync(dataSrc, dataDst, {
    recursive: true,
    filter: (src) => {
      const base = path.basename(src).toLowerCase();
      return !base.endsWith("-wal") && !base.endsWith("-shm") && !base.includes("runtime.db");
    },
  });
  // Bersihkan tabel transaksi/runtime dari salinan master DB agar data uji/user tidak terbundel ke .exe
  const copiedMasterDb = path.join(dataDst, "neosantara_master.db");
  if (existsSync(copiedMasterDb)) {
    try {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(copiedMasterDb);
      for (const tbl of ["orders", "wallets", "wallet_ledger", "user_entitlements", "payment_audit_logs", "game_saves"]) {
        db.exec(`DELETE FROM ${tbl}`).toString?.();
      }
      db.close();
    } catch {
      // Tabel runtime mungkin belum ada pada DB bersih
    }
  }
}

// 4. Pastikan file environment tidak tertinggal di output standalone dari build lama.
for (const envPath of [
  path.join(targetAppDir, ".env"),
  path.join(targetAppDir, ".env.local"),
  path.join(standaloneDir, ".env"),
  path.join(standaloneDir, ".env.local"),
]) {
  if (existsSync(envPath)) {
    rmSync(envPath);
  }
}

// 5. Salin favicon resmi ke root icon
const faviconSrc = path.join(appsDir, "src", "app", "favicon.ico");
const iconDst = path.join(rootDir, "app-icon.ico");
if (existsSync(faviconSrc)) {
  cpSync(faviconSrc, iconDst);
}

console.log("Persiapan standalone Next.js selesai.");
