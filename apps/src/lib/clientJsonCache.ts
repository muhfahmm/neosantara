import { getClientCache, setClientCache } from './clientDataCache';

interface ClientJsonCacheOptions {
  ttlMs?: number;
  forceRefresh?: boolean;
  parseOffMainThread?: boolean;
}

interface MemoryCacheEntry {
  data: unknown;
  expiresAt: number;
}

const CLIENT_JSON_CACHE_VERSION = 'client-json-v1';
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const memoryCache = new Map<string, MemoryCacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function parseJsonInWorker<T>(text: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./jsonParse.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ ok: boolean; value?: unknown; error?: string }>) => {
      worker.terminate();
      if (!event.data.ok) {
        reject(new Error(event.data.error || 'Failed to parse JSON in worker.'));
        return;
      }
      resolve(event.data.value as T);
    };
    worker.onerror = event => {
      worker.terminate();
      reject(new Error(`JSON worker failed: ${event.message}`));
    };
    worker.postMessage(text);
  });
}

export async function fetchClientJson<T>(
  url: string,
  options: ClientJsonCacheOptions = {},
): Promise<T> {
  if (typeof window === 'undefined') {
    throw new Error('fetchClientJson can only be used in a browser.');
  }

  const resolvedUrl = new URL(url, window.location.origin).href;
  const cacheKey = `${CLIENT_JSON_CACHE_VERSION}:${resolvedUrl}`;
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const now = Date.now();

  if (!options.forceRefresh) {
    const memoryEntry = memoryCache.get(cacheKey);
    if (memoryEntry && memoryEntry.expiresAt > now) {
      return memoryEntry.data as T;
    }

    const inFlight = inFlightRequests.get(cacheKey);
    if (inFlight) return inFlight as Promise<T>;
  }

  const request = (async (): Promise<T> => {
    if (!options.forceRefresh) {
      const persisted = await getClientCache<T>(cacheKey);
      if (persisted && now - persisted.timestamp < ttlMs) {
        memoryCache.set(cacheKey, { data: persisted.data, expiresAt: now + ttlMs });
        return persisted.data;
      }
    }

    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Request failed for ${resolvedUrl} with status ${response.status}.`);
    }
    let data: T;
    if (options.parseOffMainThread) {
      const text = await response.text();
      data = text.length > 150_000
        ? await parseJsonInWorker<T>(text)
        : JSON.parse(text) as T;
    } else {
      data = await response.json() as T;
    }
    const expiresAt = Date.now() + ttlMs;
    memoryCache.set(cacheKey, { data, expiresAt });
    void setClientCache(cacheKey, data, response.headers.get('ETag'));
    return data;
  })();

  inFlightRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    if (inFlightRequests.get(cacheKey) === request) {
      inFlightRequests.delete(cacheKey);
    }
  }
}
