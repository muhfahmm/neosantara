export function resolveTauriHmrWebSocketUrl(
  urlString: string,
  baseUrl: string,
  hmrPort: string | undefined,
): string | null {
  const port = Number(hmrPort);
  if (
    !hmrPort ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    (!urlString.includes('webpack-hmr') && !urlString.includes('turbopack-hmr'))
  ) {
    return null;
  }

  const parsedUrl = new URL(urlString, baseUrl);
  if (parsedUrl.hostname !== 'tauri.localhost') {
    return null;
  }

  parsedUrl.hostname = '127.0.0.1';
  parsedUrl.port = String(port);
  return parsedUrl.toString();
}
