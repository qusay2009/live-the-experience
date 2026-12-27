import { ApiError, json } from './lib/http.js';
import { Session } from './lib/session.js';
import { allowlist, checkOrigin, clientNetwork, fingerprint } from './lib/guard.js';
import { authRoutes } from './routes/auth.js';
import { catalogRoutes } from './routes/catalog.js';
import { meRoutes } from './routes/me.js';
import { providerRoutes } from './routes/provider.js';
import { adminRoutes } from './routes/admin.js';
import { media } from './routes/media.js';

// The whole API as one standard fetch handler: (Request, env) => Response. It keeps nothing in memory between requests,
// so it can run as any number of copies on Cloudflare, or behind a load balancer on any other host.
const routes = Object.entries({ ...authRoutes, ...catalogRoutes, ...meRoutes, ...providerRoutes, ...adminRoutes })
  .map(([key, handler]) => {
    const [method, path] = key.split(' ');
    return { method, parts: path.slice(1).split('/'), handler };
  })
  // Literal segments win over ":param" ones, e.g. /activities/mine before /activities/:id.
  .sort((a, b) => a.parts.filter((p) => p[0] === ':').length - b.parts.filter((p) => p[0] === ':').length);

function find(method, parts) {
  let pathExists = false;
  for (const r of routes) {
    if (r.parts.length !== parts.length || !r.parts.every((p, i) => p[0] === ':' || p === parts[i])) continue;
    pathExists = true;
    if (r.method === method) return { handler: r.handler, params: Object.fromEntries(r.parts.flatMap((p, i) => (p[0] === ':' ? [[p.slice(1), parts[i]]] : []))) };
  }
  throw new ApiError(pathExists ? 405 : 404, pathExists ? 'METHOD_NOT_ALLOWED' : 'NOT_FOUND');
}

const REQUIRED_ENV = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'GATEWAY_SECRET'];

export async function handleApi(request, env, waitUntil = () => {}) {
  const started = Date.now(), url = new URL(request.url), id = crypto.randomUUID();
  const origin = request.headers.get('origin');
  const cors = origin && allowlist(env).includes(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-LTE-Request', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE', Vary: 'Origin' }
    : {};
  if (request.method === 'OPTIONS') return new Response(null, { status: cors.Vary ? 204 : 403, headers: cors });

  let response, session;
  try {
    if (REQUIRED_ENV.some((k) => !env[k]) || env.GATEWAY_SECRET.length < 32) throw new ApiError(503, 'NOT_CONFIGURED');
    session = new Session(request, env);
    if (request.method !== 'GET' && request.method !== 'HEAD') checkOrigin(request, env, session.native);
    const network = clientNetwork(request);
    let ipHash;
    const ctx = {
      request, env, url, session, network, waitUntil,
      ipHash: () => (ipHash ??= fingerprint(env, network)),
      requireToken: async () => {
        const token = await session.token();
        if (!token) throw new ApiError(401, 'AUTH_REQUIRED');
        return token;
      },
    };
    const parts = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '').split('/');
    if (parts[0] === 'media' && request.method === 'GET') response = await media(ctx, parts[1], parts.slice(2).join('/'));
    else {
      const { handler, params } = find(request.method, parts);
      response = await handler(ctx, params);
    }
  } catch (e) {
    if (e instanceof ApiError) {
      response = json({ error: e.code, ...e.extra }, { status: e.status, headers: e.extra.retry_after ? { 'Retry-After': String(e.extra.retry_after) } : {} });
    } else {
      console.error(JSON.stringify({ level: 'error', event: 'unhandled', id, name: e?.name, message: String(e?.message).slice(0, 200) }));
      response = json({ error: 'SERVER_ERROR', id }, { status: 500 });
    }
  }

  response = new Response(response.body, response);
  for (const [k, val] of Object.entries(cors)) response.headers.set(k, val);
  for (const c of session?.setCookies ?? []) response.headers.append('Set-Cookie', c);
  if (session?.setCookies.length) response.headers.set('Cache-Control', 'no-store'); // never cache a response that carries a session
  response.headers.set('X-Request-Id', id);
  // Request log: path and outcome only. No bodies, emails, cookies, tokens or query strings.
  console.log(JSON.stringify({ level: 'info', event: 'request', id, method: request.method, path: url.pathname, status: response.status, ms: Date.now() - started }));
  return response;
}
