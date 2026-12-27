import { ApiError, json, readJson } from '../lib/http.js';
import { db, storage } from '../lib/supabase.js';
import { v, parse, PHONE } from '../lib/validate.js';
import { limit } from '../lib/guard.js';
import { sniff, stripMetadata } from '../lib/images.js';
import { claims } from '../lib/session.js';
import { read as readWorld } from '../../src/js/lib/world-data.js';

const EXP = 'slug,title_ar,title_en,location_ar,location_en,lat,lng,duration_min,is_marine,is_demo,images:experience_images(asset_key,storage_path,status)';
const today = () => new Date().toISOString();

async function user(ctx, bucket = 'write') {
  const token = await ctx.requireToken();
  if (ctx.request.method !== 'GET') await limit(ctx, bucket, ctx.session.userId());
  return { d: db(ctx.env, token), uid: ctx.session.userId(), token };
}

export const meRoutes = {
  // Answers 200 for visitors too, so the header can render without a console error.
  'GET /session': async (ctx) => {
    const token = await ctx.session.token();
    if (!token) return json({ user: null });
    const uid = ctx.session.userId();
    const d = db(ctx.env, token);
    try {
      const [[profile], favorites, unread, [pledge], mfa] = await Promise.all([
        d.get('profiles', { select: 'id,full_name,avatar_path,role,locale,is_suspended,created_at', id: `eq.${uid}` }),
        d.get('favorites', { select: 'experience_id', user_id: `eq.${uid}`, limit: 500 }),
        d.get('notifications', { select: 'id', user_id: `eq.${uid}`, read_at: 'is.null', limit: 50 }),
        d.get('reef_pledges', { select: 'created_at', user_id: `eq.${uid}` }),
        d.rpc('second_step'),
      ]);
      if (!profile || profile.is_suspended) { ctx.session.end(); return json({ user: null, reason: profile ? 'ACCOUNT_SUSPENDED' : undefined }); }
      const { is_suspended, ...rest } = profile;
      return json({ user: { ...rest, email: claims(token)?.email }, favorites: favorites.map((f) => f.experience_id), unread: unread.length, pledged: Boolean(pledge), mfa });
    } catch (e) {
      if (e.status !== 401) throw e;
      ctx.session.end();
      return json({ user: null });
    }
  },

  // Progress in the virtual world. A visitor gets 200 with nothing in it, so play works without an account.
  'GET /world': async (ctx) => {
    const token = await ctx.session.token();
    if (!token) return json({ signed: false, save: null });
    const [row] = await db(ctx.env, token).get('world_progress', { select: 'save', user_id: `eq.${ctx.session.userId()}` });
    return json({ signed: true, save: row?.save ?? null });
  },
  // Only known stages, badges and counters are kept; anything else in the request is dropped before it is stored.
  'PUT /world': async (ctx) => {
    const token = await ctx.requireToken();
    await limit(ctx, 'world', ctx.session.userId());
    const { save } = await readJson(ctx.request);
    if (!save || typeof save !== 'object' || save.v !== 1) throw new ApiError(400, 'INVALID_INPUT');
    await db(ctx.env, token).rpc('save_world', { p_save: readWorld(save) });
    return json({ ok: true });
  },

  'PATCH /me': async (ctx) => {
    const { d, uid } = await user(ctx);
    const b = parse({ full_name: v.optional(v.text(2, 80)), locale: v.optional(v.oneOf('ar', 'en')) }, await readJson(ctx.request));
    const patch = Object.fromEntries(Object.entries(b).filter(([, x]) => x !== null));
    if (!Object.keys(patch).length) throw new ApiError(400, 'INVALID_INPUT');
    return json(await d.update('profiles', { id: `eq.${uid}` }, patch, 'full_name,locale'));
  },

  'DELETE /me/avatar': async (ctx) => {
    const { d, uid, token } = await user(ctx);
    const [p] = await d.get('profiles', { select: 'avatar_path', id: `eq.${uid}` });
    await d.update('profiles', { id: `eq.${uid}` }, { avatar_path: null });
    if (p?.avatar_path) await storage.remove(ctx.env, token, 'avatars', p.avatar_path);
    return json({ ok: true });
  },

  // multipart form: file + kind. The stored name is random; the original name is never used.
  'POST /uploads': async (ctx) => {
    const { d, uid, token } = await user(ctx, 'upload');
    const { env, request } = ctx;
    const MAX = { avatar: 2 * 1024 * 1024, experience: 5 * 1024 * 1024, reef: 5 * 1024 * 1024 };
    if (Number(request.headers.get('content-length') ?? 0) > MAX.reef + 20_000) throw new ApiError(413, 'TOO_LARGE');
    const form = await request.formData().catch(() => { throw new ApiError(400, 'INVALID_INPUT'); });
    const { kind } = parse({ kind: v.oneOf('avatar', 'experience', 'reef') }, { kind: form.get('kind') });
    const file = form.get('file');
    if (!file || typeof file === 'string') throw new ApiError(400, 'INVALID_INPUT', { field: 'file', reason: 'required' });
    if (file.size > MAX[kind]) throw new ApiError(413, 'TOO_LARGE');
    const raw = new Uint8Array(await file.arrayBuffer());
    const { type, ext } = sniff(raw);
    const bytes = stripMetadata(raw, type);
    const path = `${uid}/${crypto.randomUUID()}.${ext}`;
    const bucket = { avatar: 'avatars', experience: 'experience-images', reef: 'reef-reports' }[kind];

    let extra = {};
    if (kind === 'experience') extra = parse({ experience_id: v.uuid, alt_ar: v.optional(v.text(0, 200), ''), alt_en: v.optional(v.text(0, 200), '') }, Object.fromEntries(form));
    const put = await storage.put(env, token, bucket, path, bytes, type);
    if (!put.ok) throw new ApiError(put.status === 413 ? 413 : 403, put.status === 413 ? 'TOO_LARGE' : 'FORBIDDEN');
    try {
      if (kind === 'avatar') {
        const [p] = await d.get('profiles', { select: 'avatar_path', id: `eq.${uid}` });
        await d.update('profiles', { id: `eq.${uid}` }, { avatar_path: path });
        if (p?.avatar_path) await storage.remove(env, token, bucket, p.avatar_path);
      } else if (kind === 'experience') {
        const existing = await d.get('experience_images', { select: 'id', experience_id: `eq.${extra.experience_id}`, limit: 10 });
        if (existing.length >= 8) throw new ApiError(409, 'TOO_MANY_IMAGES');
        const row = await d.insert('experience_images', { ...extra, storage_path: path, sort: existing.length + 1 }, 'id,status,storage_path');
        return json(row, { status: 201 });
      }
    } catch (e) {
      await storage.remove(env, token, bucket, path); // no orphan files when the row is refused
      throw e;
    }
    return json({ path }, { status: 201 });
  },

  'GET /bookings': async (ctx) => {
    const { d, uid } = await user(ctx);
    const q = parse({ tab: v.optional(v.oneOf('upcoming', 'completed', 'cancelled'), 'upcoming'), page: v.optional(v.int(1, 500), 1) }, Object.fromEntries(ctx.url.searchParams));
    // Explicit user filter: an administrator's RLS reads every booking, which does not belong on this page.
    const where = { user_id: `eq.${uid}`, select: `id,reference,starts_at,participants,unit_price_jod,total_jod,status,notes,cancelled_by,created_at,experience:experiences(${EXP}),payment:payments(status,gateway),review:reviews(id,status)` };
    if (q.tab === 'cancelled') Object.assign(where, { status: 'eq.cancelled', order: 'starts_at.desc' });
    else if (q.tab === 'upcoming') Object.assign(where, { status: 'in.(pending,confirmed)', starts_at: `gt.${today()}`, order: 'starts_at.asc' });
    else Object.assign(where, { or: `(status.eq.completed,and(status.in.(pending,confirmed),starts_at.lte.${today()}))`, order: 'starts_at.desc' });
    return json(await d.page('bookings', where, q.page, 10));
  },

  'POST /bookings': async (ctx) => {
    const { d } = await user(ctx, 'booking');
    const b = parse({
      slot_id: v.uuid, participants: v.int(1, 100), expected_total: v.num(0, 1e6), key: v.uuid,
      notes: v.optional(v.text(0, 500), ''), phone: v.optional(v.match(PHONE)), reef_pledge: v.optional(v.bool, false),
    }, await readJson(ctx.request));
    return json(await d.rpc('create_booking', {
      p_slot: b.slot_id, p_participants: b.participants, p_expected_total: b.expected_total, p_key: b.key, p_notes: b.notes, p_phone: b.phone, p_reef_pledge: b.reef_pledge,
    }), { status: 201 });
  },
  'POST /bookings/:id/cancel': async (ctx, { id }) => {
    const { d } = await user(ctx);
    await d.rpc('cancel_booking', { p_id: v.uuid(id, 'id') });
    return json({ ok: true });
  },
  'POST /bookings/:id/pay-demo': async (ctx, { id }) => {
    const { d } = await user(ctx);
    await d.rpc('pay_booking_demo', { p_id: v.uuid(id, 'id') });
    return json({ ok: true });
  },

  'GET /favorites': async (ctx) => {
    const { d, uid } = await user(ctx);
    const rows = await d.get('favorites', {
      select: 'created_at,experience:experiences!inner(id,slug,activity,title_ar,title_en,summary_ar,summary_en,location_ar,location_en,price_jod,duration_min,is_marine,reef_score,rating_avg,rating_count,is_demo,needs_certificate,category:categories(slug,name_ar,name_en),images:experience_images(asset_key,storage_path,alt_ar,alt_en,sort,status))',
      user_id: `eq.${uid}`, 'experience.status': 'eq.published', order: 'created_at.desc', limit: 100,
    });
    return json(rows.map(({ experience: { category, images, ...e } }) => ({
      ...e, category: category.slug, category_ar: category.name_ar, category_en: category.name_en,
      image: images.filter((i) => i.status === 'approved').sort((a, b) => a.sort - b.sort)[0] ?? null,
    })));
  },
  'PUT /favorites/:id': async (ctx, { id }) => {
    const { d, uid } = await user(ctx);
    try { await d.insert('favorites', { user_id: uid, experience_id: v.uuid(id, 'id') }, 'experience_id'); }
    catch (e) { if (e.code !== 'ALREADY_EXISTS') throw e; }
    return json({ ok: true });
  },
  'DELETE /favorites/:id': async (ctx, { id }) => {
    const { d, uid } = await user(ctx);
    await d.remove('favorites', { user_id: `eq.${uid}`, experience_id: `eq.${v.uuid(id, 'id')}` }, 'experience_id');
    return json({ ok: true });
  },

  'GET /reviews': async (ctx) => {
    const { d, uid } = await user(ctx);
    return json(await d.get('reviews', { select: 'id,rating,reef_rating,comment,status,created_at,experience:experiences(slug,title_ar,title_en)', user_id: `eq.${uid}`, order: 'created_at.desc', limit: 100 }));
  },
  'POST /reviews': async (ctx) => {
    const { d } = await user(ctx, 'review');
    const b = parse({ booking_id: v.uuid, rating: v.int(1, 5), reef_rating: v.optional(v.int(1, 5)), comment: v.optional(v.text(0, 1000), '') }, await readJson(ctx.request));
    return json({ id: await d.rpc('create_review', { p_booking: b.booking_id, p_rating: b.rating, p_comment: b.comment, p_reef_rating: b.reef_rating }) }, { status: 201 });
  },
  'DELETE /reviews/:id': async (ctx, { id }) => {
    const { d, uid } = await user(ctx);
    const gone = await d.remove('reviews', { id: `eq.${v.uuid(id, 'id')}`, user_id: `eq.${uid}` }, 'id');
    if (!gone.length) throw new ApiError(404, 'NOT_FOUND');
    return json({ ok: true });
  },

  'GET /notifications': async (ctx) => {
    const { d, uid } = await user(ctx);
    return json(await d.get('notifications', { select: 'id,type,data,read_at,created_at', user_id: `eq.${uid}`, order: 'created_at.desc', limit: 30 }));
  },
  'GET /notifications/unread': async (ctx) => {
    const { d, uid } = await user(ctx);
    const rows = await d.get('notifications', { select: 'id,type,data,created_at', user_id: `eq.${uid}`, read_at: 'is.null', order: 'created_at.desc', limit: 50 });
    return json({ unread: rows.length, latest: rows[0] ?? null });
  },
  'POST /notifications/:id/read': async (ctx, { id }) => {
    const { d, uid } = await user(ctx);
    try { await d.update('notifications', { id: `eq.${v.uuid(id, 'id')}`, user_id: `eq.${uid}` }, { read_at: today() }); }
    catch (e) { if (e.code !== 'NOT_FOUND') throw e; }
    return json({ ok: true });
  },
  'POST /notifications/read': async (ctx) => {
    const { d, uid } = await user(ctx);
    try { await d.update('notifications', { user_id: `eq.${uid}`, read_at: 'is.null' }, { read_at: today() }); }
    catch (e) { if (e.code !== 'NOT_FOUND') throw e; } // nothing unread
    return json({ ok: true });
  },
  'GET /notifications/preferences': async (ctx) => {
    const { d } = await user(ctx);
    return json(await d.rpc('get_notification_prefs'));
  },
  'PATCH /notifications/preferences': async (ctx) => {
    const { d } = await user(ctx);
    const b = parse({
      bell_enabled: v.optional(v.bool), booking_alerts: v.optional(v.bool),
      review_alerts: v.optional(v.bool), payment_alerts: v.optional(v.bool), email_enabled: v.optional(v.bool),
    }, await readJson(ctx.request));
    return json(await d.rpc('save_notification_prefs', {
      p_bell: b.bell_enabled, p_booking: b.booking_alerts, p_review: b.review_alerts, p_payment: b.payment_alerts, p_email: b.email_enabled,
    }));
  },

  'POST /pledge': async (ctx) => {
    const { d, uid } = await user(ctx);
    try { await d.insert('reef_pledges', { user_id: uid }, 'user_id'); } catch (e) { if (e.code !== 'ALREADY_EXISTS') throw e; }
    return json({ ok: true });
  },

  'GET /activities/mine': async (ctx) => {
    const { d, uid } = await user(ctx);
    return json((await d.get('environmental_participants', { select: 'activity_id', user_id: `eq.${uid}` })).map((r) => r.activity_id));
  },
  'POST /activities/:id/join': async (ctx, { id }) => {
    const { d } = await user(ctx);
    const { join } = parse({ join: v.bool }, await readJson(ctx.request));
    return json({ joined_count: await d.rpc('join_activity', { p_id: v.uuid(id, 'id'), p_join: join }) });
  },

  'GET /reef-reports': async (ctx) => {
    const { d, uid } = await user(ctx);
    return json(await d.get('reef_reports', { select: 'id,type,description,place,seen_on,depth_m,photo_path,status,admin_note,created_at', user_id: `eq.${uid}`, order: 'created_at.desc', limit: 50 }));
  },
  'POST /reef-reports': async (ctx) => {
    const { d, uid } = await user(ctx, 'report');
    const b = parse({
      type: v.oneOf('litter', 'damaged_coral', 'bleaching', 'anchoring', 'fishing_gear', 'pollution', 'other'),
      description: v.text(10, 1500), place: v.text(2, 160), seen_on: v.date, depth_m: v.optional(v.int(0, 60)), photo_path: v.optional(v.match(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/)),
    }, await readJson(ctx.request));
    return json(await d.insert('reef_reports', { ...b, user_id: uid }), { status: 201 });
  },
  'POST /content-reports': async (ctx) => {
    const { d, uid } = await user(ctx, 'report');
    const b = parse({ target_type: v.oneOf('experience', 'review'), target_id: v.uuid, reason: v.oneOf('inaccurate', 'unsafe', 'harms_reef', 'offensive', 'spam', 'other'), details: v.optional(v.text(0, 1000), '') }, await readJson(ctx.request));
    return json(await d.insert('content_reports', { ...b, user_id: uid }), { status: 201 });
  },
};
