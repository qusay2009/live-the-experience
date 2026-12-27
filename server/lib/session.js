import { authCall } from './supabase.js';

// The browser never sees a token: both live in HttpOnly cookies, and this layer is stateless, so any instance can serve any request.
const ACCESS = 'lte_at', REFRESH = 'lte_rt', KEEP = 'lte_keep';
const KEEP_SECONDS = 30 * 24 * 3600;

const secure = (request) => new URL(request.url).protocol === 'https:';
const nameOf = (request, name) => (secure(request) ? `__Host-${name}` : name);

function readCookies(request) {
  const out = {};
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function cookie(request, name, value, maxAge) {
  return [
    `${nameOf(request, name)}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax',
    secure(request) && 'Secure', maxAge !== undefined && `Max-Age=${maxAge}`,
  ].filter(Boolean).join('; ');
}

// Reads the payload for routing only (expiry, user id). Trust comes from Postgres, which verifies the signature on every call.
export function claims(token) {
  try {
    const part = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    return JSON.parse(atob(part));
  } catch { return null; }
}

export class Session {
  constructor(request, env) {
    this.request = request;
    this.env = env;
    this.setCookies = [];
    const jar = readCookies(request);
    const bearer = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(request.headers.get('authorization') ?? '');
    this.native = Boolean(bearer); // mobile apps send a bearer token instead of cookies
    this.access = bearer?.[1] ?? jar[nameOf(request, ACCESS)] ?? null;
    this.refresh = bearer ? null : jar[nameOf(request, REFRESH)] ?? null;
    this.keep = jar[nameOf(request, KEEP)] === '1';
  }

  // A valid access token, renewed if it is about to expire, or null for a visitor.
  async token() {
    const exp = this.access && claims(this.access)?.exp;
    if (exp && exp * 1000 > Date.now() + 30_000) return this.access;
    if (!this.refresh) { this.access = null; return null; }
    const r = await authCall(this.env, 'token?grant_type=refresh_token', { body: { refresh_token: this.refresh } });
    if (r.ok) this.start(r.data, this.keep);
    else if (r.status < 500 && r.status !== 429) this.end();
    else this.access = null;
    return this.access;
  }

  userId() { return this.access ? claims(this.access)?.sub ?? null : null; }

  start(data, keep) {
    const age = keep ? KEEP_SECONDS : undefined; // without "remember me" the cookies end with the browser session
    this.access = data.access_token;
    this.refresh = data.refresh_token;
    this.setCookies = [
      cookie(this.request, ACCESS, data.access_token, age),
      cookie(this.request, REFRESH, data.refresh_token, age),
      cookie(this.request, KEEP, keep ? '1' : '0', age),
    ];
  }

  end() {
    this.access = this.refresh = null;
    this.setCookies = [ACCESS, REFRESH, KEEP].map((n) => cookie(this.request, n, '', 0));
  }
}
