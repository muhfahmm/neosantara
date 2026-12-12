import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";
import { findFreePort, isPortAvailable } from "./dev-ports.mjs";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextCli = fileURLToPath(import.meta.resolve("next/dist/bin/next"));
const apiServerDir = path.join(appDir, "api-server");
const apiBinaryPath = path.join(
  apiServerDir,
  "target",
  "debug",
  process.platform === "win32" ? "neosantara-api.exe" : "neosantara-api",
);

function parseEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const values = {};
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function readConfiguredApiServerUrl() {
  const fromEnv = process.env.API_SERVER_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");

  const envLocal = parseEnvFile(path.join(appDir, ".env.local"));
  if (envLocal.API_SERVER_URL?.trim()) {
    return envLocal.API_SERVER_URL.trim().replace(/\/+$/, "");
  }

  const envBase = parseEnvFile(path.join(appDir, ".env"));
  if (envBase.API_SERVER_URL?.trim()) {
    return envBase.API_SERVER_URL.trim().replace(/\/+$/, "");
  }

  return "";
}

function getLocalApiTarget(apiServerUrl) {
  if (!apiServerUrl) return null;
  let parsed;
  try {
    parsed = new URL(apiServerUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase();
  if (host !== "127.0.0.1" && host !== "localhost" && host !== "0.0.0.0") {
    return null;
  }
  const port = Number(parsed.port || "80");
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const bindHost = host === "localhost" ? "127.0.0.1" : host;
  const probeHost = host === "0.0.0.0" ? "127.0.0.1" : host;
  return {
    apiServerUrl,
    port,
    bindAddr: `${bindHost}:${port}`,
    healthUrl: `http://${probeHost}:${port}/health`,
  };
}

function probeHttpStatus(url, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode ?? 500));
    });
    req.setTimeout(timeoutMs, () => req.destroy());
    req.on("error", () => resolve(null));
  });
}

function warmupRequest(port, requestPath) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const req = http.get({
      hostname: "127.0.0.1",
      port,
      path: requestPath,
      headers: {
        "user-agent": "NeosantaraClient/dev-warmup",
        accept: "text/html,application/json",
      },
    }, (res) => {
      res.resume();
      res.on("end", () => resolve({
        path: requestPath,
        status: res.statusCode ?? 500,
        durationMs: Date.now() - startedAt,
      }));
    });
    req.setTimeout(30_000, () => req.destroy(new Error("warmup request timed out")));
    req.on("error", (error) => resolve({
      path: requestPath,
      status: "error",
      durationMs: Date.now() - startedAt,
      error: error.message,
    }));
  });
}

