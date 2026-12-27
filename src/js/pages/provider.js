import { $, api, act, confirmBox, empty, failed, fmtDate, fmtTime, h, jod, lang, modal, num, onForm, people, pick, price, requireUser, t, toast, upload } from '../lib/core.js';
import { picture, PRACTICES } from '../lib/cards.js';
import { barChart } from '../lib/chart.js';
import { badge, pager, PAY, STATUS, tabs } from './bookings.js';

const EXP = { draft: ['مسودة', 'Draft', ''], pending: ['بانتظار المراجعة', 'In review', 'warn'], published: ['منشورة', 'Live', 'ok'], rejected: ['تحتاج تعديلاً', 'Needs changes', 'bad'], archived: ['مؤرشفة', 'Archived', ''] };
export const MOD = { pending: ['بانتظار المراجعة', 'In review', 'warn'], approved: ['مقبولة', 'Approved', 'ok'], rejected: ['مرفوضة', 'Rejected', 'bad'] };
const field = (label, name, props = {}) => h('label', null, label, h(props.rows ? 'textarea' : 'input', { name, ...props }));
const errorBox = () => h('p', { class: 'form-error', role: 'alert' });

export default async function provider() {
  await requireUser();
  const app = $('#app');
  const start = async () => {
    try {
      const { provider: p } = await api('/provider');
      app.removeAttribute('aria-busy');
      if (p?.status === 'approved') dashboard(app, p); else apply(app, p, start);
    } catch (e) { app.replaceChildren(failed(e, start)); }
  };
  start();
}

function businessForm(p, submit, label, withLicense) {
  const f = h('form', { class: 'form panel', novalidate: true }, field(t('اسم النشاط', 'Business name'), 'business_name', { value: p?.business_name ?? '', required: true, minlength: 2, maxlength: 120 }),
    field(t('ماذا تقدّم؟', 'What do you offer?'), 'description', { rows: 4, value: p?.description ?? '', required: true, minlength: 20, maxlength: 1500 }),
    field(t('هاتف التواصل (تراه الإدارة فقط)', 'Contact phone (only our team sees it)'), 'contact_phone', { value: p?.contact_phone ?? '', required: true, type: 'tel', dir: 'ltr', maxlength: 20, pattern: '\\+?[0-9 \\(\\)\\-]{7,20}' }),
    withLicense && field(t('رقم الترخيص، إن وُجد', 'Licence number, if you have one'), 'license_number', { value: p?.license_number ?? '', maxlength: 80 }), errorBox(), h('button', { class: 'btn btn-coral', type: 'submit' }, label));
  onForm(f, submit);
  return f;
}
function apply(app, p, reload) {
  if (p?.status === 'suspended') { app.replaceChildren(empty(t('حسابك كمزوّد خدمة موقوف. تواصل معنا لمعرفة السبب.', 'Your host account is suspended. Contact us to find out why.'))); return; }
  const send = async (x) => { await api('/provider/apply', { method: 'POST', body: x }); toast(t('وصل طلبك. سنراجعه ونعلمك هنا.', 'We have your request. We will review it and notify you here.')); reload(); };
  app.replaceChildren(h('div', { class: 'two' }, h('div', null, h('h2', null, p?.status === 'pending' ? t('طلبك قيد المراجعة', 'Your request is in review') : p?.status === 'rejected' ? t('عدّل طلبك وأعد إرساله', 'Update your request and resend it') : t('اعرض تجربتك على زوار العقبة', 'Show your experience to Aqaba’s visitors')),
    p?.review_note && h('p', null, h('b', null, t('ملاحظة الإدارة: ', 'Note from our team: ')), p.review_note),
    h('p', null, t('أنت تحدد السعر والمواعيد وعدد المقاعد. نراجع كل طلب وكل تجربة قبل النشر حفاظاً على سلامة الزوار والشعاب.', 'You set the price, times and seats. We review every request and listing before it goes live, to keep visitors and the reef safe.'))),
  businessForm(p, send, p ? t('تحديث الطلب', 'Update request') : t('إرسال الطلب', 'Send request'), true)));
}

