import { SECURITY_HEADERS } from '../headers.js';

// Expected failures. `code` is a stable identifier the front end translates; it never carries internal detail.
export class ApiError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    Object.assign(this, { status, code, extra });
  }
}

export const json = (data, { status = 200, headers = {} } = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...headers },
  });

const MAX_JSON_BYTES = 32_000;

export async function readJson(request) {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) throw new ApiError(415, 'UNSUPPORTED_TYPE');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_JSON_BYTES) throw new ApiError(413, 'TOO_LARGE');
  const raw = await request.text();
  if (raw.length > MAX_JSON_BYTES) throw new ApiError(413, 'TOO_LARGE');
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { throw new ApiError(400, 'INVALID_INPUT'); }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'INVALID_INPUT');
  return body;
}

// CDN cache for PUBLIC data only. Handlers wrapped here receive no user session, so private data cannot leak into it.
export async function edgeCached({ request, waitUntil }, key, seconds, produce) {
  const url = new URL(request.url);
  const cacheKey = new Request(`${url.origin}/__edge/${key}`);
  const cache = globalThis.caches?.default;
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;
  const response = json(await produce(), {
    headers: { 'Cache-Control': `public, max-age=${Math.min(seconds, 30)}, s-maxage=${seconds}` },
  });
  if (cache) waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}
