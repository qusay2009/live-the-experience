import { ApiError, json, readJson, edgeCached } from '../lib/http.js';
import { db } from '../lib/supabase.js';
import { v, parse, SLUG } from '../lib/validate.js';
import { limit } from '../lib/guard.js';

export const EXPERIENCE_DETAIL = 'id,slug,activity,title_ar,title_en,summary_ar,summary_en,description_ar,description_en,price_jod,duration_min,location_ar,location_en,lat,lng,min_people,max_people,min_age,is_marine,needs_certificate,safety_ar,safety_en,terms_ar,terms_en,includes_ar,includes_en,bring_ar,bring_en,reef_practices,reef_score,instant_confirm,is_demo,rating_avg,rating_count,category:categories(slug,name_ar,name_en),provider:providers(id,business_name,description,is_demo),images:experience_images(asset_key,storage_path,alt_ar,alt_en,sort)';

const SEARCH = {
  q: v.optional(v.text(1, 80)), category: v.optional(v.match(/^[a-z-]{2,31}$/)), place: v.optional(v.text(1, 80)),
  min_price: v.optional(v.num(0, 5000)), max_price: v.optional(v.num(0, 5000)),
  min_duration: v.optional(v.int(0, 1440)), max_duration: v.optional(v.int(0, 1440)),
  date: v.optional(v.date), people: v.optional(v.int(1, 100), 1), reef: v.optional(v.bool, false),
  sort: v.optional(v.oneOf('popular', 'rating', 'price_asc', 'price_desc', 'duration'), 'popular'),
  page: v.optional(v.int(1, 500), 1), size: v.optional(v.int(1, 24), 12),
};

export async function getExperience(env, slug) {
  if (!SLUG.test(slug) || slug.length > 90) return null;
  const [e] = await db(env).get('experiences', {
    select: EXPERIENCE_DETAIL, slug: `eq.${slug}`, status: 'eq.published', 'images.status': 'eq.approved', 'images.order': 'sort.asc', limit: 1,
  });
  return e ?? null;
}

