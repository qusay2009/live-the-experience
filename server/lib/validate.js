import { ApiError } from './http.js';

// Small declarative validator. Unknown fields are dropped, so a client can never smuggle in extra columns.
const bad = (field, reason) => { throw new ApiError(400, 'INVALID_INPUT', { field, reason }); };
// eslint-disable-next-line no-control-regex -- removing control characters is the purpose
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>"',;()]+@[^\s@<>"',;()]+\.[^\s@<>"',;()]{2,}$/;

export const v = {
  text: (min, max) => (x, f) => {
    if (typeof x !== 'string') bad(f, 'required');
    const t = x.replace(CONTROL, '').trim();
    if (t.length < min) bad(f, min <= 1 ? 'required' : 'too_short');
    if (t.length > max) bad(f, 'too_long');
    return t;
  },
  email: (x, f) => {
    const t = typeof x === 'string' ? x.trim().toLowerCase() : '';
    if (t.length > 254 || !EMAIL.test(t)) bad(f, 'email');
    return t;
  },
  // Same rule Supabase Auth enforces; checked here first so a weak choice never burns a one-time reset link.
  newPassword: (x, f) => {
    if (typeof x !== 'string' || x.length < 10) bad(f, 'weak');
    if (new TextEncoder().encode(x).length > 72) bad(f, 'too_long'); // bcrypt reads 72 bytes
    if (![/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9\s]/].every((r) => r.test(x))) bad(f, 'weak');
    return x;
  },
  password: (x, f) => (typeof x === 'string' && x.length > 0 && x.length <= 200 ? x : bad(f, 'required')),
  uuid: (x, f) => (typeof x === 'string' && UUID.test(x) ? x.toLowerCase() : bad(f, 'invalid')),
  int: (min, max) => (x, f) => {
    const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
    return Number.isInteger(n) && n >= min && n <= max ? n : bad(f, 'range');
  },
  num: (min, max) => (x, f) => {
    const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
    return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : bad(f, 'range');
  },
  bool: (x, f) => (typeof x === 'boolean' ? x : x === 'true' || x === '1' ? true : x === 'false' || x === '0' ? false : bad(f, 'invalid')),
  oneOf: (...list) => (x, f) => (list.includes(x) ? x : bad(f, 'invalid')),
  match: (re) => (x, f) => (typeof x === 'string' && re.test(x) ? x : bad(f, 'invalid')),
  date: (x, f) => {
    const d = typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? new Date(`${x}T00:00:00Z`) : null;
    return d && !Number.isNaN(d.valueOf()) && d.toISOString().startsWith(x) ? x : bad(f, 'invalid');
  },
  instant: (x, f) => {
    const d = typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x) ? new Date(x) : null;
    return d && !Number.isNaN(d.valueOf()) ? d.toISOString() : bad(f, 'invalid');
  },
  list: (item, max) => (x, f) => (Array.isArray(x) && x.length <= max ? x.map((i) => item(i, f)) : bad(f, 'invalid')),
  optional: (rule, fallback = null) => (x, f) => (x === undefined || x === null || x === '' ? fallback : rule(x, f)),
};

export function parse(schema, input) {
  const out = {};
  for (const [field, rule] of Object.entries(schema)) out[field] = rule(input[field], field);
  return out;
}

export const PHONE = /^\+?[0-9 ()-]{7,20}$/;
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
