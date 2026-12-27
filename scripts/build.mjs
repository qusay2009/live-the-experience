// Builds src/ into dist/: static HTML in Arabic (/) and English (/en), hashed CSS and JS, responsive images, headers.
// Run: npm run build      Set SITE_URL to the real address for a production build.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { build } from 'esbuild';
import sharp from 'sharp';
import { covers, reefScene, writeArt } from './art.mjs';
import { pages } from './pages.mjs';
import { CSP_WORLD, SECURITY_HEADERS } from '../server/headers.js';
import { readVars } from './lib-local.mjs';

const SITE = (process.env.SITE_URL ?? readVars().SITE_URL ?? 'http://localhost:8788').replace(/\/$/, '');
const OUT = 'dist', read = (f) => readFileSync(f, 'utf8');
const write = (f, data) => { mkdirSync(dirname(join(OUT, f)), { recursive: true }); writeFileSync(join(OUT, f), data); };
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
cpSync('src/static', OUT, { recursive: true });
writeArt(`${OUT}/art`);

// ---------- photos: AVIF and WebP in three widths. Upright photos are cropped to 4:3, the shape every frame uses. Cached between builds in node_modules/.cache.
const manifest = JSON.parse(read('src/images/manifest.json')), photos = {}, cache = 'node_modules/.cache/photos';
mkdirSync(cache, { recursive: true }); mkdirSync(`${OUT}/images`, { recursive: true });
for (const [key, meta] of Object.entries(manifest)) {
  const src = `src/images/${meta.file}`, { width, height } = await sharp(src).metadata();
  photos[key] = (key === 'hero' ? [800, 1400, 2200] : [480, 900, 1400]).filter((w, i) => !i || w <= width);
  await Promise.all(photos[key].flatMap((w) => [['avif', { quality: 50, effort: 3 }], ['webp', { quality: 74 }]].map(async ([ext, opt]) => {
    const name = `${key}-${w}.${ext}`;
    if (!existsSync(`${cache}/${name}`)) await sharp(src).rotate().resize(height > width ? { width: w, height: Math.round(w * 0.75), position: 'attention' } : { width: w, withoutEnlargement: true })[ext](opt).toFile(`${cache}/${name}`);
    cpSync(`${cache}/${name}`, `${OUT}/images/${name}`);
  })));
}

// ---------- CSS and JS, split by page and named by content hash
const common = { bundle: true, minify: true, metafile: true, outdir: `${OUT}/assets`, entryNames: '[name]-[hash]', assetNames: '[name]-[hash]', chunkNames: 'c-[name]-[hash]', legalComments: 'none', logLevel: 'warning', target: ['es2022', 'safari16.4'] };
const css = await build({ ...common, entryPoints: ['src/css/main.css', 'src/css/map.css'], loader: { '.woff2': 'file', '.png': 'file' } });
const outOf = (r, entry) => `/${relative(OUT, Object.entries(r.metafile.outputs).find(([, o]) => o.entryPoint === entry)[0])}`;
const mainCss = outOf(css, 'src/css/main.css'), mapCss = outOf(css, 'src/css/map.css');
const js = await build({ ...common, entryPoints: ['src/js/app.js'], format: 'esm', splitting: true, define: { __PHOTOS__: JSON.stringify(photos), __ART__: JSON.stringify(Object.keys(covers)), __MAP_CSS__: JSON.stringify(mapCss) } });
const boot = await build({ ...common, entryPoints: ['src/js/boot.js'], format: 'iife' });
const font = `/assets/${readdirSync(`${OUT}/assets`).find((f) => /^cairo-arabic-wght.*woff2$/.test(f))}`;
const fontEn = `/assets/${readdirSync(`${OUT}/assets`).find((f) => /^cairo-latin-wght.*woff2$/.test(f))}`;

