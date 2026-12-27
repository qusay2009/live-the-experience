import { api, act, duration, getSession, h, icon, lang, link, loginUrl, num, pick, price, t, toast } from './core.js';

export function picture(image, activity, { sizes = '(min-width: 900px) 25vw, 90vw', eager = false, alt } = {}) {
  const attrs = { alt: alt ?? pick(image, 'alt'), loading: eager ? 'eager' : 'lazy', decoding: 'async', width: 800, height: 600 };
  if (image?.storage_path) return h('img', { ...attrs, src: `/api/media/experience-images/${image.storage_path}`, onerror: (e) => { if (!e.target.src.endsWith('/art/custom.svg')) e.target.src = '/art/custom.svg'; } });
  const key = image?.asset_key ?? activity, widths = __PHOTOS__[key];
  if (!widths) return h('img', { ...attrs, src: `/art/${/^[a-z0-9-]+$/.test(key ?? '') && __ART__.includes(key) ? key : 'custom'}.svg` });
  const set = (ext) => widths.map((w) => `/images/${key}-${w}.${ext} ${w}w`).join(', ');
  return h('picture', null, h('source', { type: 'image/avif', srcset: set('avif'), sizes }), h('img', { ...attrs, src: `/images/${key}-${widths[0]}.webp`, srcset: set('webp'), sizes }));
}

export const demo = () => h('span', { class: 'demo', title: t('بيانات تجريبية وليست عرضاً حقيقياً', 'Sample data, not a real offer') }, 'Demo');
export const care = (n) => h('span', { class: 'care', title: t('التزامات المزوّد لحماية المرجان', 'The host’s reef-care commitments') }, icon('coral'), t(`عناية بالمرجان ${n}/8`, `Reef care ${n}/8`));
export const rating = (e) => e.rating_count > 0 && h('span', { class: 'rating', 'aria-label': t(`التقييم ${num(e.rating_avg)} من 5، ${e.rating_count} تقييم`, `Rated ${num(e.rating_avg)} out of 5 from ${e.rating_count} reviews`) }, icon('star'), num(e.rating_avg, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), h('small', { class: 'muted' }, `(${e.rating_count})`));
export const stars = (n) => h('span', { class: 'stars', role: 'img', 'aria-label': t(`${n} من 5`, `${n} out of 5`) }, [1, 2, 3, 4, 5].map((i) => { const s = icon('star'); if (i <= n) s.classList.add('on'); return s; }));

export function favButton(id, title) {
  const b = h('button', { class: 'fav', type: 'button', 'aria-pressed': 'false', 'aria-label': t(`أضف «${title}» إلى المفضلة`, `Save “${title}” to favourites`) }, icon('heart'));
  getSession().then((s) => { if (s.favorites?.includes(id)) b.setAttribute('aria-pressed', 'true'); });
  b.addEventListener('click', async () => {
    const s = await getSession();
    if (!s.user) { location.href = loginUrl(); return; }
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on)); // respond at once, undo if the server refuses
    act(b, async () => {
      try { await api(`/favorites/${id}`, { method: on ? 'PUT' : 'DELETE' }); } catch (e) { b.setAttribute('aria-pressed', String(!on)); throw e; }
      s.favorites = on ? [...s.favorites, id] : s.favorites.filter((x) => x !== id);
      toast(on ? t('أضيفت إلى المفضلة', 'Saved to favourites') : t('أزيلت من المفضلة', 'Removed from favourites'));
      b.dispatchEvent(new CustomEvent('fav', { bubbles: true, detail: { id, on } }));
    });
  });
  return b;
}

