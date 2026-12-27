import { $, api, act, askText, confirmBox, empty, failed, fmtDate, fmtTime, getSession, h, jod, lang, modal, num, onForm, people, pick, price, requireUser, t, toast } from '../lib/core.js';
import { demo, picture, PRACTICES, stars } from '../lib/cards.js';
import { barChart } from '../lib/chart.js';
import { badge, pager, PAY, STATUS } from './bookings.js';
import { MOD } from './provider.js';
import { autoSignOut, secondStep } from '../lib/secure.js';

const REPORT_STATUS = { new: ['جديد', 'New', 'warn'], reviewing: ['قيد المتابعة', 'In review', 'warn'], resolved: ['عولج', 'Resolved', 'ok'], dismissed: ['أُغلق', 'Closed', ''] };

const EXP = { draft: ['مسودة', 'Draft', ''], pending: ['بانتظار المراجعة', 'In review', 'warn'], published: ['منشورة', 'Live', 'ok'], rejected: ['مرفوضة', 'Rejected', 'bad'], archived: ['مؤرشفة', 'Archived', ''] };
const PROV = { pending: ['بانتظار المراجعة', 'In review', 'warn'], approved: ['معتمد', 'Approved', 'ok'], rejected: ['مرفوض', 'Rejected', 'bad'], suspended: ['موقوف', 'Suspended', 'bad'] };
const TYPES = { litter: ['نفايات', 'Litter'], damaged_coral: ['مرجان مكسور', 'Broken coral'], bleaching: ['ابيضاض', 'Bleaching'], anchoring: ['مرساة', 'Anchoring'], fishing_gear: ['معدات صيد', 'Fishing gear'], pollution: ['تلوث', 'Pollution'], other: ['أخرى', 'Other'], inaccurate: ['غير دقيق', 'Inaccurate'], unsafe: ['غير آمن', 'Unsafe'], harms_reef: ['يضر بالمرجان', 'Harms the reef'], offensive: ['مسيء', 'Offensive'], spam: ['إزعاج', 'Spam'] };
const word = (m, k) => (m[k] ? t(m[k][0], m[k][1]) : k);
const button = (label, fn, cls = 'btn-line') => h('button', { class: `btn btn-small ${cls}`, type: 'button', onclick: (e) => fn(e.currentTarget) }, label);
const post = (path, body) => api(path, { method: 'POST', body });