// ---------- HTML
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const partial = (f) => read(`src/partials/${f}`);
const srcset = (key, ext) => photos[key].map((w) => `/images/${key}-${w}.${ext} ${w}w`).join(', ');
const hero = photos.hero
  ? `<picture><source type="image/avif" srcset="${srcset('hero', 'avif')}" sizes="100vw"><img src="/images/hero-${photos.hero[0]}.webp" srcset="${srcset('hero', 'webp')}" sizes="100vw" alt="[[${manifest.hero.alt_ar}|${manifest.hero.alt_en}]]" width="2200" height="1400" fetchpriority="high"></picture>`
  : '<img src="/art/hero.svg" alt="[[رسم لغواص فوق الشعاب المرجانية|Drawing of a diver above a coral reef]]" width="800" height="600" fetchpriority="high">';
const credits = Object.keys(manifest).length
  ? `<ul>${Object.values(manifest).map((m) => `<li>[[${m.alt_ar}|${m.alt_en}]]: <a href="${esc(m.source)}" target="_blank" rel="noopener">${esc(m.author)}</a>[[،|,]] ${m.license_url ? `<a href="${esc(m.license_url)}" target="_blank" rel="license noopener">${esc(m.license)}</a>` : esc(m.license)}${m.place_ar ? ` ([[${m.place_ar}|${m.place_en}]])` : ''}</li>`).join('')}</ul><p class="note">[[كل الصور مأخوذة في العقبة، وصورة وادي رم في وادي رم نفسه. لا يظهر فيها وجه يمكن التعرف عليه، ولا مزوّدو المنصة. قُصّت بعض الصور وضُغطت للموقع، وأُزيل اسم مكتوب على قارب الصيد. التجارب التي لم نجد لها صورة مرخصة من العقبة يظهر عليها رسم. خلفية المشهد ثلاثي الأبعاد مأخوذة من صورة العقبة الأولى في هذه القائمة، بعد قصها وتغطية شخصين بعيدين فيها.|Every photo was taken in Aqaba, and the Wadi Rum photo in Wadi Rum itself. No recognisable face appears, and none show hosts on this platform. Some were cropped, all were compressed, and a name painted on the fishing boat was removed. Experiences with no licensed Aqaba photo show a drawing. The 3D scene’s backdrop is the first Aqaba photo in this list, cropped, with two distant people covered.]]</p>`
  : '<p>[[لا يستخدم الموقع صوراً فوتوغرافية حالياً.|The site does not use any photographs yet.]]</p>';
const authArt = `<svg viewBox="0 0 800 900" preserveAspectRatio="xMidYMax slice">${reefScene().replace(/^<svg[^>]*><title.*?<\/title>/, '<g transform="translate(-200 380)">').replace('</svg>', '</g>')}</svg>`;
const blocks = { logo: partial('logo.svg').trim(), sprite: partial('icons.svg').replace(/\n/g, ''), reefsim: partial('reefsim.html'), reef: reefScene(), pwrules: partial('pwrules.html').trim(), hero, authart: authArt, photo_credits: credits, year: new Date().getFullYear(), font, boot: outOf(boot, 'src/js/boot.js'), css: mainCss, app: outOf(js, 'src/js/app.js'), site: SITE };
// The logo's clip path id must be unique for each copy on a page.
let logoId = 0;

