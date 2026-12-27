import { $, $$, act, api, ApiError, clearErrors, duration, failed, fmtDate, fmtTime, getSession, h, icon, isoDay, jod, lang, link, loginUrl, modal, onForm, people, pick, price, store, t, toast } from '../lib/core.js';
import { payStep, remember, share, steps, ticket } from '../lib/ticket.js';
import { card, care, demo, favButton, picture, PRACTICES, rating, stars } from '../lib/cards.js';

/* global __MAP_CSS__ */
const TRY = { fishing: 'fishing', 'fisherman-day': 'fishing', 'reef-dive': 'dive', 'dive-lesson': 'dive', 'marine-life': 'dive', buoyancy: 'dive', 'boat-trip': 'cruise', 'launch-cruise': 'cruise', cleanup: 'cruise' }; // which simulation matches which activity
let settings = {};
export default async function experience({ config }) {
  const root = $('#experience');
  const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean).at(-1));
  const inline = $('#experience-data');
  const load = async () => {
    try {
      const e = inline ? JSON.parse(inline.textContent) : await api(`/experiences/${encodeURIComponent(slug)}`);
      settings = (await config).settings ?? {};
      root.replaceChildren(view(e));
      root.removeAttribute('aria-busy');
      afterwards(e);
    } catch (err) {
      root.replaceChildren(h('div', { class: 'wrap' }, err instanceof ApiError && err.status === 404 ? failed(err) : failed(err, load)));
    }
  };
  load();
}

const list = (items) => h('ul', { class: 'ticks' }, items.map((x) => h('li', null, icon('check'), h('span', null, x))));
const block = (title, ...body) => h('section', null, h('h2', null, title), body);

