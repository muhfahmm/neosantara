import { createHash } from 'node:crypto';
import { getCorsHeaders } from './cors';

export interface CachedPayload {
  rawBuffer: Buffer;
  etag: string;
  contentType: string;
  timestamp: number;
}

const memoryStore = new Map<string, CachedPayload>();
const pendingPayloads = new Map<string, Promise<CachedPayload>>();

/**
 * Creates a pre-serialized payload and generates its ETag.
 */
export async function setCachedResponse<T>(
  key: string,
  data: T,
  contentType = 'application/json'
): Promise<CachedPayload> {
  const pending = pendingPayloads.get(key);
  if (pending) return pending;

  const pendingPayload = (async () => {
    const jsonStr = typeof data === 'string' ? data : JSON.stringify(data);
    const rawBuffer = Buffer.from(jsonStr, 'utf8');

    const hash = createHash('md5').update(rawBuffer).digest('base64url').slice(0, 16);
    const etag = `W/"${hash}-${rawBuffer.length}"`;

    const payload: CachedPayload = {
      rawBuffer,
      etag,
      contentType,
      timestamp: Date.now(),
    };

    memoryStore.set(key, payload);
    return payload;
  })();
  pendingPayloads.set(key, pendingPayload);

  try {
    return await pendingPayload;
  } finally {
    if (pendingPayloads.get(key) === pendingPayload) {
      pendingPayloads.delete(key);
    }
  }
}

export function getCachedResponse(key: string, maxAgeMs = 60000): CachedPayload | null {
  const item = memoryStore.get(key);
  if (!item) return null;
  if (Date.now() - item.timestamp > maxAgeMs) {
    return null;
  }
  return item;
}

export function invalidateCache(key?: string): void {
  if (key) {
    memoryStore.delete(key);
  } else {
    memoryStore.clear();
  }
}

/**
 * Builds an uncompressed response so Next.js can apply the negotiated encoding.
 */
export function buildCachedApiResponse(
  request: Request,
  payload: CachedPayload,
  cacheControl = 'public, max-age=60, stale-while-revalidate=120'
): Response {
  const corsHeaders = getCorsHeaders(request);
  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifNoneMatch && (ifNoneMatch === payload.etag || ifNoneMatch.includes(payload.etag))) {
    return new Response(null, {
      status: 304,
      headers: {
        'ETag': payload.etag,
        'Cache-Control': cacheControl,
        'Access-Control-Expose-Headers': 'ETag',
        ...corsHeaders,
      },
    });
  }

  const headers = new Headers({
    'Content-Type': payload.contentType,
    'ETag': payload.etag,
    'Cache-Control': cacheControl,
    'Access-Control-Expose-Headers': 'ETag',
    ...corsHeaders,
    'Vary': 'Origin',
  });

  return new Response(payload.rawBuffer as unknown as BodyInit, {
    status: 200,
    headers,
  });
}
