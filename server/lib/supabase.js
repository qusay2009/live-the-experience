import { ApiError } from './http.js';

// Codes raised on purpose by database functions, with the HTTP status each one maps to.
const DB_CODES = {
  AUTH_REQUIRED: 401, ACCOUNT_SUSPENDED: 403, FORBIDDEN: 403, GATEWAY_DENIED: 500, NOT_FOUND: 404, INVALID_INPUT: 400,
  RATE_LIMITED: 429, SLOT_UNAVAILABLE: 409, SLOT_TOO_SOON: 409, OWN_EXPERIENCE: 409, PARTICIPANTS_RANGE: 400, NOT_ENOUGH_SEATS: 409,
  REEF_PLEDGE_REQUIRED: 400, CHECK_IN_CLOSED: 409, PRICE_CHANGED: 409, INVALID_STATE: 409, TOO_LATE_TO_CANCEL: 409, PAYMENTS_OFF: 409, REVIEW_NOT_ALLOWED: 403,
  ALREADY_REVIEWED: 409, CANNOT_EDIT_SELF: 409, PROVIDER_NOT_APPROVED: 409, REEF_PRACTICES_REQUIRED: 409,
};

async function send(env, path, { token, headers = {}, ...init } = {}) {
  const h = { apikey: env.SUPABASE_ANON_KEY, ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  try {
    return await fetch(`${env.SUPABASE_URL}${path}`, { ...init, headers: h, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new ApiError(503, 'UPSTREAM_UNAVAILABLE');
  }
}

// PostgREST. Values are always sent as JSON or URL-encoded filters and bound as parameters; no SQL is ever built here.
export function db(env, token) {
  const call = async (path, init = {}) => {
    const res = await send(env, `/rest/v1/${path}`, { token, ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (res.ok) return body;
    const code = body?.message;
    if (body?.code === 'P0001' && DB_CODES[code]) throw new ApiError(DB_CODES[code], code);
    if (body?.code === '23505') throw new ApiError(409, 'ALREADY_EXISTS');
    if (['23514', '22P02', '23502', '22001', '22003', '22007', '22008'].includes(body?.code)) throw new ApiError(400, 'INVALID_INPUT');
    if (res.status === 401 || body?.code === 'PGRST301' || body?.code === 'PGRST303') throw new ApiError(401, 'AUTH_REQUIRED');
    if (body?.code === '42501') throw new ApiError(token ? 403 : 401, token ? 'FORBIDDEN' : 'AUTH_REQUIRED');
    // Internal detail goes to the server log only.
    console.error(JSON.stringify({ level: 'error', event: 'db.error', status: res.status, code: body?.code ?? null }));
    throw new ApiError(502, 'SERVER_ERROR');
  };
  const query = (params) => new URLSearchParams(params).toString();
  return {
    get: (table, params) => call(`${table}?${query(params)}`),
    page: async (table, params, page, size) => {
      const res = await call(`${table}?${query({ ...params, limit: size + 1, offset: (page - 1) * size })}`);
      return { items: res.slice(0, size), page, size, more: res.length > size };
    },
    rpc: (fn, args = {}) => call(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }),
    insert: (table, row, select = 'id') => call(`${table}?select=${select}`, { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=representation' } }).then((r) => r[0]),
    // RLS filters rows the caller does not own, so "no row came back" means "not yours or not there".
    update: async (table, params, patch, select = 'id') => {
      const rows = await call(`${table}?${query({ ...params, select })}`, { method: 'PATCH', body: JSON.stringify(patch), headers: { Prefer: 'return=representation' } });
      if (!rows.length) throw new ApiError(404, 'NOT_FOUND');
      return rows[0];
    },
    remove: (table, params, select) => call(`${table}?${query({ ...params, select })}`, { method: 'DELETE', headers: { Prefer: 'return=representation' } }),
  };
}

export async function authCall(env, path, { method = 'POST', token, body } = {}) {
  const res = await send(env, `/auth/v1/${path}`, {
    method, token, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON error page */ }
  return { ok: res.ok, status: res.status, code: data?.error_code ?? data?.code ?? null, data };
}

export const storage = {
  put: (env, token, bucket, path, bytes, type) =>
    send(env, `/storage/v1/object/${bucket}/${path}`, { method: 'POST', token, body: bytes, headers: { 'Content-Type': type, 'Cache-Control': '3600', 'x-upsert': 'false' } }),
  get: (env, token, bucket, path) => send(env, `/storage/v1/object/authenticated/${bucket}/${path}`, { token: token ?? env.SUPABASE_ANON_KEY }),
  remove: (env, token, bucket, path) => send(env, `/storage/v1/object/${bucket}/${path}`, { method: 'DELETE', token }),
};
