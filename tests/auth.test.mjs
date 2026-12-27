import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, PASSWORD, emailOf, env, mailLink, member, newIp, sql } from './helpers.mjs';

test('sign-up needs email confirmation, and the link works once', async () => {
  const c = new Client(), email = emailOf('confirm');
  assert.equal((await c.post('/auth/register', { full_name: 'Lina Test', email, password: PASSWORD, accept: true })).status, 202);
  assert.equal((await c.post('/auth/login', { email, password: PASSWORD })).data.error, 'EMAIL_NOT_CONFIRMED');
  const token_hash = await mailLink(email, 'email');
  const ok = await c.post('/auth/confirm', { token_hash });
  assert.equal(ok.status, 200);
  assert.equal((await c.get('/session')).data.user.email, email);
  assert.equal((await new Client().post('/auth/confirm', { token_hash })).data.error, 'LINK_INVALID');
});

test('weak passwords and bad input are refused by the server', async () => {
  const c = new Client();
  for (const password of ['short1!A', 'alllowercase1!', 'NoDigitsHere!!', 'NoSymbols1234'])
    assert.deepEqual((await c.post('/auth/register', { full_name: 'Lina', email: emailOf('weak'), password, accept: true })).data, { error: 'INVALID_INPUT', field: 'password', reason: 'weak' });
  assert.equal((await c.post('/auth/register', { full_name: 'Lina', email: 'nope', password: PASSWORD, accept: true })).data.field, 'email');
  assert.equal((await c.post('/auth/register', { full_name: 'Lina', email: emailOf('terms'), password: PASSWORD, accept: false })).data.field, 'accept');
});

test('answers do not reveal whether an email is registered', async () => {
  const known = await member('known');
  const a = await new Client().post('/auth/login', { email: known.email, password: 'Wrong-pass-1!' });
  const b = await new Client().post('/auth/login', { email: emailOf('ghost'), password: 'Wrong-pass-1!' });
  assert.deepEqual([a.status, a.data], [b.status, b.data]);
  const f1 = await new Client().post('/auth/forgot', { email: known.email }), f2 = await new Client().post('/auth/forgot', { email: emailOf('ghost2') });
  assert.deepEqual([f1.status, f1.data], [f2.status, f2.data]);
  const r1 = await new Client().post('/auth/register', { full_name: 'Someone', email: known.email, password: PASSWORD, accept: true });
  assert.deepEqual([r1.status, r1.data], [202, { ok: true }]);
});

test('three wrong passwords lock that email on that network, on the server, without locking the owner elsewhere', async () => {
  const owner = await member('lock'), ip = newIp();
  await owner.post('/auth/login', { email: owner.email, password: PASSWORD });
  const attacker = () => new Client(ip); // fresh cookies each time, like clearing the browser
  assert.equal((await attacker().post('/auth/login', { email: owner.email, password: 'Wrong-pass-1!' })).status, 401);
  assert.equal((await attacker().post('/auth/login', { email: owner.email, password: 'Wrong-pass-2!' })).status, 401);
  const third = await attacker().post('/auth/login', { email: owner.email, password: 'Wrong-pass-3!' });
  assert.equal(third.data.error, 'LOGIN_LOCKED');
  assert.ok(third.data.retry_after > 200);
  assert.equal((await attacker().post('/auth/login', { email: owner.email, password: PASSWORD })).data.error, 'LOGIN_LOCKED', 'even the right password waits');
  assert.equal((await new Client(owner.ip).post('/auth/login', { email: owner.email, password: PASSWORD })).status, 200, 'owner is not locked out');
});

test('parallel guesses cannot race past the lock', async () => {
  const email = emailOf('race'), ip = newIp();
  const r = await Promise.all(Array.from({ length: 15 }, (_, i) => new Client(ip).post('/auth/login', { email, password: `Guess-number-${i}!A` })));
  assert.ok(r.filter((x) => x.status === 401).length <= 6, 'at most the per-minute cap reaches the password check');
});