export function card(e, i = 0, opts) {
  const p = price(e.price_jod), title = pick(e, 'title');
  return h('article', { class: 'card enter', vars: { '--i': i } },
    h('div', { class: 'card-media' }, picture(e.image, e.activity, { alt: '', ...opts }), h('div', { class: 'card-tags' }, e.is_demo && demo(), e.is_marine && care(e.reef_score))),
    favButton(e.id, title),
    h('h3', null, h('a', { href: link(`/experiences/${e.slug}`) }, title)),
    h('div', { class: 'meta' }, h('span', null, icon('clock'), duration(e.duration_min)), h('span', null, icon('pin'), pick(e, 'location').split(lang === 'ar' ? '،' : ',')[0])),
    h('div', { class: 'price-row' }, h('span', { class: 'price' }, h('b', null, p.main), p.extra && h('small', null, ` ${p.extra}`), Number(e.price_jod) > 0 && h('small', null, t(' للشخص', ' per person'))), rating(e)));
}

export const PRACTICES = {
  briefing: ['إحاطة عن الشعاب قبل النزول', 'A reef briefing before entering', 'كل مشارك يعرف ما يفعله وما يتجنبه.', 'Everyone knows what to do and what to avoid.'],
  no_touch: ['لا لمس ولا وقوف على المرجان', 'No touching or standing on coral', 'مع متابعة من المرشد طوال الوقت.', 'With a guide watching throughout.'],
  mooring: ['الربط بالعوّامات بدل المرساة', 'Buoys instead of anchors', 'المرساة تكسر المرجان حيث تقع.', 'An anchor breaks coral where it lands.'],
  small_groups: ['مجموعات صغيرة', 'Small groups', 'ازدحام أقل وضرر غير مقصود أقل.', 'Less crowding and fewer accidents.'],
  no_feeding: ['لا إطعام للأسماك', 'No fish feeding', 'لأنه يغيّر سلوكها وتوازن المكان.', 'It changes behaviour and upsets the balance.'],
  reef_safe_sunscreen: ['واقٍ شمسي صديق للمرجان', 'Reef-friendly sunscreen', 'وتشجيع القمصان الواقية بدلاً منه.', 'And swim shirts encouraged instead.'],
  no_plastic: ['بلا بلاستيك أحادي الاستخدام', 'No single-use plastic', 'أكواب وأطباق يعاد استخدامها.', 'Reusable cups and plates.'],
  reports_damage: ['تبليغ عن أي ضرر', 'Reports any damage', 'الطاقم يرسل البلاغات عبر المنصة.', 'The crew reports through the platform.'],
};

export function activityRow(a, mine = [], onChange) {
  const joined = mine.includes(a.id), left = a.capacity - a.joined_count, d = new Date(a.starts_at);
  const day = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO-u-nu-latn', { timeZone: 'Asia/Amman', day: 'numeric' }).format(d);
  const rest = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO-u-nu-latn', { timeZone: 'Asia/Amman', month: 'long' }).format(d);
  const time = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO-u-nu-latn', { timeZone: 'Asia/Amman', hour: 'numeric', minute: '2-digit' }).format(d);
  const btn = h('button', { class: `btn btn-small ${joined ? 'btn-line' : 'btn-coral'}`, type: 'button', disabled: !joined && left <= 0 }, joined ? t('إلغاء مشاركتي', 'Leave') : left > 0 ? t('شارك', 'Join') : t('اكتمل العدد', 'Full'));
  btn.addEventListener('click', async () => {
    const s = await getSession();
    if (!s.user) { location.href = loginUrl(); return; }
    act(btn, async () => { await api(`/activities/${a.id}/join`, { method: 'POST', body: { join: !joined } }); onChange?.(); }, joined ? t('ألغينا مشاركتك', 'You have left this initiative') : t('سجّلنا مشاركتك. شكراً لك!', 'You are in. Thank you!'));
  });
  return h('article', { class: 'act' }, h('time', { datetime: a.starts_at }, h('b', null, day), h('span', null, rest)),
    h('div', null, h('h3', null, pick(a, 'title'), ' ', a.is_demo && demo()), h('p', null, pick(a, 'description')), h('p', { class: 'note' }, `${time} · ${pick(a, 'location')}`), a[`requirements_${lang}`]?.length > 0 && h('ul', null, a[`requirements_${lang}`].map((r) => h('li', null, r)))),
    h('div', { class: 'act-side' }, btn, h('small', { class: 'note' }, t(`${left} مكان متبقٍ`, `${left} places left`))));
}