function dashboard(app, p) {
  const views = { overview, experiences, bookings: guestBookings, business };
  const show = async (k) => {
    const body = h('div', { class: 'stack' }, h('div', { class: 'skeleton sk-block' }));
    app.replaceChildren(tabs([['overview', t('نظرة عامة', 'Overview')], ['experiences', t('تجاربي', 'My experiences')], ['bookings', t('الحجوزات', 'Bookings')], ['business', t('بيانات النشاط', 'Business details')]], k, show), body);
    try { await views[k](body); } catch (e) { body.replaceChildren(failed(e, () => show(k))); }
  };
  const ref = new URLSearchParams(location.search).get('ref'); // opened from a guest's ticket code
  show(ref ? 'bookings' : 'overview');

  async function overview(body) {
    const s = await api('/provider/stats');
    const months = s.monthly.map((m) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO', { month: 'short', timeZone: 'UTC' }).format(new Date(`${m.month}-01T00:00:00Z`)));
    body.replaceChildren(h('dl', { class: 'kpis' }, [[t('تجارب منشورة', 'Live experiences'), num(s.published)], [t('كل الحجوزات', 'All bookings'), num(s.bookings)], [t('حجوزات قادمة', 'Upcoming'), num(s.upcoming)], [t('الأرباح التقديرية', 'Estimated earnings'), jod(s.estimated_jod)], [t('منها مكتملة', 'Of which completed'), jod(s.completed_jod)], [t('تقييم العناية بالمرجان', 'Reef-care rating'), s.reef_rating ? `${num(s.reef_rating)} / 5` : '—']].map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x)))),
      h('p', { class: 'note' }, t('الأرباح تقديرية: مجموع الحجوزات المؤكدة والمكتملة قبل أي رسوم أو ضرائب.', 'Earnings are an estimate: confirmed and completed bookings before any fees or tax.')),
      h('div', { class: 'charts' }, await barChart(t('الحجوزات في آخر 6 أشهر', 'Bookings, last 6 months'), months, s.monthly.map((m) => m.bookings), (x) => t(`${x} حجز`, `${x} bookings`)), await barChart(t('قيمة الحجوزات في آخر 6 أشهر', 'Booking value, last 6 months'), months, s.monthly.map((m) => Number(m.value)), jod)));
  }

  async function experiences(body) {
    const rows = await api('/provider/experiences'), again = () => experiences(body);
    body.replaceChildren(h('div', { class: 'row' }, h('p', { class: 'note' }, t('أي تعديل على تجربة منشورة يعيدها إلى المراجعة قبل أن تظهر من جديد.', 'Editing a live experience sends it back to review before it shows again.')), h('button', { class: 'btn btn-coral', type: 'button', onclick: () => editor(null, again) }, t('إضافة تجربة', 'Add an experience'))),
      ...(rows.length ? rows.map((e) => h('article', { class: 'booking' }, picture(e.images.toSorted((a, b) => a.sort - b.sort)[0], 'custom', { alt: '', sizes: '150px' }),
        h('div', null, h('h3', null, pick(e, 'title')), h('p', { class: 'meta' }, h('span', null, price(e.price_jod).main), h('span', null, t(`${e.booking_count} حجز`, `${e.booking_count} bookings`))), h('p', null, badge(EXP, e.status)), e.review_note && h('p', { class: 'note' }, e.review_note)),
        h('div', { class: 'actions' }, h('button', { class: 'btn btn-small btn-line', type: 'button', onclick: () => editor(e, again) }, t('تعديل', 'Edit')), h('button', { class: 'btn btn-small btn-line', type: 'button', onclick: () => photos(e, again) }, t('الصور', 'Photos')), h('button', { class: 'btn btn-small btn-line', type: 'button', onclick: () => slots(e) }, t('المواعيد', 'Times')),
          ['draft', 'rejected', 'archived'].includes(e.status) ? h('button', { class: 'btn btn-small btn-coral', type: 'button', onclick: (ev) => act(ev.currentTarget, async () => { await api(`/provider/experiences/${e.id}/submit`, { method: 'POST', body: {} }); again(); }, t('أُرسلت للمراجعة', 'Sent for review')) }, t('إرسال للمراجعة', 'Send for review'))
            : h('button', { class: 'btn btn-small btn-danger', type: 'button', onclick: async (ev) => { const b = ev.currentTarget; if (await confirmBox(t('أرشفة التجربة؟', 'Archive this experience?'), t('لن تظهر للزوار. الحجوزات الحالية تبقى قائمة.', 'Visitors will not see it. Existing bookings stay in place.'), t('أرشفة', 'Archive'))) act(b, async () => { await api(`/provider/experiences/${e.id}/archive`, { method: 'POST', body: {} }); again(); }); } }, t('أرشفة', 'Archive')))))
        : [empty(t('أضف تجربتك الأولى، ثم صورها ومواعيدها، وأرسلها للمراجعة.', 'Add your first experience, then its photos and times, and send it for review.'))]));
  }

  async function guestBookings(body, status = '', page = 1, code = ref ?? '') {
    const r = await api(`/provider/bookings?page=${page}${status ? `&status=${status}` : ''}${code ? `&ref=${encodeURIComponent(code)}` : ''}`), again = () => guestBookings(body, status, page, code);
    const find = h('form', { class: 'find', onsubmit: (ev) => { ev.preventDefault(); const x = ev.target.elements.ref.value.trim().toUpperCase(); if (x && !/^LTE-[A-Z0-9]{6,12}$/.test(x)) { toast(t('رقم الحجز يبدأ بـ LTE-', 'A booking reference starts with LTE-'), true); return; } guestBookings(body, '', 1, x); } }, h('label', null, t('رقم التذكرة', 'Ticket reference'), h('input', { name: 'ref', dir: 'ltr', maxlength: 16, placeholder: 'LTE-', value: code })), h('button', { class: 'btn btn-small' }, t('ابحث', 'Find')));
    const set = (b, s, msg) => async (ev) => { const btn = ev.currentTarget; if (s !== 'cancelled' || await confirmBox(t('إلغاء حجز الزائر؟', 'Cancel this guest’s booking?'), t('سيصله إشعار وتتحرر مقاعده.', 'They will be notified and their seats released.'), t('إلغاء الحجز', 'Cancel booking'))) act(btn, async () => { await api(`/provider/bookings/${b.id}`, { method: 'POST', body: { status: s } }); again(); }, msg); };
    body.replaceChildren(find, h('label', { class: 'currency-pick' }, t('الحالة', 'Status'), h('select', { value: status, onchange: (e) => guestBookings(body, e.target.value, 1, '') }, h('option', { value: '' }, t('الكل', 'All')), Object.entries(STATUS).map(([k, x]) => h('option', { value: k }, t(x[0], x[1]))))),
      ...(r.items.length ? r.items.map((b) => h('article', { class: 'item' }, h('div', { class: 'row' }, h('div', null, h('h3', { dir: 'auto' }, b.customer ?? t('حساب محذوف', 'Deleted account')), h('p', { class: 'meta' }, h('span', null, pick(b, 'title')), h('span', null, `${fmtDate(b.starts_at)}${t('، ', ', ')}${fmtTime(b.starts_at)}`), h('span', null, people(b.participants)), h('span', null, jod(b.total_jod))), h('p', null, badge(STATUS, b.status), ' ', b.payment_status && badge(PAY, b.payment_status), ' ', h('small', { class: 'muted', dir: 'ltr' }, b.reference)), b.phone && h('p', null, h('a', { href: `tel:${b.phone.replace(/[^+\d]/g, '')}`, dir: 'ltr' }, b.phone)), b.notes && h('p', { class: 'note', dir: 'auto' }, b.notes)),
        h('div', { class: 'actions' }, b.status === 'pending' && h('button', { class: 'btn btn-small btn-coral', type: 'button', onclick: set(b, 'confirmed', t('تأكد الحجز', 'Booking confirmed')) }, t('تأكيد', 'Confirm')), b.status === 'confirmed' && new Date(b.starts_at) <= Date.now() && h('button', { class: 'btn btn-small', type: 'button', onclick: set(b, 'completed', t('سُجّل كمكتمل', 'Marked as completed')) }, t('اكتملت', 'Completed')), ['pending', 'confirmed'].includes(b.status) && h('button', { class: 'btn btn-small btn-danger', type: 'button', onclick: set(b, 'cancelled', t('أُلغي الحجز', 'Booking cancelled')) }, t('إلغاء', 'Cancel'))))))
        : [empty(code ? t('لا حجز بهذا الرقم على تجاربك.', 'No booking with this reference on your experiences.') : t('لا حجوزات هنا بعد.', 'No bookings here yet.'))]), pager(r, (n) => guestBookings(body, status, n, code)) || '');
  }
  async function business(body) { body.replaceChildren(businessForm(p, async (x) => { await api('/provider', { method: 'PATCH', body: x }); Object.assign(p, x); toast(t('حُفظت التغييرات', 'Changes saved')); }, t('حفظ', 'Save'))); }
}

