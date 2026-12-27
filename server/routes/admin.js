import { ApiError, json, readJson } from '../lib/http.js';
import { db } from '../lib/supabase.js';
import { v, parse, SLUG } from '../lib/validate.js';
import { limit } from '../lib/guard.js';

// Every handler asks the database "is this caller an admin?" before doing anything. Row Level Security and the
// admin_* functions then check again on their own, so a mistake in one layer does not open the other.
async function admin(ctx) {
  const token = await ctx.requireToken();
  const d = db(ctx.env, token);
  const [p] = await d.get('profiles', { select: 'role,is_suspended', id: `eq.${ctx.session.userId()}` });
  if (p?.role !== 'admin' || p.is_suspended) throw new ApiError(403, 'FORBIDDEN');
  if (ctx.request.method !== 'GET') await limit(ctx, 'write', ctx.session.userId());
  return d;
}
const NOTE = v.optional(v.text(0, 500), '');
const params = (ctx, schema) => parse({ page: v.optional(v.int(1, 5000), 1), ...schema }, Object.fromEntries(ctx.url.searchParams));

const QUEUES = {
  review: { table: 'reviews', status: ['pending', 'approved', 'rejected'], select: 'id,author_name,rating,reef_rating,comment,status,is_demo,created_at,experience:experiences(slug,title_ar,title_en)' },
  image: { table: 'experience_images', status: ['pending', 'approved', 'rejected'], select: 'id,storage_path,asset_key,alt_ar,alt_en,status,created_at,experience:experiences(slug,title_ar,title_en)' },
  reef_report: { table: 'reef_reports', status: ['new', 'reviewing', 'resolved', 'dismissed'], select: 'id,type,description,place,seen_on,depth_m,photo_path,status,admin_note,created_at' },
  content_report: { table: 'content_reports', status: ['new', 'reviewing', 'resolved', 'dismissed'], select: 'id,target_type,target_id,reason,details,status,created_at' },
  message: { table: 'contact_messages', status: ['new', 'reviewing', 'resolved', 'dismissed'], select: 'id,name,email,message,status,created_at' },
};
const queue = (kind) => QUEUES[Object.hasOwn(QUEUES, kind) ? kind : ''] ?? (() => { throw new ApiError(404, 'NOT_FOUND'); })();

const ACTIVITY = {
  title_ar: v.text(4, 120), title_en: v.text(4, 120), description_ar: v.text(10, 1500), description_en: v.text(10, 1500), location_ar: v.text(2, 120), location_en: v.text(2, 120),
  requirements_ar: v.optional(v.list(v.text(1, 200), 12), []), requirements_en: v.optional(v.list(v.text(1, 200), 12), []),
  needs_certificate: v.optional(v.bool, false), starts_at: v.instant, capacity: v.int(1, 500), is_open: v.optional(v.bool, true),
};