function view(e) {
  const title = pick(e, 'title'), images = e.images.length ? e.images : [{ asset_key: e.activity }];
  const main = h('div', { class: 'gallery-main' }, picture(images[0], e.activity, { eager: true, sizes: '(min-width: 1240px) 1240px, 100vw', alt: title }));
  main.append(h('div', { class: 'card-tags' }, e.is_demo && demo(), e.is_marine && care(e.reef_score)), favButton(e.id, title));
  const thumbs = images.length > 1 && h('div', { class: 'thumbs' }, images.map((im, i) => h('button', { type: 'button', 'aria-label': t(`الصورة ${i + 1}`, `Photo ${i + 1}`), 'aria-current': i ? null : 'true', onclick: (ev) => {
    main.firstChild.replaceWith(picture(im, e.activity, { eager: true, sizes: '100vw', alt: pick(im, 'alt') || title }));
    $$('.thumbs button').forEach((b) => b.removeAttribute('aria-current')); ev.currentTarget.setAttribute('aria-current', 'true');
  } }, picture(im, e.activity, { alt: '', sizes: '104px' }))));
  const own = (k) => e[`${k}_${lang}`]?.length ? e[`${k}_${lang}`] : e[`${k}_ar`] ?? [];

  return h('div', { class: 'wrap' }, h('div', { class: 'gallery' }, main, thumbs), h('div', { class: 'exp-grid' },
    h('div', { class: 'exp-main' },
      h('header', { class: 'exp-head' }, h('a', { href: link(`/category/${e.category.slug}`) }, pick(e.category, 'name')), h('h1', null, title), h('p', { class: 'lead' }, pick(e, 'summary')), h('div', { class: 'meta' }, rating(e), h('span', null, icon('pin'), pick(e, 'location')), h('button', { class: 'link share', type: 'button', onclick: () => share(title, location.origin + location.pathname) }, icon('share'), t('شارك', 'Share'))),
        TRY[e.activity] && h('a', { class: 'try-it', href: link(`/live?try=${TRY[e.activity]}`) }, icon('eye'), h('span', null, h('b', null, t('عيشها افتراضياً أولاً', 'Live it virtually first')), t('محاكاة ثلاثية الأبعاد تلعبها من هنا', 'A 3D simulation you can play right here')))),
      e.is_demo && h('p', { class: 'note' }, t('هذه تجربة نموذجية: المزوّد والسعر والمواعيد والتقييمات أمثلة لعرض المنصة. الصورة من العقبة وليست لهذا المزوّد.', 'This is a sample listing. The host, price, times and reviews are examples. Photos show Aqaba, not this host.')),
      h('dl', { class: 'facts-list' }, [
        [t('المدة', 'Duration'), duration(e.duration_min)], [t('المجموعة', 'Group'), t(`من ${e.min_people} إلى ${e.max_people}`, `${e.min_people} to ${e.max_people}`)], [t('العمر', 'Age'), e.min_age ? t(`${e.min_age} سنة فأكثر`, `${e.min_age} and over`) : t('كل الأعمار', 'All ages')],
        [t('شهادة غوص', 'Diving certificate'), e.needs_certificate ? t('مطلوبة', 'Required') : t('غير مطلوبة', 'Not needed')], [t('مزوّد الخدمة', 'Host'), e.provider.business_name]].map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x)))),
      block(t('عن التجربة', 'About this experience'), h('div', { class: 'exp-desc' }, pick(e, 'description').split(/\n+/).map((p) => h('p', null, p)))),
      (own('includes').length > 0 || own('bring').length > 0) && h('div', { class: 'grid-2 packs' }, own('includes').length > 0 && block(t('السعر يشمل', 'What’s included'), list(own('includes'))), own('bring').length > 0 && block(t('أحضر معك', 'What to bring'), list(own('bring')))),
      e.is_marine && h('section', { class: 'reef-box' }, h('h2', null, t('كيف تحمي هذه التجربة المرجان؟', 'How does this experience protect the reef?')), h('p', { class: 'score' }, t(`${e.reef_score} من 8 التزامات`, `${e.reef_score} of 8 commitments`)),
        h('ul', { class: 'ticks' }, Object.entries(PRACTICES).map(([k, p]) => { const on = e.reef_practices.includes(k); return h('li', { class: on ? '' : 'off' }, icon(on ? 'check' : 'close'), h('span', null, t(p[0], p[1]), !on && h('span', { class: 'sr' }, t(' (غير ملتزم)', ' (not committed)')))); }))),
      own('safety').length > 0 && block(t('السلامة', 'Safety'), list(own('safety'))),
      own('terms').length > 0 && block(t('شروط المشاركة', 'Conditions'), list(own('terms'))),
      e.lat && block(t('الموقع', 'Location'), h('div', { class: 'map', id: 'map' }, h('button', { class: 'btn', type: 'button', onclick: (ev) => showMap(ev.currentTarget.parentElement, e) }, icon('pin'), t('عرض الخريطة', 'Show map'))), h('p', { class: 'note' }, t('موقع تقريبي للمنطقة. نقطة اللقاء الدقيقة يؤكدها المزوّد.', 'Approximate area. The host confirms the exact meeting point.'))),
      h('section', { id: 'reviews' }, h('h2', null, t('التقييمات', 'Reviews')), h('div', { id: 'review-list' })),
      h('p', null, h('button', { class: 'link', type: 'button', onclick: () => reportContent(e.id) }, t('الإبلاغ عن هذه التجربة', 'Report this listing')))),
    h('aside', { class: 'book panel', id: 'book', 'aria-label': t('الحجز', 'Booking') })),
  h('section', { class: 'section', id: 'similar', hidden: true }));
}

function afterwards(e) {
  booking(e); remember(store, e); bookBar(e);
  reviews(e.slug);
  api(`/experiences?category=${e.category.slug}&size=5`).then((r) => {
    const more = r.items.filter((x) => x.id !== e.id).slice(0, 4);
    if (!more.length) return;
    $('#similar').hidden = false;
    $('#similar').replaceChildren(h('h2', null, t('تجارب مشابهة', 'Similar experiences')), h('br'), h('div', { class: 'cards' }, more.map((x, i) => card(x, i))));
  }).catch(() => {});
}

async function reviews(slug, page = 1) {
  const box = $('#review-list');
  const r = await api(`/experiences/${slug}/reviews?page=${page}`).catch(() => null);
  if (!r) return;
  $('.more-reviews', box)?.remove();
  if (page === 1 && !r.items.length) box.append(h('p', { class: 'muted' }, t('لا تقييمات بعد. يستطيع التقييم من أكمل التجربة.', 'No reviews yet. Anyone who completes the experience can leave one.')));
  box.append(...r.items.map((x) => h('article', { class: 'review' }, h('div', { class: 'row' }, h('b', null, x.author_name, ' ', x.is_demo && demo()), stars(x.rating)), h('p', { dir: 'auto' }, x.comment), x.reef_rating && h('p', { class: 'note' }, t(`العناية بالمرجان: ${x.reef_rating} من 5`, `Reef care: ${x.reef_rating} out of 5`)))));
  if (r.more) box.append(h('button', { class: 'btn btn-line more-reviews', type: 'button', onclick: () => reviews(slug, page + 1) }, t('تقييمات أكثر', 'More reviews')));
}