function editor(e, done) {
  const v = (k, d = '') => e?.[k] ?? d, lines = (k) => (e?.[k] ?? []).join('\n');
  const check = (name, label, on) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name, checked: on }), h('span', null, label));
  const both = (ar, en, key, props) => h('div', { class: 'grid-2' }, field(`${ar} (${t('عربي', 'Arabic')})`, `${key}_ar`, { ...props, dir: 'rtl', value: props.list ? lines(`${key}_ar`) : v(`${key}_ar`) }), field(`${t(ar, en)} (${t('إنجليزي', 'English')})`, `${key}_en`, { ...props, dir: 'ltr', value: props.list ? lines(`${key}_en`) : v(`${key}_en`) }));
  const L = (ar, en, key, props) => both(t(ar, en), t(ar, en), key, props);
  const f = h('form', { class: 'form', novalidate: true },
    h('label', null, t('القسم', 'Category'), h('select', { name: 'category_id', value: v('category_id', 1) }, [[1, t('التجارب البحرية', 'Sea')], [2, t('التجارب البيئية', 'Reef and nature')], [3, t('المجتمع والتراث', 'Community and heritage')], [4, t('الجولات والترفيه', 'Tours and leisure')]].map(([k, x]) => h('option', { value: k }, x)))),
    L('العنوان', 'Title', 'title', { required: true, minlength: 4, maxlength: 120 }), L('ملخص قصير', 'Short summary', 'summary', { required: true, minlength: 10, maxlength: 300, rows: 2 }), L('الوصف', 'Description', 'description', { required: true, minlength: 30, maxlength: 5000, rows: 5 }), L('المكان', 'Place', 'location', { required: true, minlength: 2, maxlength: 120 }),
    h('div', { class: 'grid-2' }, field(t('السعر للشخص (د.أ)', 'Price per person (JOD)'), 'price_jod', { type: 'number', min: 0, max: 5000, step: '0.01', required: true, value: v('price_jod') }), field(t('المدة بالدقائق', 'Duration in minutes'), 'duration_min', { type: 'number', min: 15, max: 1440, required: true, value: v('duration_min') }), field(t('أقل عدد للحجز', 'Minimum people'), 'min_people', { type: 'number', min: 1, max: 100, required: true, value: v('min_people', 1) }), field(t('أكبر عدد للحجز', 'Maximum people'), 'max_people', { type: 'number', min: 1, max: 100, required: true, value: v('max_people', 6) }), field(t('أقل عمر', 'Minimum age'), 'min_age', { type: 'number', min: 0, max: 99, value: v('min_age', 0) }), field(t('خط العرض (اختياري)', 'Latitude (optional)'), 'lat', { type: 'number', step: 'any', min: 29.2, max: 30.2, dir: 'ltr', value: v('lat') }), field(t('خط الطول (اختياري)', 'Longitude (optional)'), 'lng', { type: 'number', step: 'any', min: 34.8, max: 35.9, dir: 'ltr', value: v('lng') })),
    L('السلامة: سطر لكل نقطة', 'Safety: one point per line', 'safety', { rows: 3, list: true }), L('الشروط: سطر لكل نقطة', 'Conditions: one point per line', 'terms', { rows: 3, list: true }),
    L('السعر يشمل: سطر لكل نقطة', 'Price includes: one point per line', 'includes', { rows: 3, list: true }), L('ماذا يحضر الزائر: سطر لكل نقطة', 'What guests bring: one point per line', 'bring', { rows: 3, list: true }),
    check('instant_confirm', t('تأكيد الحجوزات فوراً', 'Confirm bookings instantly'), v('instant_confirm', true)), check('needs_certificate', t('تتطلب شهادة غوص', 'Needs a diving certificate'), v('needs_certificate', false)), check('is_marine', t('تجربة في البحر أو قرب الشعاب', 'Takes place in the sea or near the reef'), v('is_marine', false)),
    h('fieldset', { class: 'checks' }, h('legend', null, t('التزاماتك لحماية المرجان (الإحاطة وعدم اللمس شرط للنشر في البحر)', 'Your reef commitments (briefing and no touching are required for sea experiences)')), Object.entries(PRACTICES).map(([k, x]) => check(`reef_${k}`, t(x[0], x[1]), v('reef_practices', []).includes(k)))),
    errorBox(), h('button', { class: 'btn btn-coral', type: 'submit' }, t('حفظ', 'Save')));
  const d = modal(e ? t('تعديل التجربة', 'Edit experience') : t('تجربة جديدة', 'New experience'), f, { wide: true });
  onForm(f, async (x) => {
    const list = (k) => x[k].split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const body = { category_id: Number(x.category_id), activity: e?.activity ?? 'custom', is_marine: x.is_marine === 'on', needs_certificate: x.needs_certificate === 'on', instant_confirm: x.instant_confirm === 'on', reef_practices: Object.keys(PRACTICES).filter((k) => x[`reef_${k}`] === 'on') };
    for (const k of ['title', 'summary', 'description', 'location']) for (const l of ['ar', 'en']) body[`${k}_${l}`] = x[`${k}_${l}`];
    for (const k of ['safety', 'terms', 'includes', 'bring']) for (const l of ['ar', 'en']) body[`${k}_${l}`] = list(`${k}_${l}`);
    for (const k of ['price_jod', 'duration_min', 'min_people', 'max_people', 'min_age', 'lat', 'lng']) body[k] = x[k] === '' ? null : Number(x[k]);
    await api(e ? `/provider/experiences/${e.id}` : '/provider/experiences', { method: e ? 'PATCH' : 'POST', body });
    d.close(); toast(t('حُفظت التجربة', 'Experience saved')); done();
  });
}

