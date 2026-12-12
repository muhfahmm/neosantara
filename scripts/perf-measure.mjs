// Pengukur alur /page -> /pilih-negara -> peta (dev atau produksi).
// Pakai: node scripts/perf-measure.mjs --port 3000 [--cold] [--out hasil.json]
// Butuh puppeteer-core dan Edge/Chrome terpasang. Angka dev bukan kinerja akhir.
import { createRequire } from "node:module";
import { existsSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const port = Number(arg("port", "3000"));
const outFile = arg("out", "");
const base = `http://localhost:${port}`;
const browserPath = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);
if (!browserPath) throw new Error("Chrome/Edge tidak ditemukan.");

const browser = await puppeteer.launch({ executablePath: browserPath, headless: "new", args: ["--no-sandbox"] });
const context = await browser.createBrowserContext();
const page = await context.newPage();
await page.setUserAgent("Mozilla/5.0 NeosantaraClient Electron");
await page.setViewport({ width: 1440, height: 900 });
const client = await page.createCDPSession();
await client.send("Network.setCacheDisabled", { cacheDisabled: false });

let phase = "page";
const requests = new Map();
const log = [];
page.on("request", (r) => requests.set(r, { phase, url: r.url().replace(base, ""), t0: Date.now() }));
page.on("requestfinished", async (r) => {
  const rec = requests.get(r);
  const res = r.response();
  if (!rec || !res) return;
  let size = 0;
  try { size = (await res.buffer()).length; } catch { /* abaikan */ }
  log.push({ ...rec, ms: Date.now() - rec.t0, status: res.status(), bytes: size, fromCache: res.fromCache() });
});

const result = { documentLoads: [] };
page.on("load", () => result.documentLoads.push(`${phase}:${page.url().replace(base, "")}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const interactiveMs = async (fn, timeout = 30000) => {
  const t0 = Date.now();
  await fn();
  return Date.now() - t0;
};

// 1. /page
phase = "page";
let t = Date.now();
await page.goto(`${base}/page`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => [...document.querySelectorAll("a, button")].some((b) => /MULAI SIMULASI/i.test(b.textContent || "")), { timeout: 30000 });
result.pageInteractiveMs = Date.now() - t;
await sleep(2500);

// 2. /pilih-negara (navigasi klien lewat tombol Mulai Simulasi)
phase = "pilih-negara";
t = Date.now();
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button, a")].find((e) => /MULAI SIMULASI/i.test(e.textContent || ""));
  b?.click();
});
await page.waitForFunction(() => location.pathname.includes("pilih-negara"), { timeout: 30000 });
await page.waitForFunction(() => Boolean(window.__neosantara_map_engine_ready), { timeout: 30000 });
result.pilihNegaraShownMs = Date.now() - t;
await sleep(2500);

// 3. Klik Mulai Simulasi -> peta interaktif
phase = "map";
await page.evaluate(() => {
  const next = document.querySelector("button.right-0");
  next?.click();
});
await sleep(600);
t = Date.now();
const clicked = await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((e) => /MULAI SIMULASI/i.test(e.textContent || "") && !e.disabled);
  b?.click();
  return Boolean(b);
});
result.startClicked = clicked;
await page.waitForFunction(() => location.pathname === "/page/map_system" && document.querySelector("canvas#map-canvas") && window.__neosantara_map_engine_ready, { timeout: 60000 }).catch(() => { result.mapTimeout = true; });
result.startToMapMs = Date.now() - t;
await sleep(3000);

result.requests = log.map(({ phase: p, url, ms, status, bytes, fromCache }) => ({ p, url, ms, status, bytes, fromCache }));
const dupes = {};
for (const r of log) dupes[r.url] = (dupes[r.url] || 0) + 1;
result.duplicateUrls = Object.fromEntries(Object.entries(dupes).filter(([, n]) => n > 1));
const byPhase = {};
for (const r of log.filter((r) => r.url.startsWith("/api/"))) byPhase[r.phase] = (byPhase[r.phase] || 0) + 1;
result.apiRequestsByPhase = byPhase;

console.log(JSON.stringify({ ...result, requests: undefined }, null, 2));
console.log("--- request (>20ms atau /api atau wasm/geojson) ---");
for (const r of result.requests.filter((r) => r.url.startsWith("/api/") || /wasm|geojson/.test(r.url) || r.ms > 150)) {
  console.log(`${r.p.padEnd(13)} ${String(r.ms).padStart(5)}ms ${String(r.bytes).padStart(9)}B ${r.status}${r.fromCache ? " cache" : ""} ${r.url.slice(0, 90)}`);
}
if (outFile) writeFileSync(outFile, JSON.stringify(result, null, 2));
await browser.close();
