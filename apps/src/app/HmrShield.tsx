'use client';

import { resolveTauriHmrWebSocketUrl } from './hmrWebSocketRedirect';

if (typeof window !== 'undefined') {
  const isTauriEnv =
    window.location.origin.includes('tauri.localhost') ||
    window.location.protocol === 'tauri:' ||
    '__TAURI_INTERNALS__' in window ||
    '__TAURI__' in window;

  if (isTauriEnv) {
    const OrigWebSocket = window.WebSocket;
    const hmrPort = process.env.NEXT_PUBLIC_TAURI_ANDROID_HMR_PORT;
    if (OrigWebSocket) {
      window.WebSocket = class extends OrigWebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          const urlString = url.toString();
          const redirectedUrl = resolveTauriHmrWebSocketUrl(
            urlString,
            window.location.href,
            hmrPort,
          );
          if (redirectedUrl) {
            console.log('[HMR Shield] Rerouting HMR WebSocket to:', redirectedUrl);
            super(redirectedUrl, protocols);
            return;
          }

          super(urlString, protocols);
        }
      };
    }
  }
}

export default function HmrShield() {
  return null;
}