function photos(e, done) {
  const box = h('div', { class: 'pics' }), input = h('input', { type: 'file', accept: 'image/*', multiple: true });
  let images = e.images, changed = false;
  const draw = () => box.replaceChildren(...images.map((im) => h('figure', null, picture(im, 'custom', { alt: '', sizes: '150px' }), badge(MOD, im.status), h('button', { class: 'link', type: 'button', onclick: (ev) => act(ev.currentTarget, async () => { await api(`/provider/images/${im.id}`, { method: 'DELETE' }); images = images.filter((x) => x !== im); changed = true; draw(); }) }, t('حذف', 'Delete')))));
  input.addEventListener('change', () => act(input, async () => { for (const file of input.files) { const row = await upload('experience', file, { experience_id: e.id, alt_ar: e.title_ar, alt_en: e.title_en }); images = [...images, row]; changed = true; draw(); } input.value = ''; }, t('رُفعت الصور وتنتظر المراجعة', 'Photos uploaded and waiting for review')));
  draw();
  modal(t('صور التجربة', 'Photos'), h('div', { class: 'stack' }, h('p', { class: 'note' }, t('ارفع صوراً من تصويرك أو تملك حق استخدامها فقط. حتى 8 صور.', 'Upload only photos you took or have the right to use. Up to 8.')), box, h('label', { class: 'file' }, t('اختر صوراً', 'Choose photos'), input)), { wide: true }).addEventListener('close', () => changed && done());
}

