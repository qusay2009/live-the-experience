// The built site as visitors and search engines receive it. Needs the site running on :8788 (npm run dev).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const get = (p) => fetch(`http://localhost:8788${p}`, { redirect: 'manual' });
const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`);

test('security headers on pages, assets, rendered pages and the API', async () => {
  const asset = files('dist/assets').find((f) => f.endsWith('.js')).slice(4);
  for (const p of ['/', '/en/login', asset, '/experiences/coral-reef-dive', '/api/config']) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get('content-security-policy'), /default-src 'none'/, p);
    assert.doesNotMatch(r.headers.get('content-security-policy'), /unsafe/, p);
    assert.match(r.headers.get('strict-transport-security'), /max-age=31536000/, p);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff', p);
    assert.equal(r.headers.get('x-frame-options'), 'DENY', p);
    assert.equal(r.headers.get('access-control-allow-origin'), null, p);
  }
});
test('only the page of the virtual world may start WebAssembly, and it still may not run eval or outside scripts', async () => {
  for (const p of ['/live', '/en/live']) { const csp = (await get(p)).headers.get('content-security-policy'); assert.match(csp, /script-src 'self' 'wasm-unsafe-eval';/); assert.equal(csp.match(/default-src/g).length, 1, 'one policy, not two'); assert.doesNotMatch(csp, /'unsafe-eval'|'unsafe-inline'/); }
});
test('private files are not served', async () => {
  for (const p of ['/.env', '/.dev.vars', '/.git/config', '/package.json', '/wrangler.jsonc', '/server/app.js', '/supabase/seed.sql']) assert.equal((await get(p)).status, 404, p);
  assert.deepEqual(files('dist').filter((f) => /\.map$|\.env|\.sql$|\.bak$|~$/.test(f)), []);
});
test('no secret and no inline code in the built site', () => {
  for (const f of files('dist').filter((x) => /\.(html|js|css|json)$/.test(x))) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /service_role|sb_secret_|GATEWAY_SECRET|sb_publishable_/, f);
    if (f.endsWith('.html')) { assert.doesNotMatch(s, /\son[a-z]+="|\sstyle="|<script(?![^>]*(src=|ld\+json))/, f); assert.equal((s.match(/<h1[\s>]/g) ?? []).length, 1, `one h1 in ${f}`); }
  }
});
test('an experience page has its own title, languages and Demo handling before JavaScript runs', async () => {
  const ar = await (await get('/experiences/coral-reef-dive')).text(), en = await (await get('/en/experiences/coral-reef-dive')).text();
  assert.match(en, /<title>Dive the coral gardens/); assert.match(en, /<html lang="en" dir="ltr"/); assert.match(ar, /<html lang="ar" dir="rtl"/);
  assert.match(ar, /hreflang="en" href="[^"]*\/en\/experiences\/coral-reef-dive"/);
  assert.match(en, /name="robots" content="noindex"/); assert.doesNotMatch(en, /"@type":"Offer"/);
  assert.equal((await get('/experiences/not-a-real-one')).status, 404);
  assert.equal((await get('/nowhere')).status, 404);
});
test('sitemap and robots', async () => {
  const map = await (await get('/sitemap.xml')).text(), robots = await (await get('/robots.txt')).text();
  assert.match(map, /<urlset/); assert.doesNotMatch(map, /\/admin|\/profile|coral-reef-dive/);
  assert.match(robots, /Sitemap: /);
});
