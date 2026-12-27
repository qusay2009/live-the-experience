import { ApiError, json, readJson } from '../lib/http.js';
import { db, storage } from '../lib/supabase.js';
import { v, parse, PHONE } from '../lib/validate.js';
import { limit } from '../lib/guard.js';

async function provider(ctx) {
  const token = await ctx.requireToken();
  if (ctx.request.method !== 'GET') await limit(ctx, 'write', ctx.session.userId());
  return { d: db(ctx.env, token), token };
}
const line = v.text(1, 200), lines = v.optional(v.list(line, 12), []);

const EXPERIENCE = {
  category_id: v.int(1, 4), activity: v.optional(v.match(/^[a-z][a-z-]{1,40}$/), 'custom'),
  title_ar: v.text(4, 120), title_en: v.text(4, 120), summary_ar: v.text(10, 300), summary_en: v.text(10, 300),
  description_ar: v.text(30, 5000), description_en: v.text(30, 5000), price_jod: (x, f) => Math.round(v.num(0, 5000)(x, f) * 100) / 100,
  duration_min: v.int(15, 1440), location_ar: v.text(2, 120), location_en: v.text(2, 120),
  lat: v.optional(v.num(29.2, 30.2)), lng: v.optional(v.num(34.8, 35.9)),
  min_people: v.int(1, 100), max_people: v.int(1, 100), min_age: v.optional(v.int(0, 99), 0),
  is_marine: v.bool, needs_certificate: v.optional(v.bool, false), instant_confirm: v.optional(v.bool, true),
  safety_ar: lines, safety_en: lines, terms_ar: lines, terms_en: lines, includes_ar: lines, includes_en: lines, bring_ar: lines, bring_en: lines,
  reef_practices: v.optional(v.list(v.oneOf('briefing', 'no_touch', 'mooring', 'small_groups', 'no_feeding', 'reef_safe_sunscreen', 'no_plastic', 'reports_damage'), 8), []),
};
function readExperience(body) {
  const e = parse(EXPERIENCE, body);
  if (e.max_people < e.min_people) throw new ApiError(400, 'INVALID_INPUT', { field: 'max_people', reason: 'range' });
  if ((e.lat === null) !== (e.lng === null)) throw new ApiError(400, 'INVALID_INPUT', { field: 'lat', reason: 'invalid' });
  e.reef_practices = [...new Set(e.reef_practices)];
  return e;
}
const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'experience';
const OWN = 'id,slug,category_id,activity,title_ar,title_en,summary_ar,summary_en,description_ar,description_en,price_jod,duration_min,location_ar,location_en,lat,lng,min_people,max_people,min_age,is_marine,needs_certificate,instant_confirm,safety_ar,safety_en,terms_ar,terms_en,includes_ar,includes_en,bring_ar,bring_en,reef_practices,status,review_note,booking_count,rating_avg,rating_count,updated_at,images:experience_images(id,asset_key,storage_path,status,sort)';

async function ownProviderId(d) {
  const [p] = await d.rpc('provider_private');
  if (p?.status !== 'approved') throw new ApiError(403, 'FORBIDDEN');
  return p.id;
}