async function showMap(box, e) {
  box.replaceChildren(h('p', null, t('جارٍ تحميل الخريطة...', 'Loading map...')));
  document.head.append(h('link', { rel: 'stylesheet', href: __MAP_CSS__ }));
  const L = (await import('leaflet')).default;
  box.replaceChildren();
  const at = [Number(e.lat), Number(e.lng)], map = L.map(box, { scrollWheelZoom: false }).setView(at, 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  L.circle(at, { radius: 350, color: '#ff6b4a', weight: 3, fillOpacity: 0.2 }).addTo(map);
}

function reportContent(id) {
  const reasons = { inaccurate: ['معلومات غير دقيقة', 'Inaccurate'], unsafe: ['غير آمنة', 'Unsafe'], harms_reef: ['تضر بالمرجان', 'Harms the reef'], offensive: ['محتوى مسيء', 'Offensive'], spam: ['إعلان مزعج', 'Spam'], other: ['سبب آخر', 'Other'] };
  const form = h('form', { class: 'form', novalidate: true }, h('label', null, t('السبب', 'Reason'), h('select', { name: 'reason' }, Object.entries(reasons).map(([k, x]) => h('option', { value: k }, t(...x))))), h('label', null, t('تفاصيل (اختياري)', 'Details (optional)'), h('textarea', { name: 'details', rows: 3, maxlength: 1000 })), h('p', { class: 'form-error', role: 'alert' }), h('button', { class: 'btn', type: 'submit' }, t('إرسال البلاغ', 'Send report')));
  getSession().then((s) => {
    if (!s.user) { location.href = loginUrl(); return; }
    const d = modal(t('الإبلاغ عن محتوى', 'Report content'), form);
    onForm(form, async (x) => { await api('/content-reports', { method: 'POST', body: { ...x, target_type: 'experience', target_id: id } }); d.close(); toast(t('وصل بلاغك وسنراجعه.', 'Thank you. We will review it.')); });
  });
}

// Phones: price and button stay in reach until the calendar itself is on screen.
function bookBar(e) {
  const p = price(e.price_jod), bar = h('div', { class: 'book-bar' }, h('span', { class: 'price' }, h('b', null, p.main), Number(e.price_jod) > 0 && h('small', null, t(' للشخص', ' per person'))), h('a', { class: 'btn btn-coral', href: '#book' }, t('احجز موعد', 'Book a time')));
  $('#experience').append(bar);
  new IntersectionObserver(([x]) => { bar.hidden = x.isIntersecting; }).observe($('#book'));
}

// ---------- booking panel
async function booking(e) {
  const box = $('#book'), p = price(e.price_jod);
  const head = h('div', { class: 'price' }, h('b', null, p.main), ' ', p.extra && h('small', null, p.extra), Number(e.price_jod) > 0 && h('small', null, t(' للشخص', ' per person')));
  box.replaceChildren(head, h('div', { class: 'skeleton sk-block' }));
  let slots;
  try { slots = await api(`/experiences/${e.slug}/slots`); } catch (err) { box.replaceChildren(head, failed(err, () => booking(e))); return; }
  if (!slots.length) { box.replaceChildren(head, h('p', null, t('لا مواعيد مفتوحة حالياً. أضف التجربة إلى المفضلة وعد لاحقاً.', 'No open times right now. Save it to your favourites and check back.'))); return; }

  const byDay = Map.groupBy ? Map.groupBy(slots, (s) => isoDay(s.starts_at)) : slots.reduce((m, s) => m.set(isoDay(s.starts_at), [...(m.get(isoDay(s.starts_at)) ?? []), s]), new Map());
  const st = { month: [...byDay.keys()][0].slice(0, 7), day: null, slot: null, n: e.min_people, key: crypto.randomUUID() };
  const cal = h('div'), times = h('div', { class: 'times' }), out = h('output', { 'aria-live': 'polite' }), total = h('b'), go = h('button', { class: 'btn btn-coral btn-wide', type: 'button' });
  const step = (d) => { const max = Math.min(e.max_people, st.slot?.seats_left ?? e.max_people); st.n = Math.min(Math.max(st.n + d, e.min_people), Math.max(max, e.min_people)); draw(); };
  const stepper = h('div', { class: 'stepper' }, h('button', { type: 'button', 'aria-label': t('أقل', 'Fewer'), onclick: () => step(-1) }, '−'), out, h('button', { type: 'button', 'aria-label': t('أكثر', 'More'), onclick: () => step(1) }, '+'));

  function calendar() {
    const [y, m] = st.month.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const shift = lang === 'en' ? (first.getUTCDay() + 6) % 7 : (first.getUTCDay() + 1) % 7; // week starts Monday in English, Saturday in Arabic
    const months = [...new Set([...byDay.keys()].map((d) => d.slice(0, 7)))], at = months.indexOf(st.month);
    const move = (d) => { st.month = months[at + d]; calendar(); };
    const names = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, (lang === 'en' ? 1 : 6) + i))));
    cal.replaceChildren(h('div', { class: 'cal-head' }, h('button', { class: 'icon-btn', type: 'button', disabled: at <= 0, 'aria-label': t('الشهر السابق', 'Previous month'), onclick: () => move(-1) }, t('›', '‹')), new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first), h('button', { class: 'icon-btn', type: 'button', disabled: at >= months.length - 1, 'aria-label': t('الشهر التالي', 'Next month'), onclick: () => move(1) }, t('‹', '›'))),
      h('div', { class: 'days' }, names.map((x) => h('span', { 'aria-hidden': 'true' }, lang === 'en' ? x : x.replace('ال', '').slice(0, 3))), Array.from({ length: shift }, () => h('i')), Array.from({ length: days }, (_, i) => {
        const d = `${st.month}-${String(i + 1).padStart(2, '0')}`, open = byDay.get(d)?.some((s) => s.seats_left >= e.min_people);
        return h('button', { type: 'button', disabled: !open, 'aria-pressed': open ? String(d === st.day) : null, 'aria-label': fmtDate(`${d}T09:00:00Z`), onclick: () => { st.day = d; st.slot = null; calendar(); draw(); } }, i + 1);
      })));
  }
  function draw() {
    times.replaceChildren(...(byDay.get(st.day) ?? []).map((s) => h('button', { type: 'button', disabled: s.seats_left < e.min_people, 'aria-pressed': String(s === st.slot), onclick: () => { st.slot = s; st.n = Math.min(st.n, s.seats_left); draw(); } }, fmtTime(s.starts_at), h('small', null, s.seats_left < e.min_people ? t('مكتمل', 'Full') : t(`${s.seats_left} مقعد`, `${s.seats_left} seats`)))));
    out.textContent = st.n;
    total.textContent = Number(e.price_jod) ? jod(e.price_jod * st.n) : t('مجاني', 'Free');
    go.disabled = !st.slot;
    go.textContent = !st.day ? t('اختر يوماً', 'Choose a day') : !st.slot ? t('اختر وقتاً', 'Choose a time') : t('متابعة الحجز', 'Continue');
  }
  go.addEventListener('click', async () => {
    const s = await getSession();
    if (!s.user) { location.href = loginUrl(); return; }
    checkout(e, st, s, () => booking(e));
  });
  box.replaceChildren(head, cal, times, h('div', { class: 'row' }, h('span', null, t('عدد الأشخاص', 'People')), stepper), h('div', { class: 'total' }, h('span', null, t('المجموع', 'Total')), total), go, h('ul', { class: 'promises' }, [settings.cancel_window_hours !== undefined && t(`إلغاء مجاني حتى ${settings.cancel_window_hours} ساعة قبل الموعد`, `Free cancellation up to ${settings.cancel_window_hours} hours before`), Number(e.price_jod) > 0 && t('احجز الآن وادفع لاحقاً إن أحببت', 'Reserve now and pay later if you like'), e.instant_confirm ? t('تأكيد فوري وتذكرة على هاتفك', 'Instant confirmation and a ticket on your phone') : t('يؤكد المزوّد طلبك ثم تصلك التذكرة', 'The host confirms, then your ticket is ready')].filter(Boolean).map((x) => h('li', null, icon('check'), x))));
  calendar(); draw();
  if (new URLSearchParams(location.search).has('book') || location.hash === '#book') box.scrollIntoView({ block: 'center' });
}

