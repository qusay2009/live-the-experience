import { ApiError } from '../lib/http.js';
import { storage } from '../lib/supabase.js';
import { SECURITY_HEADERS } from '../headers.js';

const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/;

function image(res, cache) {
  const type = res.headers.get('content-type');
  if (!['image/webp', 'image/jpeg'].includes(type)) throw new ApiError(404, 'NOT_FOUND');
  return new Response(res.body, { headers: { ...SECURITY_HEADERS, 'Content-Type': type, 'Content-Disposition': 'inline', 'Cache-Control': cache } });
}

export async function media(ctx, bucket, path) {
  if (!PATH.test(path) || !['experience-images', 'avatars', 'reef-reports'].includes(bucket)) throw new ApiError(404, 'NOT_FOUND');
  if (bucket === 'experience-images') {
    // First as a visitor. Only photos approved for a published listing pass, and only those reach the shared cache.
    const cache = globalThis.caches?.default, key = new Request(`${ctx.url.origin}/__edge/media/${path}`);
    const hit = await cache?.match(key);
    if (hit) return hit;
    const open = await storage.get(ctx.env, null, bucket, path);
    if (open.ok) {
      const res = image(open, 'public, max-age=3600, s-maxage=3600');
      if (cache) ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
  }
  const token = await ctx.requireToken();
  const res = await storage.get(ctx.env, token, bucket, path);
  if (!res.ok) throw new ApiError(404, 'NOT_FOUND');
  return image(res, 'private, max-age=300');
}