export const providerRoutes = {
  'GET /provider': async (ctx) => {
    const { d } = await provider(ctx);
    const [p] = await d.rpc('provider_private');
    return json({ provider: p ? { id: p.id, business_name: p.business_name, description: p.description, contact_phone: p.contact_phone, license_number: p.license_number, status: p.status, review_note: p.review_note } : null });
  },
  'POST /provider/apply': async (ctx) => {
    const { d } = await provider(ctx);
    const b = parse({ business_name: v.text(2, 120), description: v.text(20, 1500), contact_phone: v.match(PHONE), license_number: v.optional(v.text(0, 80), '') }, await readJson(ctx.request));
    await d.rpc('apply_provider', { p_name: b.business_name, p_description: b.description, p_phone: b.contact_phone, p_license: b.license_number });
    return json({ ok: true }, { status: 201 });
  },
  'PATCH /provider': async (ctx) => {
    const { d } = await provider(ctx);
    const b = parse({ business_name: v.text(2, 120), description: v.text(20, 1500), contact_phone: v.match(PHONE) }, await readJson(ctx.request));
    await d.update('providers', { id: `eq.${await ownProviderId(d)}` }, b);
    return json({ ok: true });
  },
  'GET /provider/stats': async (ctx) => json(await (await provider(ctx)).d.rpc('provider_stats')),

  'GET /provider/experiences': async (ctx) => {
    const { d } = await provider(ctx);
    const id = await ownProviderId(d);
    return json(await d.get('experiences', { select: OWN, provider_id: `eq.${id}`, order: 'updated_at.desc', limit: 100 }));
  },
  'POST /provider/experiences': async (ctx) => {
    const { d } = await provider(ctx);
    const e = readExperience(await readJson(ctx.request));
    const provider_id = await ownProviderId(d);
    const slug = `${slugify(e.title_en)}-${crypto.randomUUID().slice(0, 6)}`;
    return json(await d.insert('experiences', { ...e, provider_id, slug }, 'id,slug,status'), { status: 201 });
  },
  'PATCH /provider/experiences/:id': async (ctx, { id }) => {
    const { d } = await provider(ctx);
    const e = readExperience(await readJson(ctx.request));
    // Without this filter an admin's wider read access could confuse the "not yours" answer.
    return json(await d.update('experiences', { id: `eq.${v.uuid(id, 'id')}`, provider_id: `eq.${await ownProviderId(d)}` }, e, 'id,status'));
  },
  'POST /provider/experiences/:id/submit': async (ctx, { id }) => {
    await (await provider(ctx)).d.rpc('submit_experience', { p_id: v.uuid(id, 'id') });
    return json({ ok: true });
  },
  'POST /provider/experiences/:id/archive': async (ctx, { id }) => {
    await (await provider(ctx)).d.rpc('archive_experience', { p_id: v.uuid(id, 'id') });
    return json({ ok: true });
  },
  'DELETE /provider/images/:id': async (ctx, { id }) => {
    const { d, token } = await provider(ctx);
    const [gone] = await d.remove('experience_images', { id: `eq.${v.uuid(id, 'id')}` }, 'storage_path');
    if (!gone) throw new ApiError(404, 'NOT_FOUND');
    if (gone.storage_path) await storage.remove(ctx.env, token, 'experience-images', gone.storage_path);
    return json({ ok: true });
  },

  'GET /provider/experiences/:id/slots': async (ctx, { id }) => {
    const { d } = await provider(ctx);
    const pid = await ownProviderId(d);
    return json(await d.get('availability', {
      select: 'id,starts_at,capacity,seats_booked,status,experiences!inner(provider_id)', experience_id: `eq.${v.uuid(id, 'id')}`, 'experiences.provider_id': `eq.${pid}`,
      starts_at: `gt.${new Date().toISOString()}`, order: 'starts_at.asc', limit: 300,
    }));
  },
  'POST /provider/experiences/:id/slots': async (ctx, { id }) => {
    const { d } = await provider(ctx);
    const b = parse({ starts_at: v.list(v.instant, 60), capacity: v.int(1, 200) }, await readJson(ctx.request));
    const experience_id = v.uuid(id, 'id');
    let added = 0;
    for (const starts_at of new Set(b.starts_at)) {
      if (new Date(starts_at) < Date.now()) continue;
      try { await d.insert('availability', { experience_id, starts_at, capacity: b.capacity }); added++; }
      catch (e) { if (e.code !== 'ALREADY_EXISTS') throw e; }
    }
    return json({ added }, { status: 201 });
  },
  'DELETE /provider/slots/:id': async (ctx, { id }) => json({ result: await (await provider(ctx)).d.rpc('delete_slot', { p_id: v.uuid(id, 'id') }) }),

  'GET /provider/bookings': async (ctx) => {
    const { d } = await provider(ctx);
    const q = parse({ status: v.optional(v.oneOf('pending', 'confirmed', 'completed', 'cancelled')), page: v.optional(v.int(1, 500), 1), ref: v.optional(v.match(/^LTE-[A-Z0-9]{6,12}$/i)), when: v.optional(v.oneOf('upcoming', 'past')), experience: v.optional(v.uuid) }, Object.fromEntries(ctx.url.searchParams));
    return json(await d.rpc('provider_bookings', { p_status: q.status, p_page: q.page, p_ref: q.ref, p_when: q.when, p_experience: q.experience }));
  },
  'GET /provider/bookings/:id': async (ctx, { id }) => json(await (await provider(ctx)).d.rpc('provider_booking', { p_id: v.uuid(id, 'id') })),
  'POST /provider/bookings/:id/arrival': async (ctx, { id }) => {
    const { d } = await provider(ctx);
    const { arrived } = parse({ arrived: v.bool }, await readJson(ctx.request));
    await d.rpc('provider_check_in', { p_id: v.uuid(id, 'id'), p_arrived: arrived });
    return json({ ok: true });
  },
  'GET /provider/departures': async (ctx) => {
    const { d } = await provider(ctx);
    const q = parse({ from: v.match(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/), days: v.optional(v.int(1, 31), 7) }, Object.fromEntries(ctx.url.searchParams));
    return json(await d.rpc('provider_departures', { p_from: q.from, p_days: q.days }));
  },
  'GET /provider/departures/:id': async (ctx, { id }) => json(await (await provider(ctx)).d.rpc('provider_departure', { p_slot: v.uuid(id, 'id') })),
  'GET /provider/activity': async (ctx) => json(await (await provider(ctx)).d.rpc('provider_activity')),
  'POST /provider/bookings/:id': async (ctx, { id }) => {
    const { d } = await provider(ctx);
    const { status } = parse({ status: v.oneOf('confirmed', 'completed', 'cancelled') }, await readJson(ctx.request));
    await d.rpc('provider_set_booking', { p_id: v.uuid(id, 'id'), p_status: status });
    return json({ ok: true });
  },
};
