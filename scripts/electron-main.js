const { app, BrowserWindow, ipcMain, shell, utilityProcess } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { createHash, randomBytes, timingSafeEqual } = require("node:crypto");

const appDataBase = process.env.LOCALAPPDATA || process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
const writableAppData = path.join(appDataBase, "Neosantara");
fs.mkdirSync(writableAppData, { recursive: true });
app.setPath("userData", writableAppData);

const cacheDir = path.join(writableAppData, "Cache");
fs.mkdirSync(cacheDir, { recursive: true });
app.setPath("cache", cacheDir);
app.commandLine.appendSwitch("disk-cache-dir", cacheDir);
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

let serverProcess = null;
let mainWindow = null;

function writeOAuthResponse(response, statusCode, message) {
  const body = Buffer.from(`<!doctype html><html><head><meta charset="utf-8"><title>Neosantara</title></head><body><main><h1>${message}</h1><p>Silakan tutup tab ini dan kembali ke Neosantara.</p></main></body></html>`);
  response.writeHead(statusCode, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Connection: "close",
  });
  response.end(body);
}

function waitForGoogleCallback(server, expectedState) {
  let resolveCallback;
  let rejectCallback;
  let settled = false;
  const callback = new Promise((resolve, reject) => {
    resolveCallback = resolve;
    rejectCallback = reject;
  });
  const finish = (handler, value) => {
    if (settled) return;
    settled = true;
    clearTimeout(timeout);
    handler(value);
  };
  const timeout = setTimeout(() => {
    finish(rejectCallback, new Error("Waktu login Google habis. Silakan coba lagi."));
  }, 180000);

  const onRequest = (request, response) => {
    if (!request.socket.remoteAddress || !request.socket.remoteAddress.startsWith("127.")) {
      writeOAuthResponse(response, 403, "Permintaan login tidak valid.");
      return;
    }

    let callbackUrl;
    try {
      callbackUrl = new URL(request.url || "/", "http://127.0.0.1");
    } catch {
      writeOAuthResponse(response, 400, "Callback login tidak valid.");
      return;
    }

    if (request.method !== "GET" || callbackUrl.pathname !== "/callback") {
      writeOAuthResponse(response, 404, "Callback login tidak ditemukan.");
      return;
    }

    const state = callbackUrl.searchParams.get("state") || "";
    const receivedState = Buffer.from(state);
    const expectedStateBuffer = Buffer.from(expectedState);
    if (
      receivedState.length !== expectedStateBuffer.length ||
      !timingSafeEqual(receivedState, expectedStateBuffer)
    ) {
      writeOAuthResponse(response, 400, "Verifikasi login gagal.");
      return;
    }

    const oauthError = callbackUrl.searchParams.get("error");
    if (oauthError) {
      writeOAuthResponse(response, 200, "Login Google dibatalkan.");
      finish(rejectCallback, new Error("Login Google dibatalkan atau ditolak."));
      return;
    }

    const code = callbackUrl.searchParams.get("code");
    if (!code) {
      writeOAuthResponse(response, 400, "Kode login Google tidak ditemukan.");
      finish(rejectCallback, new Error("Google tidak mengirim kode login."));
      return;
    }

    writeOAuthResponse(response, 200, "Login Google berhasil.");
    finish(resolveCallback, code);
  };

  server.on("request", onRequest);
  return {
    callback,
    cancel: (error) => finish(rejectCallback, error),
    dispose: () => {
      clearTimeout(timeout);
      server.removeListener("request", onRequest);
    },
  };
}

function validateGoogleIdToken(idToken, clientId, expectedNonce) {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Token identitas Google tidak valid.");

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("Data token identitas Google tidak dapat dibaca.");
  }

  if (!["https://accounts.google.com", "accounts.google.com"].includes(payload.iss)) {
    throw new Error("Penerbit token identitas Google tidak valid.");
  }
  if (payload.aud !== clientId) {
    throw new Error("Token identitas Google ditujukan untuk aplikasi lain.");
  }
  if (payload.nonce !== expectedNonce) {
    throw new Error("Verifikasi nonce token Google gagal.");
  }
  if (!Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("Token identitas Google sudah kedaluwarsa.");
  }
}

