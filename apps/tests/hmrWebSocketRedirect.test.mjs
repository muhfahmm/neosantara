import assert from "node:assert/strict";
import test from "node:test";
import { resolveTauriHmrWebSocketUrl } from "../src/app/hmrWebSocketRedirect.ts";

test("redirects Tauri HMR sockets to the configured Android port", () => {
  const redirected = resolveTauriHmrWebSocketUrl(
    "ws://tauri.localhost:3001/_next/webpack-hmr?id=sample",
    "http://tauri.localhost:3001/",
    "3800",
  );
  const turbopackRedirected = resolveTauriHmrWebSocketUrl(
    "ws://tauri.localhost:3001/_next/turbopack-hmr?id=sample",
    "http://tauri.localhost:3001/",
    "3800",
  );

  assert.equal(redirected, "ws://127.0.0.1:3800/_next/webpack-hmr?id=sample");
  assert.equal(turbopackRedirected, "ws://127.0.0.1:3800/_next/turbopack-hmr?id=sample");
});

test("leaves non-Tauri and non-HMR WebSocket URLs unchanged", () => {
  assert.equal(
    resolveTauriHmrWebSocketUrl(
      "ws://localhost:3001/_next/webpack-hmr",
      "http://tauri.localhost:3001/",
      "3800",
    ),
    null,
  );
  assert.equal(
    resolveTauriHmrWebSocketUrl(
      "ws://tauri.localhost:3001/socket",
      "http://tauri.localhost:3001/",
      "3800",
    ),
    null,
  );
  assert.equal(
    resolveTauriHmrWebSocketUrl(
      "ws://tauri.localhost:3001/_next/turbopack-hmr",
      "http://tauri.localhost:3001/",
      undefined,
    ),
    null,
  );
});

test("ignores invalid Android HMR ports", () => {
  assert.equal(
    resolveTauriHmrWebSocketUrl(
      "ws://tauri.localhost:3001/_next/webpack-hmr",
      "http://tauri.localhost:3001/",
      "70000",
    ),
    null,
  );
});
