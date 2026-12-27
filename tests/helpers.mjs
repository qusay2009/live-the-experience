export { totp } from './totp.mjs';
import { handleApi } from '../server/app.js';
import { localSql, readVars } from '../scripts/lib-local.mjs';

console.log = () => {}; // the API's request log would drown the results
export const env = readVars();
if (!/127\.0\.0\.1|localhost/.test(env.SUPABASE_URL ?? '')) throw new Error('Tests run against the local Supabase stack only. See README: "Running the tests".');
export const sql = localSql;
export const PASSWORD = 'Test-Reef-2026!'; // local test accounts only
const run = Math.random().toString(36).slice(2, 8);
export const emailOf = (name) => `${name}.${run}@example.test`;
let nextIp = 1;
export const newIp = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${nextIp++ % 250}`;

// A tiny browser: keeps cookies, sends the headers our front end sends.
export class Client {
  constructor(ip = newIp()) { this.ip = ip; this.jar = {}; }
  async call(method, path, body, headers = {}) {
    const pending = [];
    const isForm = body instanceof FormData;
    const res = await handleApi(new Request(`http://localhost:8788/api${path}`, {
      method, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      headers: {
        ...(body !== undefined && !isForm && { 'Content-Type': 'application/json' }), 'X-LTE-Request': '1', Origin: 'http://localhost:8788', 'CF-Connecting-IP': this.ip,
        Cookie: Object.entries(this.jar).map(([k, x]) => `${k}=${x}`).join('; '), ...headers,
      },
    }), env, (p) => pending.push(p));
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';'), i = pair.indexOf('=');
      if (/Max-Age=0/.test(c)) delete this.jar[pair.slice(0, i)]; else this.jar[pair.slice(0, i)] = pair.slice(i + 1);
    }
    await Promise.all(pending);
    const type = res.headers.get('content-type') ?? '';
    return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() : await res.arrayBuffer() };
  }
  get(p) { return this.call('GET', p); }
  post(p, b = {}, h) { return this.call('POST', p, b, h); }
}

export async function mailLink(email, type) {
  for (let i = 0; i < 100; i++) {
    const list = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    for (const m of list.messages) {
      const { HTML } = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${m.ID}`)).json();
      const hit = new RegExp(`token_hash=([\\w-]+)&amp;type=${type}`).exec(HTML);
      if (hit) return hit[1];
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No ${type} email arrived for ${email}`);
}

// Full real sign-up: register, open the email link, land signed in.
export async function member(name) {
  const c = new Client();
  c.email = emailOf(name);
  const r = await c.post('/auth/register', { full_name: `${name} Tester`, email: c.email, password: PASSWORD, accept: true });
  if (r.status !== 202) throw new Error(`register: ${JSON.stringify(r.data)}`);
  const ok = await c.post('/auth/confirm', { token_hash: await mailLink(c.email, 'email') });
  if (ok.status !== 200) throw new Error(`confirm: ${JSON.stringify(ok.data)}`);
  c.id = (await c.get('/session')).data.user.id;
  return c;
}
export async function adminMember(name) {
  const c = await member(name);
  sql(`update public.profiles set role = 'admin' where id = '${c.id}'`); // same step as database/create-first-admin.sql
  return c;
}
export async function providerMember(name, admin) {
  const c = await member(name);
  await c.post('/provider/apply', { business_name: `${name} Boats`, description: 'Test provider used by the automated tests.', contact_phone: '+962 3 000 0000' });
  const { data } = await c.get('/provider');
  c.providerId = data.provider.id;
  await admin.post(`/admin/providers/${c.providerId}`, { status: 'approved' });
  return c;
}
export const listing = (over = {}) => ({
  category_id: 1, title_ar: 'رحلة اختبار بحرية', title_en: 'Test sea trip', summary_ar: 'رحلة تستخدم في الاختبارات فقط.', summary_en: 'A trip used only by tests.',
  description_ar: 'وصف طويل بما يكفي لتجاوز الحد الأدنى المطلوب للوصف.', description_en: 'A description long enough to pass the minimum length rule.', price_jod: 12.5, duration_min: 60,
  location_ar: 'العقبة', location_en: 'Aqaba', min_people: 1, max_people: 4, is_marine: true, reef_practices: ['briefing', 'no_touch'], ...over,
});
export async function liveListing(provider, admin, over = {}, capacity = 4) {
  const { data: e } = await provider.post('/provider/experiences', listing(over));
  await provider.post(`/provider/experiences/${e.id}/submit`);
  await admin.post(`/admin/experiences/${e.id}`, { status: 'published' });
  await provider.post(`/provider/experiences/${e.id}/slots`, { starts_at: [new Date(Date.now() + 3 * 864e5).toISOString()], capacity });
  const { data: slots } = await new Client().get(`/experiences/${e.slug}/slots`);
  return { ...e, slot: slots[0]?.id };
}
export const uuid = () => crypto.randomUUID();
// Direct PostgREST access, as an attacker who got hold of the public key and their own token would have.
export const rest = (client, path, init = {}) => fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
  ...init, headers: { apikey: env.SUPABASE_ANON_KEY, 'Content-Type': 'application/json', ...(client && { Authorization: `Bearer ${client.jar.lte_at}` }), ...init.headers },
});
