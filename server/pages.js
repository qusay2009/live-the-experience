import { SECURITY_HEADERS } from './headers.js';
import { getExperience } from './routes/catalog.js';
import { db } from './lib/supabase.js';

/* global HTMLRewriter */
const html = (res, status, cache) => {
  const out = new Response(res.body, { status, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache } });
  return out;
};
const page = (context, path) => context.env.ASSETS.fetch(new URL(path, context.request.url));
// Safe inside <script>: "<" can never close the tag, whatever a provider typed.
const inert = (data) => JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');

// /experiences/:slug. The static template plus this listing's real title, description, prices and structured data,
// so search engines and link previews see the content without running JavaScript.
export async function experiencePage(context, lang) {
  const { params, env, request } = context, prefix = lang === 'en' ? '/en' : '', origin = env.SITE_URL?.replace(/\/$/, '') || new URL(request.url).origin;
  let e;
  try { e = await getExperience(env, String(params.slug)); } catch { return html(await page(context, `${prefix}/experience-details`), 200, 'no-store'); } // database down: the page retries in the browser
  if (!e) return html(await page(context, `${prefix}/404`), 404, 'no-store');
  const title = `${e[`title_${lang}`]} | ${lang === 'en' ? 'Live the Experience' : 'عيش التجربة'}`, summary = e[`summary_${lang}`], url = (p) => `${origin}${p}/experiences/${e.slug}`;
  const photo = e.images[0]?.storage_path ? `${origin}/api/media/experience-images/${e.images[0].storage_path}` : `${origin}/og.jpg`;
  const data = {
    '@context': 'https://schema.org', '@type': 'Product', name: e[`title_${lang}`], description: summary, image: photo, url: url(prefix), category: e.category[`name_${lang}`],
    // Prices and ratings of Demo listings are not offers, so they are never announced to search engines as such.
    ...(!e.is_demo && { offers: { '@type': 'Offer', price: String(e.price_jod), priceCurrency: 'JOD', availability: 'https://schema.org/InStock', url: url(prefix) } }),
    ...(!e.is_demo && e.rating_count > 0 && { aggregateRating: { '@type': 'AggregateRating', ratingValue: String(e.rating_avg), reviewCount: e.rating_count } }),
  };
  const attr = (name, value) => ({ element: (el) => { el.setAttribute(name, value); } });
  const res = new HTMLRewriter()
    .on('title', { element: (el) => { el.setInnerContent(title); } })
    .on('meta[name="robots"]', { element: (el) => { if (!e.is_demo) el.remove(); } })
    .on('meta[name="description"]', attr('content', summary)).on('meta[property="og:title"]', attr('content', title)).on('meta[property="og:description"]', attr('content', summary))
    .on('meta[property="og:url"]', attr('content', url(prefix))).on('meta[property="og:image"]', attr('content', photo))
    .on('link[rel="canonical"]', attr('href', url(prefix))).on('link[hreflang="ar"]', attr('href', url(''))).on('link[hreflang="x-default"]', attr('href', url(''))).on('link[hreflang="en"]', attr('href', url('/en')))
    .on('a.lang', attr('href', `${lang === 'en' ? '' : '/en'}/experiences/${e.slug}`))
    .on('#ssr-title', { element: (el) => { el.setInnerContent(e[`title_${lang}`]); } }).on('#ssr-summary', { element: (el) => { el.setInnerContent(summary); } })
    .on('#ssr-body', { element: (el) => { el.setInnerContent(e[`description_${lang}`]); } })
    .on('head', { element: (el) => { el.append(`<script type="application/ld+json">${inert(data)}</script>`, { html: true }); } })
    .on('main', { element: (el) => { el.append(`<script type="application/json" id="experience-data">${inert(e)}</script>`, { html: true }); } })
    .transform(await page(context, `${prefix}/experience-details`));
  return html(res, 200, 'public, max-age=0, s-maxage=60');
}

export async function sitemap(context) {
  const { env, request } = context, origin = env.SITE_URL?.replace(/\/$/, '') || new URL(request.url).origin;
  const { paths } = await (await page(context, '/site.json')).json();
  // Demo listings stay out of search results until real ones replace them.
  const rows = await db(env).get('experiences', { select: 'slug,updated_at', status: 'eq.published', is_demo: 'eq.false', order: 'updated_at.desc', limit: 5000 }).catch(() => []);
  const entry = (path, mod) => ['', '/en'].map((p) => `<url><loc>${origin}${p}${path}</loc>${mod ? `<lastmod>${mod.slice(0, 10)}</lastmod>` : ''}<xhtml:link rel="alternate" hreflang="ar" href="${origin}${path}"/><xhtml:link rel="alternate" hreflang="en" href="${origin}/en${path}"/></url>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${paths.map((p) => entry(p)).join('')}${rows.map((r) => entry(`/experiences/${r.slug}`, r.updated_at)).join('')}</urlset>`;
  return new Response(xml, { headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
