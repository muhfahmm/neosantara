# Neosantara Rust API

Axum service for the application's `/api/*` endpoints. It uses the existing SQLite database and does not create or seed a new database.

## Run locally

From the repository root, copy `apps/.env.example` to `apps/.env.local`, configure `FIREBASE_PROJECT_ID`, then run:

```powershell
npm run api:dev
```

The service defaults to `127.0.0.1:8000`. Set `API_BIND_ADDR` to change the bind address. `SQLITE_DB_PATH` may be absolute or relative to the repository root; the default is `apps/data/neosantara_master.db`.

For local web development, set `API_SERVER_URL=http://127.0.0.1:8000` in `apps/.env.local`. Next.js then proxies `/api/*` to Axum. Without that setting, Next.js keeps its current route handlers available during rollout.

For a static Tauri build, configure `NEXT_PUBLIC_API_URL` to the public API origin. The public web host must reverse-proxy `/api/*` to this service; static exports cannot use Next.js rewrites. The Rust service should be deployed separately and protected by the deployment's TLS/reverse-proxy configuration.

## Validation

```powershell
npm run api:build
npm run api:check
npm run api:test
```

Firebase ID tokens are verified against Google's Secure Token signing certificates, including signature, expiry, issuer, and project audience. SQLite uses WAL, a bounded connection pool, and a busy timeout. Upstash-backed sliding-window rate limiting is optional; the process-memory limiter is the fallback.
