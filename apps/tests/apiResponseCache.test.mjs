// Run: node --test "tests/*.test.mjs"   (from apps/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  setCachedResponse,
  getCachedResponse,
  buildCachedApiResponse,
  invalidateCache,
} from '../src/lib/apiResponseCache.ts';

test('apiResponseCache: stores serialized JSON and ETag', async () => {
  invalidateCache();
  const sample = { hello: 'world', numbers: [1, 2, 3] };
  const payload = await setCachedResponse('sample_key', sample);

  assert.ok(payload.etag.startsWith('W/"'));
  assert.equal(payload.rawBuffer.toString('utf8'), JSON.stringify(sample));
  assert.equal(getCachedResponse('sample_key'), payload);
});

test('apiResponseCache: serves 304 Not Modified when ETag matches If-None-Match', async () => {
  invalidateCache();
  const payload = await setCachedResponse('test_etag', { status: 'ok' });
  const req = new Request('http://localhost/api/test', {
    headers: { 'If-None-Match': payload.etag },
  });

  const res = buildCachedApiResponse(req, payload);
  assert.equal(res.status, 304);
  assert.equal(res.headers.get('ETag'), payload.etag);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('apiResponseCache: leaves compression to the HTTP server', async () => {
  invalidateCache();
  const payload = await setCachedResponse('test_comp', { data: 'compressed-test-data' });

  const req = new Request('http://localhost/api/test', {
    headers: { 'Accept-Encoding': 'gzip, deflate, br' },
  });
  const response = buildCachedApiResponse(req, payload);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Encoding'), null);
  assert.equal(await response.text(), JSON.stringify({ data: 'compressed-test-data' }));
});