export const adminRoutes = {
  'GET /admin/overview': async (ctx) => json(await (await admin(ctx)).rpc('admin_overview')),

  'GET /admin/users': async (ctx) => {
    const d = await admin(ctx), q = params(ctx, { q: v.optional(v.text(1, 80)) });
    return json(await d.rpc('admin_users', { p_q: q.q, p_page: q.page }));
  },
  'POST /admin/users/:id': async (ctx, { id }) => {
    const d = await admin(ctx), b = parse({ role: v.oneOf('user', 'provider', 'admin'), suspended: v.bool }, await readJson(ctx.request));
    await d.rpc('admin_set_user', { p_id: v.uuid(id, 'id'), p_role: b.role, p_suspended: b.suspended });
    return json({ ok: true });
  },

  'GET /admin/providers': async (ctx) => {
    const d = await admin(ctx), q = params(ctx, { status: v.optional(v.oneOf('all', 'pending', 'approved', 'rejected', 'suspended'), 'all') });
    return json({ items: await d.rpc('provider_private', { p_status: q.status }), page: 1, more: false });
  },
  'POST /admin/providers/:id': async (ctx, { id }) => {
    const d = await admin(ctx), b = parse({ status: v.oneOf('approved', 'rejected', 'suspended'), note: NOTE }, await readJson(ctx.request));
    await d.rpc('admin_review_provider', { p_id: v.uuid(id, 'id'), p_status: b.status, p_note: b.note });
    return json({ ok: true });
  },

  'GET /admin/experiences': async (ctx) => {
    const d = await admin(ctx), q = params(ctx, { status: v.optional(v.oneOf('draft', 'pending', 'published', 'rejected', 'archived')) });
    return json(await d.page('experiences', {
      select: 'id,slug,title_ar,title_en,summary_ar,summary_en,description_ar,description_en,price_jod,duration_min,location_ar,location_en,is_marine,needs_certificate,reef_practices,safety_ar,terms_ar,status,review_note,is_demo,updated_at,provider:providers(business_name),category:categories(name_ar,name_en),images:experience_images(id,asset_key,storage_path,status)',
      ...(q.status && { status: `eq.${q.status}` }), order: 'updated_at.desc,id.asc',
    }, q.page, 15));
  },
  'POST /admin/experiences/:id': async (ctx, { id }) => {
    const d = await admin(ctx), b = parse({ status: v.oneOf('published', 'rejected', 'archived'), note: NOTE }, await readJson(ctx.request));
    await d.rpc('admin_review_experience', { p_id: v.uuid(id, 'id'), p_status: b.status, p_note: b.note });
    return json({ ok: true });
  },

  'GET /admin/bookings': async (ctx) => {
    const d = await admin(ctx), q = params(ctx, { status: v.optional(v.oneOf('pending', 'confirmed', 'completed', 'cancelled')) });
    return json(await d.page('bookings', {
      select: 'id,reference,starts_at,participants,total_jod,status,created_at,experience:experiences(slug,title_ar,title_en),customer:profiles(full_name),payment:payments(status)',
      ...(q.status && { status: `eq.${q.status}` }), order: 'created_at.desc,id.asc',
    }, q.page, 20));
  },
  'POST /admin/bookings/:id': async (ctx, { id }) => {
    const d = await admin(ctx), b = parse({ status: v.oneOf('confirmed', 'completed', 'cancelled') }, await readJson(ctx.request));
    await d.rpc('admin_set_booking', { p_id: v.uuid(id, 'id'), p_status: b.status });
    return json({ ok: true });
  },

  'GET /admin/queue/:kind': async (ctx, { kind }) => {
    const d = await admin(ctx), k = queue(kind), q = params(ctx, { status: v.optional(v.oneOf(...k.status)) });
    return json(await d.page(k.table, { select: k.select, ...(q.status && { status: `eq.${q.status}` }), order: 'created_at.desc,id.asc' }, q.page, 20));
  },
  'POST /admin/queue/:kind/:id': async (ctx, { kind, id }) => {
    const d = await admin(ctx), k = queue(kind), b = parse({ status: v.oneOf(...k.status), note: NOTE }, await readJson(ctx.request));
    await d.rpc('admin_moderate', { p_kind: kind, p_id: v.uuid(id, 'id'), p_status: b.status, p_note: b.note });
    return json({ ok: true });
  },

  'GET /admin/activities': async (ctx) => {
    const d = await admin(ctx), q = params(ctx, {});
    return json(await d.page('environmental_activities', { select: '*', order: 'starts_at.desc' }, q.page, 20));
  },
  'POST /admin/activities': async (ctx) => {
    const d = await admin(ctx), b = parse({ ...ACTIVITY, slug: v.match(SLUG) }, await readJson(ctx.request));
    return json({ id: await d.rpc('admin_save_activity', { p_id: null, p: b }) }, { status: 201 });
  },
  'POST /admin/activities/:id': async (ctx, { id }) => {
    const d = await admin(ctx), b = parse(ACTIVITY, await readJson(ctx.request));
    return json({ id: await d.rpc('admin_save_activity', { p_id: v.uuid(id, 'id'), p: b }) });
  },

  'POST /admin/settings': async (ctx) => {
    const d = await admin(ctx), b = await readJson(ctx.request);
    const { key } = parse({ key: v.oneOf('payment_mode', 'cancel_window_hours', 'contact') }, b);
    const https = v.optional(v.match(/^https:\/\/[^\s"'<>]{4,200}$/), '');
    const value = {
      payment_mode: v.oneOf('demo', 'off'), cancel_window_hours: v.int(0, 336),
      contact: (x) => parse({ email: v.optional(v.email, ''), phone: v.optional(v.match(/^\+?[0-9 ()-]{7,20}$/), ''), instagram: https, facebook: https, x: https, youtube: https }, x ?? {}),
    }[key](b.value, 'value');
    await d.rpc('admin_save_setting', { p_key: key, p_value: value });
    return json({ ok: true });
  },
  'POST /admin/rates': async (ctx) => {
    const d = await admin(ctx), b = parse({ code: v.match(/^[A-Z]{3}$/), units_per_jod: v.num(0.00001, 1e6), note: v.optional(v.text(0, 200), '') }, await readJson(ctx.request));
    await d.rpc('admin_save_rate', { p_code: b.code, p_units: b.units_per_jod, p_note: b.note });
    return json({ ok: true });
  },
  'GET /admin/audit': async (ctx) => {
    const d = await admin(ctx), q = params(ctx, {});
    return json(await d.page('audit_log', { select: 'id,actor_id,action,target_type,target_id,meta,created_at', order: 'id.desc' }, q.page, 30));
  },
};
