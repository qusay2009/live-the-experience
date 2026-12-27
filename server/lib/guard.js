import { ApiError } from './http.js';
import { db } from './supabase.js';

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// Emails and IP addresses are keyed-hashed before they are stored in protection tables or logs.
export async function fingerprint(env, value) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.GATEWAY_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))).slice(0, 40);
}

// Only the header set by our own edge is trusted. X-Forwarded-For can be forged by a visitor and is ignored.
export function clientNetwork(request) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!ip.includes(':')) return ip;
  // One IPv6 customer owns a whole /64, so limits apply to the /64 rather than to a single address.
  const [head, tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  return [...h, ...Array(Math.max(8 - h.length - t.length, 0)).fill('0'), ...t].slice(0, 4).join(':');
}

// Rate limits: [max requests, window in seconds]. Counters live in Postgres, so all instances share them.
const LIMITS = {
  login: [30, 300], 'login-pair': [6, 60], register: [8, 3600], 'register-email': [3, 3600], forgot: [10, 3600], 'forgot-email': [3, 900],
  verify: [20, 900], search: [120, 60], read: [240, 60], write: [60, 60], booking: [20, 600], review: [10, 600], upload: [30, 600],
  mfa: [6, 300], contact: [5, 3600], report: [10, 3600], telemetry: [20, 60], world: [30, 60],
};

export async function limit(ctx, bucket, subject) {
  const [max, window] = LIMITS[bucket];
  const key = subject ? await fingerprint(ctx.env, subject) : await ctx.ipHash();
  const ok = await db(ctx.env).rpc('gw_hit', { p_secret: ctx.env.GATEWAY_SECRET, p_bucket: bucket, p_key: key, p_limit: max, p_window: window });
  if (!ok) throw new ApiError(429, 'RATE_LIMITED', { retry_after: window });
}

// CSRF: SameSite cookies, plus an exact Origin match, plus a header a cross-site form cannot set.
export function checkOrigin(request, env, native) {
  const origin = request.headers.get('origin');
  const allowed = [new URL(request.url).origin, ...allowlist(env)];
  if (origin && !allowed.includes(origin)) throw new ApiError(403, 'BAD_ORIGIN');
  if (!native && request.headers.get('x-lte-request') !== '1') throw new ApiError(403, 'BAD_ORIGIN');
}

export const allowlist = (env) => (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