test('password reset: single use, ends other sessions, old password stops working', async () => {
  const c = await member('reset');
  await new Client().post('/auth/forgot', { email: c.email });
  const token_hash = await mailLink(c.email, 'recovery');
  const next = 'New-Coral-2027!';
  const weak = await new Client().post('/auth/reset', { token_hash, password: 'weak' });
  assert.equal(weak.data.reason, 'weak', 'a weak choice does not burn the link');
  assert.equal((await new Client().post('/auth/reset', { token_hash, password: next })).status, 200);
  assert.equal((await new Client().post('/auth/reset', { token_hash, password: 'Another-One-1!' })).data.error, 'LINK_INVALID');
  assert.equal((await new Client().post('/auth/login', { email: c.email, password: PASSWORD })).status, 401);
  assert.equal((await new Client().post('/auth/login', { email: c.email, password: next })).status, 200);
  const other = sql(`select count(*) from auth.sessions where user_id = '${c.id}'`);
  assert.equal(other, '1', 'only the new sign-in is left');
});

test('reset links expire after 15 minutes', async () => {
  const c = await member('expiry');
  await new Client().post('/auth/forgot', { email: c.email });
  const token_hash = await mailLink(c.email, 'recovery');
  sql(`update auth.users set recovery_sent_at = now() - interval '16 minutes' where id = '${c.id}'`);
  assert.equal((await new Client().post('/auth/reset', { token_hash, password: 'New-Coral-2027!' })).data.error, 'LINK_INVALID');
});

test('changing the password needs the current one', async () => {
  const c = await member('change');
  assert.equal((await c.post('/auth/password', { current: 'Wrong-pass-1!', password: 'New-Coral-2027!' })).status, 401);
  assert.equal((await c.post('/auth/password', { current: PASSWORD, password: 'New-Coral-2027!' })).status, 200);
  assert.ok((await c.get('/session')).data.user, 'still signed in here');
});

test('session cookies are HttpOnly and SameSite, Secure over HTTPS, and end on sign-out', async () => {
  const c = await member('cookies');
  const { handleApi } = await import('../server/app.js');
  const res = await handleApi(new Request('https://example.test/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email: c.email, password: PASSWORD, remember: true }), headers: { 'Content-Type': 'application/json', 'X-LTE-Request': '1', 'CF-Connecting-IP': newIp() },
  }), env);
  const set = res.headers.getSetCookie();
  assert.equal(set.length, 3);
  for (const s of set) assert.match(s, /^__Host-.*Path=\/; HttpOnly; SameSite=Lax; Secure; Max-Age=2592000$/);
  assert.doesNotMatch(await res.text(), /token/, 'no token in the response body');
  await c.post('/auth/logout');
  assert.equal((await c.get('/session')).data.user, null);
});

test('cross-site requests are refused', async () => {
  const c = await member('csrf');
  assert.equal((await c.call('PATCH', '/me', { full_name: 'Hacked' }, { Origin: 'https://evil.test' })).data.error, 'BAD_ORIGIN');
  assert.equal((await c.call('PATCH', '/me', { full_name: 'Hacked' }, { 'X-LTE-Request': '' })).data.error, 'BAD_ORIGIN');
  assert.equal((await c.call('POST', '/pledge', undefined, { 'Content-Type': 'text/plain', Origin: 'https://evil.test' })).status, 403);
  const pre = await c.call('OPTIONS', '/me', undefined, { Origin: 'https://evil.test' });
  assert.equal(pre.status, 403);
  assert.equal(pre.headers.get('access-control-allow-origin'), null);
});

test('mobile apps can sign in with bearer tokens', async () => {
  const c = await member('native'), app = new Client();
  const { data } = await app.post('/auth/login', { email: c.email, password: PASSWORD, client: 'native' });
  assert.ok(data.access_token && data.refresh_token);
  assert.deepEqual(app.jar, {});
  const me = await app.call('GET', '/session', undefined, { Authorization: `Bearer ${data.access_token}` });
  assert.equal(me.data.user.email, c.email);
  assert.ok((await app.post('/auth/refresh', { refresh_token: data.refresh_token })).data.access_token);
});