async function warmupDevServer(port, nextProcess) {
  const readyUrl = `http://127.0.0.1:${port}/api/country-data?summary=true`;
  const timeoutAt = Date.now() + 60_000;
  while (Date.now() < timeoutAt) {
    if (nextProcess.exitCode !== null) return;
    if (await probeHttpStatus(readyUrl, 1000) !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (Date.now() >= timeoutAt) {
    console.error("[dev-warmup] Next.js belum siap; warmup dilewati.");
    return;
  }

  const routes = [
    "/page/map_system/pilih-negara",
    "/page/map_system?country=Afganistan",
    "/api/game-bootstrap",
    "/api/country-data?summary=true",
    "/api/country-data?path=asia/54_afganistan.ts",
    "/api/country-data?all=true",
  ];
  console.log("[dev-warmup] Memanaskan rute utama dan API setelah Next.js siap...");
  for (const requestPath of routes) {
    const result = await warmupRequest(port, requestPath);
    console.log(`[dev-warmup] ${result.status} ${result.durationMs}ms ${result.path}`);
  }
}

function getLatestMtimeMs(targetPath) {
  if (!existsSync(targetPath)) return 0;
  const stat = statSync(targetPath);
  if (stat.isFile()) return stat.mtimeMs;
  if (!stat.isDirectory()) return 0;

  let latest = stat.mtimeMs;
  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    const entryPath = path.join(targetPath, entry.name);
    latest = Math.max(latest, getLatestMtimeMs(entryPath));
  }
  return latest;
}

function needsRustApiBuild() {
  if (!existsSync(apiBinaryPath)) return true;
  const binaryMtime = statSync(apiBinaryPath).mtimeMs;
  const latestSourceMtime = Math.max(
    getLatestMtimeMs(path.join(apiServerDir, "Cargo.toml")),
    getLatestMtimeMs(path.join(apiServerDir, "Cargo.lock")),
    getLatestMtimeMs(path.join(apiServerDir, "src")),
  );
  return latestSourceMtime > binaryMtime;
}

function buildRustApiBinary() {
  console.log("Membangun Neosantara Rust API (api-server)...");
  const result = spawnSync("cargo", ["build", "--manifest-path", "api-server/Cargo.toml"], {
    cwd: appDir,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    throw new Error(`Gagal menjalankan cargo untuk membangun Rust API: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`Build Rust API gagal dengan kode keluar ${result.status}.`);
  }
}

async function waitForApiHealth(apiProcess, healthUrl) {
  const timeoutAt = Date.now() + 30_000;
  while (Date.now() < timeoutAt) {
    if (apiProcess.exitCode !== null) {
      throw new Error(`Rust API berhenti dengan kode ${apiProcess.exitCode} sebelum siap.`);
    }
    const status = await probeHttpStatus(healthUrl, 1000);
    if (status === 200) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Rust API tidak siap dalam 30 detik pada ${healthUrl}.`);
}

function readPortArgument() {
  const index = process.argv.indexOf("--port");
  if (index === -1) return null;

  const port = Number(process.argv[index + 1]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Nilai --port harus berupa nomor port antara 1 dan 65535.");
  }
  return port;
}

function getLanIPv4Addresses() {
  const addresses = [];
  for (const [interfaceName, entries] of Object.entries(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (
        entry.internal ||
        (entry.family !== "IPv4" && entry.family !== 4) ||
        !/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(entry.address)
      ) {
        continue;
      }
      addresses.push({ interfaceName, address: entry.address });
    }
  }
  return addresses;
}

function stopChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  if (process.platform === "win32" && child.pid) {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  child.kill();
}

function pipeNextOutput(nextProcess) {
  const reset = "\u001b[0m";
  const red = "\u001b[31m";
  const ansiPattern = /\u001b\[[0-?]*[ -/]*[@-~]/g;
  let hasServedMapPage = false;
  let highlightRefreshRequestsUntil = 0;

  const writeLine = (line, destination) => {
    const plainLine = line.replace(ansiPattern, "");
    const isMapPageRequest = /\b(?:GET|HEAD)\s+\/page\/map_system(?:[?\s]|$)/.test(plainLine);
    const isRefreshSignal = /(?:Compiled in \d+(?:\.\d+)?(?:ms|s)|Fast Refresh.*(?:reload|rebuilding)|performing full reload)/i.test(plainLine);
    const isFollowupRequest = /\b(?:GET|HEAD)\s+\/(?:$|\s)|\b(?:GET|HEAD)\s+\/(?:api\/(?:game-bootstrap|country-data|building-metadata|price-data)|page\/map_system)(?:[?\s]|$)/.test(plainLine);
    const highlight = (hasServedMapPage && isRefreshSignal) ||
      (Date.now() < highlightRefreshRequestsUntil && isFollowupRequest);

    if (hasServedMapPage && isRefreshSignal) {
      highlightRefreshRequestsUntil = Date.now() + 10_000;
    }
    if (isMapPageRequest) hasServedMapPage = true;

    destination.write(highlight ? `${red}${plainLine}${reset}\n` : `${line}\n`);
  };

  for (const [stream, destination] of [
    [nextProcess.stdout, process.stdout],
    [nextProcess.stderr, process.stderr],
  ]) {
    const decoder = new StringDecoder("utf8");
    let pending = "";
    stream.on("data", chunk => {
      pending += decoder.write(chunk);
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) writeLine(line.replace(/\r$/, ""), destination);
    });
    stream.on("end", () => {
      pending += decoder.end();
      if (pending) writeLine(pending.replace(/\r$/, ""), destination);
    });
  }
}

async function main() {
  const requestedPort = readPortArgument();
  const frontendPort = requestedPort ?? (await findFreePort(3000, 3999));
  if (!(await isPortAvailable(frontendPort))) {
    throw new Error(`Port ${frontendPort} sedang digunakan.`);
  }
  const productionMode = process.env.TAURI_ANDROID_PRODUCTION === "1";
  const distDir = process.env.NEXT_DIST_DIR
    ?? (productionMode ? `.next-android-${frontendPort}` : `.next-dev-${frontendPort}`);
  const tsconfigPath = productionMode
    ? null
    : path.join(appDir, `.tsconfig-dev-${frontendPort}.json`);
  const lanAddresses = getLanIPv4Addresses();
  if (tsconfigPath) {
    writeFileSync(tsconfigPath, JSON.stringify({ extends: "./tsconfig.json" }, null, 2));
  }

  console.log(`Next.js (komputer ini): http://localhost:${frontendPort}`);
  if (lanAddresses.length > 0) {
    console.log("URL untuk perangkat lain di jaringan yang sama:");
    lanAddresses.forEach(({ interfaceName, address }) => {
      console.log(`  ${interfaceName}: http://${address}:${frontendPort}`);
    });
    if (!productionMode) {
      console.log("Buka salah satu URL LAN di HP/perangkat lain; perubahan kode akan tersinkron lewat Fast Refresh.");
    }
  } else {
    console.log("Tidak ada alamat IPv4 LAN yang terdeteksi; perangkat lain belum bisa terhubung.");
  }
  const apiServerUrl = readConfiguredApiServerUrl();
  const localApiTarget = getLocalApiTarget(apiServerUrl);
  let apiProcess = null;

  if (localApiTarget) {
    const existingHealth = await probeHttpStatus(localApiTarget.healthUrl, 1000);
    if (existingHealth === 200) {
      console.log(`Rust API (sudah berjalan): ${localApiTarget.apiServerUrl}`);
    } else {
      if (!(await isPortAvailable(localApiTarget.port))) {
        throw new Error(
          `Port ${localApiTarget.port} untuk API_SERVER_URL (${localApiTarget.apiServerUrl}) sedang digunakan oleh proses lain.`,
        );
      }
      if (needsRustApiBuild()) {
        buildRustApiBinary();
      }
      console.log(`Rust API: ${localApiTarget.apiServerUrl}`);
      apiProcess = spawn(apiBinaryPath, [], {
        cwd: appDir,
        env: {
          ...process.env,
          API_BIND_ADDR: localApiTarget.bindAddr,
        },
        stdio: "inherit",
      });
      try {
        await waitForApiHealth(apiProcess, localApiTarget.healthUrl);
      } catch (error) {
        stopChild(apiProcess);
        throw error;
      }
    }
  }

  // Set NEXT_DEV_HOST atau assetPrefix agar dev server dan client HMR rute tepat
  const nextArgs = productionMode
    ? [nextCli, "start", "--hostname", "0.0.0.0", "--port", String(frontendPort)]
    : [nextCli, "dev", "--turbopack", "--hostname", "0.0.0.0", "--port", String(frontendPort)];
  const nextProcess = spawn(
    process.execPath,
    nextArgs,
    {
      cwd: appDir,
      env: {
        ...process.env,
        NEXT_DIST_DIR: distDir,
        NEXT_ALLOWED_DEV_ORIGINS: productionMode
          ? ""
          : lanAddresses.map(({ address }) => address).join(","),
        ...(tsconfigPath ? { NEXT_TSCONFIG_PATH: path.basename(tsconfigPath) } : {}),
        PORT: String(frontendPort),
      },
      stdio: ["inherit", "pipe", "pipe"],
    },
  );
  pipeNextOutput(nextProcess);
  if (!productionMode) {
    void warmupDevServer(frontendPort, nextProcess);
  }
  const children = apiProcess ? [apiProcess, nextProcess] : [nextProcess];
  let stopping = false;

  const stopAll = () => {
    if (stopping) return;
    stopping = true;
    children.forEach(stopChild);
  };

  for (const child of children) {
    child.on("error", (error) => {
      console.error("Gagal menjalankan server development:", error.message);
      process.exitCode = 1;
      stopAll();
    });
    child.on("close", (code, signal) => {
      if (!stopping) {
        process.exitCode = code ?? (signal ? 1 : 0);
        stopAll();
      }
    });
  }

  process.on("SIGINT", () => {
    process.exitCode = 130;
    stopAll();
  });
  process.on("SIGTERM", () => {
    process.exitCode = 143;
    stopAll();
  });

  try {
    await Promise.all(
      children.map(
        (child) =>
          new Promise((resolve) => {
            child.once("close", resolve);
          }),
      ),
    );
  } finally {
    if (tsconfigPath) rmSync(tsconfigPath, { force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
