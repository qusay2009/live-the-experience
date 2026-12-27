import { ApiError, json, readJson } from '../lib/http.js';
import { authCall, db } from '../lib/supabase.js';
import { v, parse } from '../lib/validate.js';
import { limit, fingerprint } from '../lib/guard.js';
import { claims } from '../lib/session.js';

const event = async (ctx, name, email) =>
  db(ctx.env).rpc('gw_auth_event', { p_secret: ctx.env.GATEWAY_SECRET, p_event: name, p_email: email ? await fingerprint(ctx.env, email) : null, p_ip: await ctx.ipHash() });

const upstream = (r) => {
  if (r.status === 429) return new ApiError(429, 'RATE_LIMITED', { retry_after: 60 });
  return new ApiError(r.status >= 500 ? 503 : 400, r.status >= 500 ? 'UPSTREAM_UNAVAILABLE' : 'INVALID_INPUT');
};

// Checks a password with the shared lockout. Used by sign-in and by "change password".
async function verifyPassword(ctx, email, password) {
  const args = { p_secret: ctx.env.GATEWAY_SECRET, p_email: await fingerprint(ctx.env, email), p_ip: await ctx.ipHash() };
  await limit(ctx, 'login-pair', `${email}|${ctx.network}`); // atomic, so parallel guesses cannot race past the lock
  const wait = await db(ctx.env).rpc('gw_login_wait', args);
  if (wait > 0) throw new ApiError(429, 'LOGIN_LOCKED', { retry_after: wait });
  const r = await authCall(ctx.env, 'token?grant_type=password', { body: { email, password } });
  if (r.ok) {
    await db(ctx.env).rpc('gw_login_result', { ...args, p_ok: true });
    return r.data;
  }
  // Supabase reports this only after the password was correct, so it reveals nothing to a guesser.
  if (r.code === 'email_not_confirmed') throw new ApiError(403, 'EMAIL_NOT_CONFIRMED');
  if (r.status === 429 || r.status >= 500) throw upstream(r);
  const locked = await db(ctx.env).rpc('gw_login_result', { ...args, p_ok: false });
  if (locked > 0) throw new ApiError(429, 'LOGIN_LOCKED', { retry_after: locked });
  throw new ApiError(401, 'INVALID_CREDENTIALS'); // same answer whether or not the email exists
}

// ---------- two-step verification (a 6-digit code from an authenticator app)
const code6 = v.match(/^\d{6}$/);
const factorsOf = async (ctx, token) => {
  const r = await authCall(ctx.env, 'user', { method: 'GET', token });
  if (!r.ok) throw r.status >= 500 || r.status === 429 ? upstream(r) : new ApiError(401, 'AUTH_REQUIRED');
  return r.data.factors ?? [];
};
// Checks a code and returns tokens that carry the second step.
async function verifyCode(ctx, token, factor, code) {
  await limit(ctx, 'mfa', ctx.session.userId() ?? claims(token)?.sub);
  const c = await authCall(ctx.env, `factors/${factor.id}/challenge`, { token, body: {} });
  if (!c.ok) throw upstream(c);
  const r = await authCall(ctx.env, `factors/${factor.id}/verify`, { token, body: { challenge_id: c.data.id, code } });
  if (!r.ok) throw r.status >= 500 || r.status === 429 ? upstream(r) : new ApiError(400, 'WRONG_CODE');
  return r.data;
}
const keepSession = (ctx, data) => { if (ctx.session.native) return nativeTokens(data); ctx.session.start(data, ctx.session.keep); return { ok: true }; };

const nativeTokens = (d) => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_in: d.expires_in });

async function finishReset(ctx, token, password) {
  const u = await authCall(ctx.env, 'user', { method: 'PUT', token, body: { password } });
  // Whoever had the old password is signed out everywhere.
  await authCall(ctx.env, 'logout?scope=global', { token });
  ctx.session.end();
  if (!u.ok) throw u.code === 'same_password' ? new ApiError(409, 'SAME_PASSWORD') : upstream(u);
  await event(ctx, 'password.reset', claims(token)?.email);
  return json({ ok: true });
}