export default async function admin() {
  const session = await requireUser(), { user } = session, app = $('#app');
  // Hiding the page is only courtesy. Every request below is checked again by the server and by the database.
  if (user.role !== 'admin') { app.replaceChildren(empty(t('هذه الصفحة لإدارة المنصة فقط.', 'This page is for platform administrators only.'))); return; }
  await secondStep(app, session);
  autoSignOut();
  const SECTIONS = [['overview', t('نظرة عامة', 'Overview')], ['experiences', t('التجارب', 'Experiences')], ['providers', t('المزوّدون', 'Hosts')], ['bookings', t('الحجوزات', 'Bookings')], ['users', t('المستخدمون', 'Users')], ['review', t('التقييمات', 'Reviews')], ['image', t('الصور', 'Photos')], ['reef_report', t('بلاغات المرجان', 'Reef reports')], ['content_report', t('بلاغات المحتوى', 'Content reports')], ['message', t('الرسائل', 'Messages')], ['activities', t('المبادرات', 'Initiatives')], ['settings', t('الإعدادات', 'Settings')], ['audit', t('سجل العمليات', 'Audit log')]];
  const show = async (k, opt = {}) => {
    location.replace(`#${k}`);
    const body = h('div', { class: 'stack' }, h('div', { class: 'skeleton sk-block' }));
    app.replaceChildren(h('div', { class: 'tabs', role: 'tablist' }, SECTIONS.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === k), onclick: () => show(id) }, label))), body);
    app.removeAttribute('aria-busy');
    $('[aria-selected="true"]', app).scrollIntoView({ block: 'nearest', inline: 'center' });
    try { await (views[k] ?? ((b, o) => queue(k, b, o)))(body, opt); } catch (e) { body.replaceChildren(failed(e, () => show(k, opt))); }
  };
  const filter = (map, value, go) => h('label', { class: 'currency-pick' }, t('الحالة', 'Status'), h('select', { value: value ?? '', onchange: (e) => go(e.target.value) }, h('option', { value: '' }, t('الكل', 'All')), Object.keys(map).map((k) => h('option', { value: k }, word(map, k)))));
  const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, x]) => x)).toString();
  const withNote = async (title, fn) => { const note = await askText(title, t('ملاحظة تصل إلى المزوّد', 'Note the host will see'), t('إرسال', 'Send')); if (note !== null) fn(note); };

  const views = {
    async overview(body) {
      const s = await api('/admin/overview');
      const short = (d) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-JO-u-nu-latn', { day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
      const waiting = Object.entries(s.queue).filter(([, n]) => n > 0), map = { images: 'image', reviews: 'review', reef_reports: 'reef_report', content_reports: 'content_report', messages: 'message' };
      const name = Object.fromEntries(SECTIONS);
      body.replaceChildren(
        h('div', { class: 'queue-links' }, waiting.length ? waiting.map(([k, n]) => h('button', { type: 'button', onclick: () => show(map[k] ?? k, { status: k.endsWith('reports') || k === 'messages' ? 'new' : 'pending' }) }, name[map[k] ?? k], h('b', null, n))) : h('p', { class: 'muted' }, t('لا شيء بانتظار المراجعة.', 'Nothing is waiting for review.'))),
        h('dl', { class: 'kpis' }, [[t('المستخدمون', 'Users'), num(s.users)], [t('المزوّدون المعتمدون', 'Approved hosts'), num(s.providers)], [t('التجارب المنشورة', 'Live experiences'), num(s.experiences)], [t('الحجوزات', 'Bookings'), num(s.bookings)], [t('قيمة الحجوزات', 'Booking value'), jod(s.value_jod)], [t('تعهدات المرجان', 'Reef promises'), num(s.pledges)]].map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x)))),
        h('p', { class: 'note' }, t('القيمة مجموع الحجوزات المؤكدة والمكتملة، وتشمل الحجوزات على التجارب التجريبية.', 'Value adds up confirmed and completed bookings, including those on Demo listings.')),
        h('div', { class: 'charts' }, await barChart(t('الحجوزات يومياً، آخر 30 يوماً', 'Bookings per day, last 30 days'), s.daily.map((d) => short(d.day)), s.daily.map((d) => d.bookings), (x) => t(`${x} حجز`, `${x} bookings`)), await barChart(t('الحجوزات حسب القسم', 'Bookings by category'), s.by_category.map((c) => pick(c, 'name')), s.by_category.map((c) => c.bookings), (x) => t(`${x} حجز`, `${x} bookings`), { horizontal: true })),
        h('p', null, Object.entries(s.by_status).map(([k, n]) => [badge(STATUS, k), ` ${n}  `])));
    },
    async experiences(body, { status = '', page = 1 }) {
      const r = await api(`/admin/experiences?${qs({ status, page })}`), again = () => show('experiences', { status, page });
      const decide = (e, s, note = '') => async (b) => act(b, async () => { await post(`/admin/experiences/${e.id}`, { status: s, note }); again(); }, t('حُفظ القرار', 'Decision saved'));
      body.replaceChildren(filter(EXP, status, (x) => show('experiences', { status: x })), ...(r.items.length ? r.items.map((e) => h('article', { class: 'item' }, h('div', { class: 'row' }, h('div', null, h('h3', null, pick(e, 'title'), ' ', e.is_demo && demo()), h('p', { class: 'meta' }, h('span', null, e.provider.business_name), h('span', null, pick(e.category, 'name')), h('span', null, price(e.price_jod).main), h('span', null, fmtDate(e.updated_at, { day: 'numeric', month: 'short' }))), badge(EXP, e.status), e.review_note && h('p', { class: 'note' }, e.review_note)),
        h('div', { class: 'actions' }, button(t('عرض', 'View'), () => details(e)), ['pending', 'rejected', 'archived'].includes(e.status) && button(t('نشر', 'Publish'), (b) => decide(e, 'published')(b), 'btn-coral'), e.status === 'pending' && button(t('طلب تعديل', 'Ask for changes'), (b) => withNote(t('ما الذي يحتاج تعديلاً؟', 'What needs to change?'), (n) => decide(e, 'rejected', n)(b))), e.status === 'published' && button(t('إزالة من العرض', 'Take down'), async (b) => { if (await confirmBox(t('إزالة التجربة من العرض؟', 'Take this experience down?'), t('لن يراها الزوار. تبقى الحجوزات الحالية.', 'Visitors will not see it. Existing bookings remain.'), t('إزالة', 'Take down'))) decide(e, 'archived')(b); }, 'btn-danger'))))) : [empty(t('لا تجارب بهذه الحالة.', 'No experiences with this status.'))]), pager(r, (p) => show('experiences', { status, page: p })) || '');
      function details(e) {
        modal(pick(e, 'title'), h('div', { class: 'stack prose' }, h('div', { class: 'pics' }, e.images.map((i) => h('figure', null, picture(i, 'custom', { alt: '', sizes: '150px' }), badge(MOD, i.status)))), h('p', null, h('b', null, pick(e, 'summary'))), h('p', { dir: 'rtl' }, e.description_ar), h('p', { dir: 'ltr' }, e.description_en), h('p', null, `${pick(e, 'location')} · ${e.duration_min} ${t('دقيقة', 'min')}`), e.is_marine && h('p', null, h('b', null, t('التزامات المرجان: ', 'Reef commitments: ')), e.reef_practices.map((k) => t(PRACTICES[k][0], PRACTICES[k][1])).join(t('، ', ', ')) || '—'), h('p', null, h('b', null, t('السلامة: ', 'Safety: ')), e.safety_ar.join('، ') || '—')), { wide: true });
      }
    },
    async providers(body, { status = '' }) {
      const r = await api(`/admin/providers?${qs({ status })}`), again = () => show('providers', { status });
      const decide = (p, s, note = '') => (b) => act(b, async () => { await post(`/admin/providers/${p.id}`, { status: s, note }); again(); }, t('حُفظ القرار', 'Decision saved'));
      body.replaceChildren(filter(PROV, status, (x) => show('providers', { status: x })), ...(r.items.length ? r.items.map((p) => h('article', { class: 'item' }, h('div', { class: 'row' }, h('div', null, h('h3', { dir: 'auto' }, p.business_name, ' ', p.is_demo && demo()), badge(PROV, p.status), h('p', { dir: 'auto' }, p.description), h('p', { class: 'note' }, h('span', { dir: 'ltr' }, p.contact_phone ?? ''), p.license_number && ` · ${t('ترخيص', 'Licence')}: ${p.license_number}`), p.review_note && h('p', { class: 'note' }, p.review_note)),
        h('div', { class: 'actions' }, p.status !== 'approved' && button(t('اعتماد', 'Approve'), decide(p, 'approved'), 'btn-coral'), p.status === 'pending' && button(t('رفض', 'Reject'), (b) => withNote(t('سبب الرفض', 'Reason for rejecting'), (n) => decide(p, 'rejected', n)(b))), p.status === 'approved' && button(t('إيقاف', 'Suspend'), async (b) => { if (await confirmBox(t('إيقاف هذا المزوّد؟', 'Suspend this host?'), t('ستُزال كل تجاربه المنشورة من العرض.', 'All their live experiences will be taken down.'), t('إيقاف', 'Suspend'))) decide(p, 'suspended')(b); }, 'btn-danger'))))) : [empty(t('لا مزوّدين بهذه الحالة.', 'No hosts with this status.'))]));
    },
    async bookings(body, { status = '', page = 1 }) {
      const r = await api(`/admin/bookings?${qs({ status, page })}`), again = () => show('bookings', { status, page });
      const set = (b, s) => (btn) => act(btn, async () => { await post(`/admin/bookings/${b.id}`, { status: s }); again(); }, t('حُدّث الحجز', 'Booking updated'));
      body.replaceChildren(filter(STATUS, status, (x) => show('bookings', { status: x })), r.items.length ? table([t('الرقم', 'Reference'), t('التجربة', 'Experience'), t('العميل', 'Customer'), t('الموعد', 'When'), t('المجموع', 'Total'), t('الحالة', 'Status'), ''], r.items.map((b) => [h('span', { dir: 'ltr' }, b.reference), pick(b.experience, 'title'), h('span', { dir: 'auto' }, b.customer?.full_name ?? '—'), `${fmtDate(b.starts_at, { day: 'numeric', month: 'short' })} ${fmtTime(b.starts_at)} · ${people(b.participants)}`, jod(b.total_jod), [badge(STATUS, b.status), ' ', b.payment && badge(PAY, b.payment.status)], h('div', { class: 'actions' }, b.status === 'pending' && button(t('تأكيد', 'Confirm'), set(b, 'confirmed')), b.status === 'confirmed' && new Date(b.starts_at) <= Date.now() && button(t('مكتمل', 'Complete'), set(b, 'completed')), ['pending', 'confirmed'].includes(b.status) && button(t('إلغاء', 'Cancel'), async (btn) => { if (await confirmBox(t('إلغاء هذا الحجز؟', 'Cancel this booking?'), b.reference, t('إلغاء الحجز', 'Cancel booking'))) set(b, 'cancelled')(btn); }, 'btn-danger'))])) : empty(t('لا حجوزات بهذه الحالة.', 'No bookings with this status.')), pager(r, (p) => show('bookings', { status, page: p })) || '');
    },
    async users(body, { q = '', page = 1 }) {
      const r = await api(`/admin/users?${qs({ q, page })}`), me = (await getSession()).user.id, ROLE = { user: ['مستخدم', 'User'], provider: ['مزوّد خدمة', 'Host'], admin: ['إدارة', 'Admin'] };
      const save = (u, role, suspended) => (b) => act(b, async () => { await post(`/admin/users/${u.id}`, { role, suspended }); show('users', { q, page }); }, t('حُفظت التغييرات', 'Changes saved'));
      body.replaceChildren(h('form', { class: 'filters-bar', onsubmit: (e) => { e.preventDefault(); show('users', { q: e.target.elements.q.value.trim() }); } }, h('label', { class: 'grow' }, h('span', { class: 'sr' }, t('بحث', 'Search')), h('input', { name: 'q', type: 'search', value: q, placeholder: t('الاسم أو البريد', 'Name or email'), maxlength: 80 })), h('button', { class: 'btn' }, t('بحث', 'Search'))),
        r.items.length ? table([t('الاسم', 'Name'), t('البريد', 'Email'), t('الدور', 'Role'), t('الحالة', 'Status'), ''], r.items.map((u) => [h('span', { dir: 'auto' }, u.full_name), h('span', { dir: 'ltr' }, u.email), word(ROLE, u.role), u.is_suspended ? h('span', { class: 'status bad' }, t('موقوف', 'Suspended')) : u.verified ? h('span', { class: 'status ok' }, t('مفعّل', 'Active')) : h('span', { class: 'status warn' }, t('لم يفعّل بريده', 'Email not confirmed')), u.id === me ? t('أنت', 'You') : h('div', { class: 'actions' }, u.role !== 'admin' ? button(t('جعله مديراً', 'Make admin'), async (b) => { if (await confirmBox(t('منح صلاحيات الإدارة؟', 'Give admin access?'), t(`سيتمكن ${u.full_name} من إدارة كل شيء في المنصة.`, `${u.full_name} will be able to manage everything on the platform.`), t('منح الصلاحية', 'Give access'))) save(u, 'admin', u.is_suspended)(b); }) : button(t('سحب الإدارة', 'Remove admin'), save(u, 'user', u.is_suspended)), u.is_suspended ? button(t('رفع الإيقاف', 'Unsuspend'), save(u, u.role, false)) : button(t('إيقاف', 'Suspend'), async (b) => { if (await confirmBox(t('إيقاف الحساب؟', 'Suspend this account?'), t('سيخرج من كل أجهزته ولن يستطيع الحجز.', 'They will be signed out everywhere and unable to book.'), t('إيقاف', 'Suspend'))) save(u, u.role, true)(b); }, 'btn-danger'))])) : empty(t('لا نتائج.', 'No results.')), pager(r, (p) => show('users', { q, page: p })) || '');
    },
    async activities(body, { page = 1 }) {
      const r = await api(`/admin/activities?page=${page}`), again = () => show('activities', { page });
      body.replaceChildren(h('div', null, button(t('مبادرة جديدة', 'New initiative'), () => editActivity(null, again), 'btn-coral')), ...(r.items.length ? r.items.map((a) => h('article', { class: 'item' }, h('div', { class: 'row' }, h('div', null, h('h3', null, pick(a, 'title'), ' ', a.is_demo && demo()), h('p', { class: 'meta' }, `${fmtDate(a.starts_at)}${t('، ', ', ')}${fmtTime(a.starts_at)} · ${t(`${a.joined_count} من ${a.capacity} مشارك`, `${a.joined_count} of ${a.capacity} joined`)}`), !a.is_open && h('span', { class: 'status' }, t('مغلقة', 'Closed'))), button(t('تعديل', 'Edit'), () => editActivity(a, again))))) : [empty(t('لا مبادرات بعد.', 'No initiatives yet.'))]), pager(r, (p) => show('activities', { page: p })) || '');
    },
    async settings(body) {
      const { settings: s, rates } = await api('/config'), c = s.contact ?? {};
      const inp = (label, name, props) => h('label', null, label, h('input', { name, ...props })), err = () => h('p', { class: 'form-error', role: 'alert' }), save = () => h('button', { class: 'btn', type: 'submit' }, t('حفظ', 'Save'));
      const saved = () => toast(t('حُفظ. يظهر للزوار خلال 5 دقائق.', 'Saved. Visitors see it within 5 minutes.'));
      const f1 = h('form', { class: 'form panel', novalidate: true }, h('h2', null, t('الحجز والدفع', 'Booking and payment')), h('label', null, t('وضع الدفع', 'Payment mode'), h('select', { name: 'payment_mode', value: s.payment_mode }, h('option', { value: 'demo' }, t('تجريبي', 'Demo')), h('option', { value: 'off' }, t('متوقف', 'Off')))), inp(t('الإلغاء قبل الموعد بـ (ساعات)', 'Cancellation cut-off (hours)'), 'cancel_window_hours', { type: 'number', min: 0, max: 336, required: true, value: s.cancel_window_hours }), h('p', { class: 'note' }, t('الدفع الحقيقي يحتاج إلى بوابة مرخّصة. راجع README.', 'Real payment needs a licensed gateway. See the README.')), err(), save());
      onForm(f1, async (x) => { await post('/admin/settings', { key: 'payment_mode', value: x.payment_mode }); await post('/admin/settings', { key: 'cancel_window_hours', value: Number(x.cancel_window_hours) }); saved(); });
      const f2 = h('form', { class: 'form panel', novalidate: true }, h('h2', null, t('التواصل والشبكات', 'Contact and social')), inp(t('البريد', 'Email'), 'email', { type: 'email', dir: 'ltr', value: c.email ?? '' }), inp(t('الهاتف', 'Phone'), 'phone', { dir: 'ltr', value: c.phone ?? '' }), ['instagram', 'facebook', 'x', 'youtube'].map((k) => inp(k === 'x' ? 'X' : k[0].toUpperCase() + k.slice(1), k, { type: 'url', dir: 'ltr', placeholder: 'https://', value: c[k] ?? '' })), err(), save());
      onForm(f2, async (x) => { await post('/admin/settings', { key: 'contact', value: x }); saved(); });
      const f3 = h('form', { class: 'form panel', novalidate: true }, h('h2', null, t('أسعار العملات', 'Currency rates')), h('p', { class: 'note' }, t('العملات المربوطة بالدولار ثابتة تقريباً. حدّث أي عملة عائمة بنفسك بانتظام.', 'Dollar-pegged currencies are stable. Update any floating currency yourself, regularly.')), h('ul', null, rates.map((r) => h('li', { dir: 'ltr' }, `1 JOD = ${r.units_per_jod} ${r.code} · ${r.note}`))), h('div', { class: 'pair' }, inp(t('الرمز', 'Code'), 'code', { required: true, pattern: '[A-Z]{3}', maxlength: 3, dir: 'ltr', placeholder: 'EUR' }), inp(t('كل دينار يساوي', 'One dinar equals'), 'units_per_jod', { type: 'number', step: 'any', min: 0.00001, required: true, dir: 'ltr' })), inp(t('المصدر والتاريخ', 'Source and date'), 'note', { maxlength: 200 }), err(), save());
      onForm(f3, async (x) => { await post('/admin/rates', { ...x, units_per_jod: Number(x.units_per_jod) }); saved(); });
      body.replaceChildren(h('div', { class: 'two' }, f1, f2, f3));
    },
    async audit(body, { page = 1 }) {
      const r = await api(`/admin/audit?page=${page}`);
      body.replaceChildren(table([t('الوقت', 'Time'), t('العملية', 'Action'), t('الهدف', 'Target'), t('تفاصيل', 'Details')], r.items.map((a) => [fmtDate(a.created_at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), h('span', { dir: 'ltr' }, a.action), h('small', { dir: 'ltr' }, `${a.target_type ?? ''} ${(a.target_id ?? '').slice(0, 8)}`), h('small', { dir: 'ltr' }, JSON.stringify(a.meta))])), pager(r, (p) => show('audit', { page: p })) || '');
    },
  };
  const table = (head, rows) => h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, head.map((x) => h('th', { scope: 'col' }, x)))), h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, c)))))));

  async function queue(kind, body, { status, page = 1 }) {
    const simple = kind === 'review' || kind === 'image', map = simple ? MOD : REPORT_STATUS;
    status ??= simple ? 'pending' : 'new';
    const r = await api(`/admin/queue/${kind}?${qs({ status, page })}`), again = () => show(kind, { status, page });
    const set = (x, s, note = '') => (b) => act(b, async () => { await post(`/admin/queue/${kind}/${x.id}`, { status: s, note }); again(); }, t('حُفظ القرار', 'Decision saved'));
    const content = {
      review: (x) => [h('div', { class: 'row' }, h('b', null, x.author_name, ' ', x.is_demo && demo()), stars(x.rating)), h('p', { dir: 'auto' }, x.comment || '—'), h('p', { class: 'note' }, pick(x.experience, 'title'))],
      image: (x) => [h('div', { class: 'pics' }, h('figure', null, picture(x, 'custom', { alt: x.alt_ar, sizes: '260px' }))), h('p', { class: 'note' }, pick(x.experience, 'title'))],
      reef_report: (x) => [h('b', null, word(TYPES, x.type), ' · ', h('span', { dir: 'auto' }, x.place)), h('p', { dir: 'auto' }, x.description), h('p', { class: 'note' }, fmtDate(x.seen_on), x.depth_m !== null && t(` · عمق ${x.depth_m} م`, ` · ${x.depth_m} m deep`)), x.photo_path && h('img', { class: 'photo', src: `/api/media/reef-reports/${x.photo_path}`, alt: t('صورة البلاغ', 'Report photo') }), x.admin_note && h('p', { class: 'note' }, x.admin_note)],
      content_report: (x) => [h('b', null, word(TYPES, x.reason)), h('p', { dir: 'auto' }, x.details || '—'), h('small', { class: 'muted', dir: 'ltr' }, `${x.target_type} ${x.target_id}`)],
      message: (x) => [h('b', { dir: 'auto' }, x.name), h('p', null, h('a', { href: `mailto:${x.email}`, dir: 'ltr' }, x.email)), h('p', { dir: 'auto' }, x.message), h('p', { class: 'note' }, fmtDate(x.created_at))],
    }[kind];
    const actions = (x) => simple ? [x.status !== 'approved' && button(t('قبول', 'Approve'), set(x, 'approved'), 'btn-coral'), x.status !== 'rejected' && button(t('رفض', 'Reject'), set(x, 'rejected'), 'btn-danger')]
      : [x.status === 'new' && button(t('قيد المتابعة', 'Start review'), set(x, 'reviewing')), x.status !== 'resolved' && button(t('عولج', 'Resolved'), kind === 'reef_report' ? async (b) => { const n = await askText(t('كيف عولج البلاغ؟', 'How was it resolved?'), t('ملاحظة تصل إلى صاحب البلاغ', 'Note for the person who reported it'), t('حفظ', 'Save')); if (n !== null) set(x, 'resolved', n)(b); } : set(x, 'resolved'), 'btn-coral'), !['dismissed', 'resolved'].includes(x.status) && button(t('إغلاق', 'Dismiss'), set(x, 'dismissed'))];
    body.replaceChildren(filter(map, status, (x) => show(kind, { status: x })), ...(r.items.length ? r.items.map((x) => h('article', { class: 'item' }, h('div', { class: 'row' }, h('div', { class: 'stack' }, content(x), h('div', null, badge(map, x.status))), h('div', { class: 'actions' }, actions(x))))) : [empty(t('لا شيء هنا بهذه الحالة.', 'Nothing here with this status.'))]), pager(r, (p) => show(kind, { status, page: p })) || '');
  }

  function editActivity(a, done) {
    const v = (k, d = '') => a?.[k] ?? d, local = a ? new Date(new Date(a.starts_at).getTime() + 3 * 36e5).toISOString().slice(0, 16) : '';
    const two = (label, key, props = {}) => h('div', { class: 'grid-2' }, ['ar', 'en'].map((l) => h('label', null, `${label} (${l === 'ar' ? t('عربي', 'Arabic') : t('إنجليزي', 'English')})`, h(props.rows ? 'textarea' : 'input', { name: `${key}_${l}`, dir: l === 'ar' ? 'rtl' : 'ltr', ...props, value: Array.isArray(v(`${key}_${l}`)) ? v(`${key}_${l}`).join('\n') : v(`${key}_${l}`) }))));
    const f = h('form', { class: 'form', novalidate: true }, !a && h('label', null, t('معرّف الرابط بالإنجليزية', 'Link name in English'), h('input', { name: 'slug', required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', dir: 'ltr', placeholder: 'spring-cleanup' })), two(t('العنوان', 'Title'), 'title', { required: true, minlength: 4, maxlength: 120 }), two(t('الوصف', 'Description'), 'description', { required: true, minlength: 10, maxlength: 1500, rows: 3 }), two(t('المكان', 'Place'), 'location', { required: true, minlength: 2, maxlength: 120 }), two(t('المتطلبات: سطر لكل نقطة', 'Requirements: one per line'), 'requirements', { rows: 3 }),
      h('div', { class: 'grid-2' }, h('label', null, t('الموعد (بتوقيت العقبة)', 'When (Aqaba time)'), h('input', { name: 'starts_at', type: 'datetime-local', required: true, value: local })), h('label', null, t('عدد المشاركين', 'Places'), h('input', { name: 'capacity', type: 'number', min: 1, max: 500, required: true, value: v('capacity', 20) }))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'needs_certificate', checked: v('needs_certificate', false) }), h('span', null, t('تتطلب شهادة غوص', 'Needs a diving certificate'))), h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'is_open', checked: v('is_open', true) }), h('span', null, t('مفتوحة للتسجيل', 'Open for joining'))), h('p', { class: 'form-error', role: 'alert' }), h('button', { class: 'btn btn-coral', type: 'submit' }, t('حفظ', 'Save')));
    const d = modal(a ? t('تعديل المبادرة', 'Edit initiative') : t('مبادرة جديدة', 'New initiative'), f, { wide: true });
    const list = (x) => x.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12);
    onForm(f, async (x) => { await post(`/admin/activities${a ? `/${a.id}` : ''}`, { ...x, starts_at: `${x.starts_at}:00+03:00`, capacity: Number(x.capacity), requirements_ar: list(x.requirements_ar), requirements_en: list(x.requirements_en), needs_certificate: x.needs_certificate === 'on', is_open: x.is_open === 'on' }); d.close(); toast(t('حُفظت المبادرة', 'Initiative saved')); done(); });
  }
  const start = location.hash.slice(1);
  show(SECTIONS.some(([k]) => k === start) ? start : 'overview');
}