export const catalogRoutes = {
  'GET /experiences': async (ctx) => {
    const q = parse(SEARCH, Object.fromEntries(ctx.url.searchParams));
    await limit(ctx, 'search');
    const args = Object.fromEntries(Object.entries(q).map(([k, val]) => [`p_${k}`, val]));
    // The key is built from validated values in a fixed order, so junk parameters cannot fill the cache.
    return edgeCached(ctx, `search?${new URLSearchParams(Object.entries(args).filter(([, x]) => x !== null))}`, 60, () => db(ctx.env).rpc('search_experiences', args));
  },

  'GET /experiences/:slug': async (ctx, { slug }) => {
    await limit(ctx, 'read');
    return edgeCached(ctx, `experience/${encodeURIComponent(slug)}`, 60, async () => {
      const e = await getExperience(ctx.env, slug);
      if (!e) throw new ApiError(404, 'NOT_FOUND');
      return e;
    });
  },

  // Seats change by the minute, so this is never cached.
  'GET /experiences/:slug/slots': async (ctx, { slug }) => {
    if (!SLUG.test(slug)) throw new ApiError(404, 'NOT_FOUND');
    await limit(ctx, 'read');
    const rows = await db(ctx.env).get('availability', {
      select: 'id,starts_at,capacity,seats_booked,experiences!inner(slug)', 'experiences.slug': `eq.${slug}`, status: 'eq.open',
      starts_at: `gt.${new Date(Date.now() + 3600_000).toISOString()}`, order: 'starts_at.asc', limit: 200,
    });
    return json(rows.map((s) => ({ id: s.id, starts_at: s.starts_at, seats_left: s.capacity - s.seats_booked })));
  },

  'GET /experiences/:slug/reviews': async (ctx, { slug }) => {
    if (!SLUG.test(slug)) throw new ApiError(404, 'NOT_FOUND');
    const { page } = parse({ page: v.optional(v.int(1, 500), 1) }, Object.fromEntries(ctx.url.searchParams));
    await limit(ctx, 'read');
    return edgeCached(ctx, `reviews/${slug}/${page}`, 60, () => db(ctx.env).page('reviews', {
      select: 'id,author_name,rating,reef_rating,comment,is_demo,created_at,experiences!inner(slug)', 'experiences.slug': `eq.${slug}`, status: 'eq.approved', order: 'created_at.desc,id.asc',
    }, page, 6));
  },

  // Everything the home page needs in one cached call.
  'GET /home': async (ctx) => {
    await limit(ctx, 'read');
    return edgeCached(ctx, 'home', 60, async () => {
      const d = db(ctx.env);
      const [popular, stats, reviews, activities] = await Promise.all([
        d.rpc('search_experiences', { p_size: 24 }), d.rpc('public_stats'),
        d.get('reviews', { select: 'id,author_name,rating,reef_rating,comment,is_demo,experiences(slug,title_ar,title_en)', status: 'eq.approved', rating: 'gte.4', order: 'created_at.desc,id.asc', limit: 8 }),
        listActivities(d, 3),
      ]);
      return { experiences: popular.items, stats, reviews, activities };
    });
  },

  'GET /activities': async (ctx) => {
    await limit(ctx, 'read');
    return edgeCached(ctx, 'activities', 30, () => listActivities(db(ctx.env), 50));
  },

  'GET /config': async (ctx) => {
    await limit(ctx, 'read');
    return edgeCached(ctx, 'config', 300, async () => {
      const [rates, settings] = await Promise.all([
        db(ctx.env).get('currency_rates', { select: 'code,units_per_jod,note,updated_at', order: 'code' }), db(ctx.env).get('site_settings', { select: 'key,value' }),
      ]);
      return { rates, settings: Object.fromEntries(settings.map((s) => [s.key, s.value])) };
    });
  },

  'POST /contact': async (ctx) => {
    const b = parse({ name: v.text(2, 80), email: v.email, message: v.text(10, 2000), website: v.optional(v.text(0, 200), '') }, await readJson(ctx.request));
    await limit(ctx, 'contact');
    // "website" is hidden from people. Only bots fill it in.
    if (!b.website) await db(ctx.env).rpc('gw_contact', { p_secret: ctx.env.GATEWAY_SECRET, p_name: b.name, p_email: b.email, p_message: b.message });
    return json({ ok: true }, { status: 201 });
  },

  // Public health probe for uptime monitoring & load balancers.
  'GET /health': async (ctx) => {
    const started = Date.now();
    try {
      const check = await db(ctx.env).rpc('health_check');
      return json({ ok: true, status: 'healthy', db: check, ms: Date.now() - started, time: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return json({ ok: false, status: 'degraded', ms: Date.now() - started, time: new Date().toISOString() }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  },

  // Browser error monitoring. Query strings are dropped because they can hold one-time tokens.
  'POST /telemetry': async (ctx) => {
    const b = parse({ kind: v.oneOf('error', 'vitals'), message: v.optional(v.text(0, 300), ''), page: v.text(1, 200), lcp: v.optional(v.num(0, 120000)), cls: v.optional(v.num(0, 100)) }, await readJson(ctx.request));
    await limit(ctx, 'telemetry');
    console.log(JSON.stringify({ level: b.kind === 'error' ? 'warn' : 'info', event: `client.${b.kind}`, message: b.message.replace(/\?\S*/g, ''), page: b.page.split(/[?#]/)[0], lcp: b.lcp, cls: b.cls }));
    return json({ ok: true }, { status: 202 });
  },
};

const listActivities = (d, n) => d.get('environmental_activities', {
  select: 'id,slug,title_ar,title_en,description_ar,description_en,location_ar,location_en,requirements_ar,requirements_en,needs_certificate,starts_at,capacity,joined_count,is_demo',
  is_open: 'eq.true', starts_at: `gt.${new Date().toISOString()}`, order: 'starts_at.asc', limit: n,
});