function render(page, lang) {
  const i = lang === 'ar' ? 0 : 1, prefix = i ? '/en' : '', at = (l) => `${SITE}${l === 'en' ? '/en' : ''}${page.path}`;
  const org = page.file === 'home' && `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'LIVE THE EXPERIENCE', alternateName: 'عيش التجربة', url: `${SITE}/`, inLanguage: ['ar', 'en'], potentialAction: { '@type': 'SearchAction', target: `${SITE}${prefix}/experiences?q={q}`, 'query-input': 'required name=q' } })}</script>`;
  const vars = {
    ...blocks, font: i ? fontEn : font, lang, dir: i ? 'ltr' : 'rtl', title: esc(page.title[i]), description: esc(page.description[i]), canonical: at(lang), url_ar: at('ar'), url_en: at('en'), page: page.page, category: page.category ?? '',
    h1: page.h1?.[i] ?? '', intro: page.intro?.[i] ?? '', robots: page.noindex || page.template ? '<meta name="robots" content="noindex">' : '', switch: `${i ? '' : '/en'}${page.path}`, extra_css: '', jsonld: org || '', content: read(`src/pages/${page.file}.html`),
  };
  let html = partial('layout.html');
  for (let pass = 0; pass < 4; pass++) html = html.replace(/\{\{icon:([a-z]+)\}\}/g, '<svg class="icon icon-$1" aria-hidden="true"><use href="#i-$1"/></svg>').replace(/\{\{([a-z0-9_]+)\}\}/gi, (m, k) => { if (!(k in vars)) throw new Error(`Unknown {{${k}}} in ${page.file}`); return vars[k]; });
  html = html.replace(/\[\[([^|\]]*)\|([^\]]*)\]\]/g, (_, ar, en) => (i ? en : ar));
  html = html.replace(/(href|action)="~(\/[^"]*)"/g, (_, a, h) => `${a}="${prefix}${h}"`);
  html = html.replace(/id="lm"([\s\S]*?)url\(#lm\)/g, (_, mid) => { const id = `lm${logoId++}`; return `id="${id}"${mid}url(#${id})`; });
  if (/\[\[|\{\{|"~\//.test(html)) throw new Error(`Unresolved template mark in ${page.file}`);
  return html;
}
for (const page of pages) for (const lang of ['ar', 'en']) write(`${lang === 'en' ? 'en/' : ''}${page.path === '/' ? 'index' : page.path.slice(1)}.html`, render(page, lang));

// ---------- icons, social image, manifest, robots, headers
const favicon = Buffer.from(read('src/static/favicon.svg'));
for (const s of [180, 192, 512]) await sharp(favicon, { density: 600 }).resize(s, s).flatten(s === 180 ? { background: '#073b55' } : false).png().toFile(`${OUT}/icon-${s}.png`);
write('site.webmanifest', JSON.stringify({ name: 'عيش التجربة | LIVE THE EXPERIENCE', short_name: 'عيش التجربة', lang: 'ar', dir: 'rtl', start_url: '/', display: 'standalone', background_color: '#04384f', theme_color: '#04384f', icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })) }));
write('robots.txt', `User-agent: *\nDisallow: /api/\nDisallow: /admin\nDisallow: /provider\nDisallow: /profile\nDisallow: /bookings\nDisallow: /checkout\nDisallow: /favorites\nSitemap: ${SITE}/sitemap.xml\n`);
const list = Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${v}`).join('\n');
write('_headers', `/*\n${list}\n  ! Access-Control-Allow-Origin\n  Cache-Control: public, max-age=0, must-revalidate\n\n${['/live', '/en/live'].map((p) => `${p}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${CSP_WORLD}\n\n`).join('')}/assets/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n\n/images/*\n  ! Cache-Control\n  Cache-Control: public, max-age=604800, stale-while-revalidate=86400\n\n/art/*\n  ! Cache-Control\n  Cache-Control: public, max-age=604800, stale-while-revalidate=86400\n`);
// Only these addresses run server code. Everything else is a static file straight from the CDN.
write('_routes.json', JSON.stringify({ version: 1, include: ['/api/*', '/experiences/*', '/en/experiences/*', '/sitemap.xml'], exclude: [] }));
write('site.json', JSON.stringify({ paths: pages.filter((p) => !p.noindex && !p.template).map((p) => p.path) }));
const size = (re) => Object.entries({ ...js.metafile.outputs, ...css.metafile.outputs }).filter(([f]) => re.test(f)).map(([f, o]) => `${relative(`${OUT}/assets`, f)} ${(o.bytes / 1024).toFixed(1)} KB`).join(', ');
console.log(`Built ${pages.length * 2} pages for ${SITE}\n${Object.keys(photos).length} photos\n${size(/(app|main)-.*\.(js|css)$/)}`);
if (/localhost/.test(SITE)) console.log('Note: SITE_URL is localhost. Set it before a production build so canonical links and the sitemap are right.');