async function signInWithGoogleInSystemBrowser(clientId) {
  if (typeof clientId !== "string" || !clientId.trim()) {
    throw new Error("Google Desktop Client ID belum dikonfigurasi.");
  }

  const server = http.createServer();
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const verifier = randomBytes(64).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const callbackWaiter = waitForGoogleCallback(server, state);
  const callbackOutcome = callbackWaiter.callback.then(
    (code) => ({ code }),
    (error) => ({ error }),
  );

  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Tidak dapat menyiapkan callback login Google.");
    }
    const redirectUri = `http://127.0.0.1:${address.port}/callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.search = new URLSearchParams({
      client_id: clientId.trim(),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state,
      nonce,
      access_type: "offline",
      prompt: "select_account",
    }).toString();

    await shell.openExternal(authUrl.toString());
    const callbackResult = await callbackOutcome;
    if (callbackResult.error) throw callbackResult.error;

function resolveGoogleDesktopClientSecret() {
  const fromEnv = (process.env.GOOGLE_DESKTOP_CLIENT_SECRET || "").trim();
  if (fromEnv) return fromEnv;
  if (app.isPackaged) return "";
  try {
    const envPath = path.resolve(__dirname, "..", "apps", ".env.local");
    if (!fs.existsSync(envPath)) return "";
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("GOOGLE_DESKTOP_CLIENT_SECRET=")) {
        return line.slice("GOOGLE_DESKTOP_CLIENT_SECRET=".length).trim().replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    return "";
  }
  return "";
}

    const tokenParams = new URLSearchParams({
      code: callbackResult.code,
      client_id: clientId.trim(),
      code_verifier: verifier,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    const clientSecret = resolveGoogleDesktopClientSecret();
    if (clientSecret) {
      tokenParams.set("client_secret", clientSecret);
    }

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenParams,
    });
    const tokenPayload = await tokenResponse.json();
    if (!tokenResponse.ok) {
      throw new Error(
        tokenPayload.error_description ||
          tokenPayload.error ||
          `Pertukaran token Google gagal (HTTP ${tokenResponse.status}).`,
      );
    }
    if (typeof tokenPayload.id_token !== "string") {
      throw new Error("Google tidak mengirim token identitas.");
    }

    validateGoogleIdToken(tokenPayload.id_token, clientId.trim(), nonce);
    return {
      idToken: tokenPayload.id_token,
      accessToken: typeof tokenPayload.access_token === "string" ? tokenPayload.access_token : undefined,
    };
  } catch (error) {
    callbackWaiter.cancel(error);
    throw error;
  } finally {
    callbackWaiter.dispose();
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
  }
}

ipcMain.handle("neosantara:google-oauth-login", async (event, clientId) => {
  const senderUrl = event.senderFrame?.url || "";
  let sender;
  try {
    sender = new URL(senderUrl);
  } catch {
    throw new Error("Permintaan login berasal dari halaman yang tidak dikenal.");
  }
  if (
    sender.protocol !== "http:" ||
    !["localhost", "127.0.0.1"].includes(sender.hostname) ||
    !/^3\d{3}$/.test(sender.port)
  ) {
    throw new Error("Permintaan login berasal dari halaman yang tidak diizinkan.");
  }

  return signInWithGoogleInSystemBrowser(clientId);
});

function probeUrl(targetUrl) {
  return new Promise((resolve) => {
    const req = http.get(targetUrl, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode ?? 500));
    });
    req.setTimeout(800, () => req.destroy());
    req.on("error", () => resolve(null));
  });
}

async function waitForServer(targetUrl, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const code = await probeUrl(targetUrl);
    if (code && code < 500) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

function resolveServerPaths() {
  const standaloneBase = app.isPackaged
    ? path.join(process.resourcesPath, "standalone")
    : path.resolve(__dirname, "..", "apps", ".next", "standalone");

  const candidates = [
    { script: path.join(standaloneBase, "apps", "server.js"), cwd: path.join(standaloneBase, "apps") },
    { script: path.join(standaloneBase, "neosantara", "apps", "server.js"), cwd: path.join(standaloneBase, "neosantara", "apps") },
    { script: path.join(standaloneBase, "server.js"), cwd: standaloneBase }
  ];

  for (const c of candidates) {
    if (fs.existsSync(c.script)) {
      return { ...c, base: standaloneBase };
    }
  }

  return { script: candidates[0].script, cwd: candidates[0].cwd, base: standaloneBase };
}

function startNextProductionServer(port) {
  const resolved = resolveServerPaths();
  const bundledDbPath = path.join(resolved.base, "data", "neosantara_master.db");
  const dbPath = path.join(writableAppData, "neosantara_master.db");
  const logFile = path.join(writableAppData, "server.log");

  fs.appendFileSync(logFile, `[${new Date().toISOString()}] Menjalankan server dari ${resolved.script}\n`);

  if (!fs.existsSync(dbPath)) {
    if (!fs.existsSync(bundledDbPath)) {
      fs.appendFileSync(logFile, `[ERROR] Database SQLite bawaan tidak ditemukan di ${bundledDbPath}\n`);
      return;
    }

    const stagingDbPath = path.join(writableAppData, `neosantara_master.db.${process.pid}.tmp`);
    try {
      fs.copyFileSync(bundledDbPath, stagingDbPath);
      fs.renameSync(stagingDbPath, dbPath);
      fs.appendFileSync(logFile, `[INFO] Database SQLite disalin ke lokasi pengguna ${dbPath}\n`);
    } catch (error) {
      fs.appendFileSync(logFile, `[ERROR] Gagal menyiapkan database SQLite pengguna: ${error.message}\n`);
      return;
    }
  }

  if (!fs.existsSync(resolved.script)) {
    fs.appendFileSync(logFile, `[ERROR] server.js tidak ditemukan di ${resolved.script}\n`);
    return;
  }

  const env = {
    ...process.env,
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    NODE_ENV: "production",
    SQLITE_DB_PATH: dbPath,
  };

  serverProcess = utilityProcess.fork(resolved.script, [], {
    cwd: resolved.cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (serverProcess.stdout) {
    serverProcess.stdout.on("data", (chunk) => {
      fs.appendFileSync(logFile, `[STDOUT] ${chunk.toString()}`);
    });
  }

  if (serverProcess.stderr) {
    serverProcess.stderr.on("data", (chunk) => {
      fs.appendFileSync(logFile, `[STDERR] ${chunk.toString()}`);
    });
  }

  serverProcess.on("error", (type, location, report) => {
    fs.appendFileSync(logFile, `[ERROR] Next server error: ${type} at ${location}\n${report}\n`);
  });

  serverProcess.on("exit", (code) => {
    fs.appendFileSync(logFile, `[EXIT] Next server berhenti dengan code ${code}\n`);
  });
}

function applyScreenAdaptiveZoom(window) {
  if (!window || window.isDestroyed()) return;
  const bounds = window.getBounds();
  let zoom = 1.15;
  if (bounds.width < 1400) {
    zoom = 0.75;
  } else if (bounds.width < 1700) {
    zoom = 0.80;
  } else if (bounds.width < 1850) {
    zoom = 0.85;
  } else {
    zoom = 1.15;
  }
  window.webContents.setZoomFactor(zoom);
}

function createMainWindow(startUrl) {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, "app-icon.ico")
    : path.resolve(__dirname, "..", "app-icon.ico");

  const logFile = path.join(writableAppData, "server.log");

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    title: "Neosantara",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    backgroundColor: "#0b1320",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
      zoomFactor: 1.0,
      nativeWindowOpen: true,
      preload: path.join(__dirname, "electron-preload.js"),
    },
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 NeosantaraClient-Electron/1.0",
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url).catch((error) => {
        fs.appendFileSync(logFile, `[EXTERNAL] Gagal membuka browser sistem: ${error.message}\n`);
      });
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  mainWindow.webContents.on("console-message", (e, level, message, line, sourceId) => {
    fs.appendFileSync(logFile, `[CLIENT CONSOLE lvl=${level}] ${message} (${sourceId}:${line})\n`);
  });

  mainWindow.webContents.on("did-fail-load", (e, errorCode, errorDescription, validatedURL) => {
    fs.appendFileSync(logFile, `[CLIENT FAIL LOAD] code=${errorCode} ${errorDescription} URL=${validatedURL}\n`);
  });

  mainWindow.on("resize", () => {
    applyScreenAdaptiveZoom(mainWindow);
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Begitu server siap, langsung buka jendela game pada menu utama
  fs.appendFileSync(logFile, `[MAIN] Menunggu server siap pada ${startUrl}...\n`);
  waitForServer(startUrl).then((ready) => {
    fs.appendFileSync(logFile, `[MAIN] Server siap? ${ready}. MainWindow ada? ${Boolean(mainWindow)}\n`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      fs.appendFileSync(logFile, `[MAIN] Memanggil mainWindow.loadURL(${startUrl})\n`);
      mainWindow.loadURL(startUrl);
      mainWindow.once("ready-to-show", () => {
        fs.appendFileSync(logFile, `[MAIN] Event ready-to-show diterima\n`);
        mainWindow.maximize();
        mainWindow.show();
        applyScreenAdaptiveZoom(mainWindow);
      });
      mainWindow.webContents.on("did-finish-load", () => {
        fs.appendFileSync(logFile, `[MAIN] Event did-finish-load diterima\n`);
        if (!mainWindow.isVisible()) {
          mainWindow.maximize();
          mainWindow.show();
        }
        applyScreenAdaptiveZoom(mainWindow);
      });
    }
  });
}

app.whenReady().then(async () => {
  let startUrl = process.env.ELECTRON_START_URL;

  if (!startUrl) {
    const port = 3000;
    startUrl = `http://127.0.0.1:${port}`;
    startNextProductionServer(port);
  }

  createMainWindow(startUrl);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow(startUrl);
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});
