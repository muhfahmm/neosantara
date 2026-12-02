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

// 3. Salin apps/data/ (database SQLite master)
const dataSrc = existsSync(path.join(appsDir, "data"))
  ? path.join(appsDir, "data")
  : path.join(rootDir, "data");
const dataDst = path.join(standaloneDir, "data");
if (existsSync(dataSrc)) {
  console.log(`Menyalin ${dataSrc} -> ${dataDst}`);
  cpSync(dataSrc, dataDst, { recursive: true });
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