export const authRoutes = {
  'POST /auth/register': async (ctx) => {
    const body = parse({ full_name: v.text(2, 80), email: v.email, password: v.newPassword, locale: v.optional(v.oneOf('ar', 'en'), 'ar'), accept: v.bool }, await readJson(ctx.request));
    if (!body.accept) throw new ApiError(400, 'INVALID_INPUT', { field: 'accept', reason: 'required' });
    await limit(ctx, 'register');
    await limit(ctx, 'register-email', body.email);
    const r = await authCall(ctx.env, 'signup', { body: { email: body.email, password: body.password, data: { full_name: body.full_name, locale: body.locale } } });
    if (!r.ok && r.code === 'weak_password') throw new ApiError(400, 'INVALID_INPUT', { field: 'password', reason: 'weak' });
    if (!r.ok && !['user_already_exists', 'email_exists'].includes(r.code)) throw upstream(r);
    await event(ctx, 'register', body.email);
    return json({ ok: true }, { status: 202 }); // identical for new and existing emails
  },

  'POST /auth/resend': async (ctx) => {
    const { email } = parse({ email: v.email }, await readJson(ctx.request));
    await limit(ctx, 'forgot');
    await limit(ctx, 'forgot-email', email);
    ctx.waitUntil(authCall(ctx.env, 'resend', { body: { type: 'signup', email } }).catch(() => {}));
    return json({ ok: true }, { status: 202 });
  },

  'POST /auth/confirm': async (ctx) => {
    const { token_hash } = parse({ token_hash: v.match(/^[\w-]{20,200}$/) }, await readJson(ctx.request));
    await limit(ctx, 'verify');
    const r = await authCall(ctx.env, 'verify', { body: { type: 'email', token_hash } });
    if (!r.ok) throw r.status >= 500 || r.status === 429 ? upstream(r) : new ApiError(400, 'LINK_INVALID');
    ctx.session.start(r.data, false);
    return json({ ok: true });
  },

  'POST /auth/login': async (ctx) => {
    const body = parse({ email: v.email, password: v.password, remember: v.optional(v.bool, false), client: v.optional(v.oneOf('web', 'native'), 'web') }, await readJson(ctx.request));
    await limit(ctx, 'login');
    const data = await verifyPassword(ctx, body.email, body.password);
    if (body.client === 'native') return json(nativeTokens(data));
    ctx.session.start(data, body.remember);
    return json({ ok: true });
  },

  // For mobile apps, which hold their own refresh token in the device keychain. Browsers renew through cookies instead.
  'POST /auth/refresh': async (ctx) => {
    const { refresh_token } = parse({ refresh_token: v.text(8, 200) }, await readJson(ctx.request));
    await limit(ctx, 'verify');
    const r = await authCall(ctx.env, 'token?grant_type=refresh_token', { body: { refresh_token } });
    if (!r.ok) throw r.status >= 500 || r.status === 429 ? upstream(r) : new ApiError(401, 'AUTH_REQUIRED');
    return json(nativeTokens(r.data));
  },

  'POST /auth/logout': async (ctx) => {
    const token = await ctx.session.token();
    if (token) await authCall(ctx.env, 'logout?scope=local', { token });
    ctx.session.end();
    return json({ ok: true });
  },

  'POST /auth/forgot': async (ctx) => {
    const { email } = parse({ email: v.email }, await readJson(ctx.request));
    await limit(ctx, 'forgot');
    await limit(ctx, 'forgot-email', email);
    // Sent after the response, so timing does not reveal whether the account exists.
    ctx.waitUntil(Promise.all([authCall(ctx.env, 'recover', { body: { email } }), event(ctx, 'password.forgot', email)]).catch(() => {}));
    return json({ ok: true }, { status: 202 });
  },

  'POST /auth/reset': async (ctx) => {
    const body = parse({ token_hash: v.match(/^[\w-]{20,200}$/), password: v.newPassword }, await readJson(ctx.request));
    await limit(ctx, 'verify');
    const r = await authCall(ctx.env, 'verify', { body: { type: 'recovery', token_hash: body.token_hash } });
    if (!r.ok) throw r.status >= 500 || r.status === 429 ? upstream(r) : new ApiError(400, 'LINK_INVALID');
    if (r.data.user?.factors?.some((f) => f.status === 'verified')) {
      // An email link alone must not beat two-step verification. This session can do no more than ask for the code.
      ctx.session.start(r.data, false);
      return json({ code_needed: true });
    }
    return finishReset(ctx, r.data.access_token, body.password);
  },
  'POST /auth/reset-code': async (ctx) => {
    const token = await ctx.requireToken();
    const body = parse({ code: code6, password: v.newPassword }, await readJson(ctx.request));
    // Only a session opened by the emailed link may set a password without the current one.
    if (!claims(token)?.amr?.some((a) => ['otp', 'recovery', 'magiclink'].includes(a.method))) throw new ApiError(403, 'FORBIDDEN');
    const factor = (await factorsOf(ctx, token)).find((f) => f.status === 'verified');
    if (!factor) throw new ApiError(403, 'FORBIDDEN');
    return finishReset(ctx, (await verifyCode(ctx, token, factor, body.code)).access_token, body.password);
  },

  'POST /auth/mfa/start': async (ctx) => {
    const token = await ctx.requireToken();
    const { password } = parse({ password: v.password }, await readJson(ctx.request));
    await limit(ctx, 'write', ctx.session.userId());
    // Someone at an unlocked computer must not be able to tie the account to their own phone.
    const fresh = await verifyPassword(ctx, claims(token)?.email, password);
    await authCall(ctx.env, 'logout?scope=local', { token: fresh.access_token });
    const old = await factorsOf(ctx, token);
    if (old.some((f) => f.status === 'verified')) throw new ApiError(409, 'INVALID_STATE');
    for (const f of old) await authCall(ctx.env, `factors/${f.id}`, { method: 'DELETE', token });
    const r = await authCall(ctx.env, 'factors', { token, body: { factor_type: 'totp', friendly_name: 'app', issuer: 'Live the Experience' } });
    if (!r.ok) throw upstream(r);
    return json({ secret: r.data.totp.secret, uri: r.data.totp.uri });
  },
  // Finishes turning it on, and is also the second step after signing in.
  'POST /auth/mfa/verify': async (ctx) => {
    const token = await ctx.requireToken();
    const { code } = parse({ code: code6 }, await readJson(ctx.request));
    const list = await factorsOf(ctx, token), on = list.find((f) => f.status === 'verified'), factor = on ?? list[0];
    if (!factor) throw new ApiError(409, 'INVALID_STATE');
    const data = await verifyCode(ctx, token, factor, code);
    if (!on) { await authCall(ctx.env, 'logout?scope=others', { token: data.access_token }); await db(ctx.env, data.access_token).rpc('log_second_step', { p_on: true }); }
    return json(keepSession(ctx, data));
  },
  'POST /auth/mfa/off': async (ctx) => {
    const token = await ctx.requireToken();
    const { code } = parse({ code: code6 }, await readJson(ctx.request));
    const factor = (await factorsOf(ctx, token)).find((f) => f.status === 'verified');
    if (!factor) throw new ApiError(409, 'INVALID_STATE');
    const data = await verifyCode(ctx, token, factor, code), out = keepSession(ctx, data);
    const r = await authCall(ctx.env, `factors/${factor.id}`, { method: 'DELETE', token: data.access_token });
    if (!r.ok) throw upstream(r);
    await db(ctx.env, data.access_token).rpc('log_second_step', { p_on: false });
    return json(out);
  },

  'POST /auth/password': async (ctx) => {
    const token = await ctx.requireToken();
    const body = parse({ current: v.password, password: v.newPassword }, await readJson(ctx.request));
    const email = claims(token)?.email;
    await limit(ctx, 'write', ctx.session.userId());
    const fresh = await verifyPassword(ctx, email, body.current);
    const strong = claims(token)?.aal === 'aal2' && !ctx.session.native; // keep the session that already passed the second step
    const u = await authCall(ctx.env, 'user', { method: 'PUT', token: strong ? token : fresh.access_token, body: { password: body.password } });
    if (!u.ok) {
      await authCall(ctx.env, 'logout?scope=local', { token: fresh.access_token });
      if (u.code === 'insufficient_aal') throw new ApiError(403, 'CODE_NEEDED');
      throw u.code === 'same_password' ? new ApiError(409, 'SAME_PASSWORD') : upstream(u);
    }
    await authCall(ctx.env, 'logout?scope=others', { token: strong ? token : fresh.access_token });
    if (!ctx.session.native && !strong) ctx.session.start(fresh, ctx.session.keep);
    await event(ctx, 'password.change', email);
    return json(ctx.session.native ? nativeTokens(fresh) : { ok: true });
  },
};