function checkout(e, st, s, refresh) {
  const sum = Math.round(e.price_jod * st.n * 100) / 100;
  const form = h('form', { class: 'form', novalidate: true }, sum > 0 && steps(0),
    h('dl', { class: 'facts-list' }, [[t('التجربة', 'Experience'), pick(e, 'title')], [t('الموعد', 'When'), `${fmtDate(st.slot.starts_at)}${t('، ', ', ')}${fmtTime(st.slot.starts_at)}`], [t('الأشخاص', 'People'), people(st.n)], [t('المجموع', 'Total'), sum ? jod(sum) : t('مجاني', 'Free')]].map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x)))),
    h('label', null, t('رقم هاتف للتواصل (اختياري)', 'Contact phone (optional)'), h('input', { name: 'phone', type: 'tel', dir: 'ltr', autocomplete: 'tel', maxlength: 20, pattern: '\\+?[0-9 \\(\\)\\-]{7,20}' })),
    h('label', null, t('ملاحظات للمزوّد (اختياري)', 'Notes for the host (optional)'), h('textarea', { name: 'notes', rows: 2, maxlength: 500 })),
    e.is_marine && h('label', { class: 'check reef-box' }, h('input', { type: 'checkbox', name: 'reef_pledge', required: true }), h('span', null, t('ميثاق المرجان: لن ألمس المرجان أو أقف عليه، ولن أجمع كائناً أو أطعم سمكة أو أترك مخلفات.', 'My reef promise: I will not touch or stand on coral, collect anything, feed fish or leave litter.'))),
    h('p', { class: 'form-error', role: 'alert' }), h('button', { class: 'btn btn-coral btn-wide', type: 'submit' }, sum && settings.payment_mode === 'demo' ? t('تأكيد ومتابعة إلى الدفع', 'Confirm and go to payment') : t('تأكيد الحجز', 'Confirm booking')));
  const d = modal(t('راجع حجزك', 'Review your booking'), form);
  onForm(form, async (x) => {
    let b;
    try {
      b = await api('/bookings', { method: 'POST', body: { slot_id: st.slot.id, participants: st.n, expected_total: sum, key: st.key, notes: x.notes, phone: x.phone, reef_pledge: x.reef_pledge === 'on' } });
    } catch (err) { if (err.status === 409) refresh(); throw err; }
    clearErrors(form);
    st.key = crypto.randomUUID();
    refresh();
    const slot = { ...b, starts_at: st.slot.starts_at, participants: st.n }, head = $('.dialog-head h2', d), money = sum > 0;
    const finish = (paid) => {
      head.textContent = b.status === 'confirmed' ? t('تم الحجز!', 'You’re booked!') : t('أرسلنا طلبك', 'Request sent');
      box.replaceChildren(steps(2), h('p', null, b.status === 'confirmed' ? t('مقاعدك محجوزة، وهذه تذكرتك.', 'Your seats are saved. Here is your ticket.') : t('ننتظر تأكيد المزوّد، وسنعلمك في إشعاراتك.', 'We are waiting for the host and will notify you.')), ticket(slot, e, money && (paid ? t('مدفوع (تجريبي)', 'Paid (demo)') : t('ادفع لاحقاً من «حجوزاتي»', 'Pay later from “My bookings”'))), e.is_demo && h('p', { class: 'note' }, t('حجز تجريبي على تجربة Demo.', 'This is a test booking on a Demo listing.')), h('a', { class: 'btn btn-coral btn-wide', href: link('/bookings') }, t('عرض حجوزاتي', 'See my bookings')));
      d.scrollTop = 0;
    };
    const box = h('div', { class: 'stack' });
    form.replaceWith(box);
    if (!money || settings.payment_mode !== 'demo') { finish(false); return; }
    head.textContent = t('مقاعدك محجوزة. بقي الدفع', 'Seats saved. Now the payment');
    box.append(steps(1), payStep(jod(sum), { onLater: () => finish(false), onPay: (btn) => act(btn, async () => { await api(`/bookings/${b.id}/pay-demo`, { method: 'POST', body: {} }); finish(true); }) }));
  });
}