function slots(e) {
  const box = h('div', { class: 'stack' }), today = new Date().toISOString().slice(0, 10);
  const f = h('form', { class: 'form', novalidate: true }, h('div', { class: 'grid-2' }, field(t('من تاريخ', 'From'), 'from', { type: 'date', required: true, min: today, value: today }), field(t('إلى تاريخ', 'To'), 'to', { type: 'date', required: true, min: today }), field(t('الوقت (بتوقيت العقبة)', 'Time (Aqaba time)'), 'time', { type: 'time', required: true, value: '09:00' }), field(t('عدد المقاعد', 'Seats'), 'capacity', { type: 'number', min: 1, max: 200, required: true, value: e.max_people })),
    h('fieldset', { class: 'checks' }, h('legend', null, t('أيام الأسبوع', 'Days of the week')), Array.from({ length: 7 }, (_, i) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: `d${i}`, checked: true }), h('span', null, new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 7 + i))))))), errorBox(), h('button', { class: 'btn btn-coral', type: 'submit' }, t('إضافة المواعيد', 'Add times')));
  const load = async () => {
    try {
      const rows = await api(`/provider/experiences/${e.id}/slots`);
      box.replaceChildren(h('h3', null, t(`المواعيد القادمة (${rows.length})`, `Upcoming times (${rows.length})`)), h('div', { class: 'table-wrap' }, h('table', null, h('tbody', null, rows.map((s) => h('tr', null, h('td', null, `${fmtDate(s.starts_at, { weekday: 'short', day: 'numeric', month: 'short' })}${t('، ', ', ')}${fmtTime(s.starts_at)}`), h('td', null, t(`${s.seats_booked} من ${s.capacity} محجوز`, `${s.seats_booked} of ${s.capacity} booked`)), h('td', null, s.status === 'closed' ? t('مغلق', 'Closed') : h('button', { class: 'link', type: 'button', onclick: (ev) => act(ev.currentTarget, async () => { await api(`/provider/slots/${s.id}`, { method: 'DELETE' }); load(); }) }, s.seats_booked ? t('إغلاق', 'Close') : t('حذف', 'Delete')))))))));
    } catch (err) { box.replaceChildren(failed(err, load)); }
  };
  onForm(f, async (x) => {
    const starts_at = [];
    // Jordan stays on UTC+3 all year.
    for (let d = new Date(`${x.from}T00:00:00Z`); d <= new Date(`${x.to}T00:00:00Z`) && starts_at.length < 60; d.setUTCDate(d.getUTCDate() + 1)) if (x[`d${d.getUTCDay()}`] === 'on') starts_at.push(`${d.toISOString().slice(0, 10)}T${x.time}:00+03:00`);
    const r = await api(`/provider/experiences/${e.id}/slots`, { method: 'POST', body: { starts_at, capacity: Number(x.capacity) } });
    toast(t(`أُضيف ${r.added} موعد`, `${r.added} times added`)); load();
  });
  modal(t('المواعيد والمقاعد', 'Times and seats'), h('div', { class: 'stack' }, f, box), { wide: true });
  load();
}
