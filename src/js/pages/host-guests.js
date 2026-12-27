// Host pages about guests: today, bookings, one booking, calendar, one departure, security.
import { $, act, api, confirmBox, empty, fmtDate, fmtTime, h, icon, isoDay, jod, link, num, people, pick, t, toast } from '../lib/core.js';
import { badge, PAY, pager, STATUS } from './bookings.js';
import { securityCard } from '../lib/secure.js';

export const to = (page = '', q = {}) => { const s = new URLSearchParams(Object.entries(q).filter(([, x]) => x)).toString(); return link(`/provider${page && `/${page}`}${s && `?${s}`}`); };
const when = (d) => `${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}${t('، ', ', ')}${fmtTime(d)}`;
const name = (b) => b.customer ?? t('حساب محذوف', 'Deleted account');
const post = (path, body) => api(path, { method: 'POST', body });
const back = (href, label) => h('a', { class: 'back', href }, icon('arrow'), label);
const arrived = (b) => b.checked_in_at && h('span', { class: 'status ok' }, t(`وصل ${fmtTime(b.checked_in_at)}`, `Arrived ${fmtTime(b.checked_in_at)}`));
const canCheckIn = (b, starts = b.starts_at) => { const d = Date.now() - new Date(starts); return b.status === 'confirmed' && d > -6 * 36e5 && d < 24 * 36e5; };

const setStatus = (b, status, again, msg) => async (ev) => {
  const btn = ev.currentTarget;
  if (status === 'cancelled' && !await confirmBox(t('إلغاء حجز الزائر؟', 'Cancel this guest’s booking?'), t('سيصله إشعار وتتحرر مقاعده.', 'They will be notified and their seats released.'), t('إلغاء الحجز', 'Cancel booking'))) return;
  act(btn, async () => { await post(`/provider/bookings/${b.id}`, { status }); again(); }, msg);
};
const confirmButton = (b, again) => b.status === 'pending' && h('button', { class: 'btn btn-small btn-coral', type: 'button', onclick: setStatus(b, 'confirmed', again, t('تأكد الحجز', 'Booking confirmed')) }, t('تأكيد', 'Confirm'));
const arrivalButton = (b, again, starts) => canCheckIn(b, starts) && h('button', { class: `btn btn-small ${b.checked_in_at ? 'btn-line' : 'btn-coral'}`, type: 'button', onclick: (ev) => act(ev.currentTarget, async () => { await post(`/provider/bookings/${b.id}/arrival`, { arrived: !b.checked_in_at }); again(); }) }, b.checked_in_at ? t('إلغاء تسجيل الوصول', 'Undo arrival') : t('سجّل الوصول', 'Check in'));

const guestRow = (b, again) => h('article', { class: 'guest' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, name(b)[0]),
  h('div', null, h('h3', { dir: 'auto' }, h('a', { href: to('bookings', { id: b.id }) }, name(b))), h('p', { class: 'meta' }, h('span', null, pick(b, 'title')), h('span', null, when(b.starts_at)), h('span', null, people(b.participants)), h('span', null, Number(b.total_jod) ? jod(b.total_jod) : t('مجاني', 'Free')), b.has_notes && h('span', null, t('لديه طلب خاص', 'Has a request'))),
    h('p', { class: 'tags' }, badge(STATUS, b.status), b.payment_status && Number(b.total_jod) > 0 && badge(PAY, b.payment_status), arrived(b), h('small', { class: 'muted', dir: 'ltr' }, b.reference))),
  h('div', { class: 'actions' }, confirmButton(b, again), h('a', { class: 'btn btn-small btn-line', href: to('bookings', { id: b.id }) }, t('التفاصيل', 'Details'))));

const departureRow = (s) => h('a', { class: 'departure', href: to('calendar', { slot: s.id }) }, h('time', { datetime: s.starts_at }, fmtTime(s.starts_at)),
  h('span', null, h('b', null, pick(s, 'title')), h('small', null, [s.booked ? t(`${people(s.booked)} قادمون`, `${people(s.booked)} coming`) : t('لا حجوزات بعد', 'No bookings yet'), Number(s.pending) > 0 && t(`${num(s.pending)} بانتظار تأكيدك`, `${num(s.pending)} waiting for you`), Number(s.arrived) > 0 && t(`وصل ${num(s.arrived)}`, `${num(s.arrived)} arrived`), s.status === 'closed' && t('مغلق', 'Closed')].filter(Boolean).join(' · '))),
  h('span', { class: 'fill', role: 'img', 'aria-label': t(`${s.booked} من ${s.capacity} مقعد`, `${s.booked} of ${s.capacity} seats`) }, h('i', { vars: { '--full': s.booked / s.capacity } }), h('small', { dir: 'ltr', 'aria-hidden': 'true' }, `${s.booked}/${s.capacity}`)));

export async function today(body, session) {
  const again = () => today(body, session), day = isoDay(Date.now());
  const [stats, now, wait, next] = await Promise.all([api('/provider/stats'), api(`/provider/departures?from=${day}&days=1`), api('/provider/bookings?status=pending&when=upcoming'), api('/provider/bookings?when=upcoming')]);
  const coming = now.reduce((n, s) => n + s.booked, 0), soon = next.items.filter((b) => ['pending', 'confirmed'].includes(b.status)).slice(0, 6);
  body.replaceChildren(...[session.mfa === 'off' && h('a', { class: 'nudge', href: to('security') }, icon('shield'), h('span', null, h('b', null, t('احمِ بيانات زبائنك', 'Protect your customers’ details')), t('فعّل التحقق بخطوتين، يأخذ دقيقة.', 'Turn on two-step verification. It takes a minute.'))),
    h('dl', { class: 'kpis' }, [[t('قادمون اليوم', 'Coming today'), num(coming)], [t('بانتظار تأكيدك', 'Waiting for you'), num(wait.total)], [t('حجوزات قادمة', 'Upcoming bookings'), num(stats.upcoming)], [t('الأرباح التقديرية', 'Estimated earnings'), jod(stats.estimated_jod)]].map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x)))),
    wait.items.length > 0 && h('section', null, h('h2', null, t('تحتاج ردّك', 'Needs your answer')), wait.items.map((b) => guestRow(b, again))),
    h('section', null, h('h2', null, t(`مواعيد اليوم، ${fmtDate(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}`, `Today, ${fmtDate(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}`)), now.length ? now.map(departureRow) : h('p', { class: 'muted' }, t('لا مواعيد اليوم.', 'Nothing scheduled today.'))),
    h('section', null, h('div', { class: 'row' }, h('h2', null, t('القادمون إليك', 'Coming up')), h('a', { href: to('bookings') }, t('كل الحجوزات', 'All bookings'))), soon.length ? soon.map((b) => guestRow(b, again)) : empty(t('لا حجوزات قادمة. عندما يحجز أحد من الموقع يظهر اسمه هنا.', 'No upcoming bookings. When someone books on the site, their name appears here.'), h('a', { class: 'btn btn-coral', href: to('experiences') }, t('راجع تجاربك ومواعيدها', 'Check your listings and times'))))].filter(Boolean));
}

export async function bookingList(body, session, q) {
  if (q.get('id')) { await oneBooking(body, q.get('id')); return; }
  const ref = (q.get('ref') ?? '').toUpperCase(), st = { when: q.get('when') ?? 'upcoming', status: q.get('status') ?? '', experience: q.get('experience') ?? '', page: Number(q.get('page')) || 1 };
  const goto = (over) => { location.href = to('bookings', { ...st, page: '', ...over }); };
  const find = h('form', { class: 'find', onsubmit: (ev) => { ev.preventDefault(); const x = ev.target.elements.ref.value.trim().toUpperCase(); if (!x) { goto({}); return; } if (!/^LTE-[A-Z0-9]{6,12}$/.test(x)) { toast(t('رقم الحجز يبدأ بـ LTE-', 'A booking reference starts with LTE-'), true); return; } location.href = to('bookings', { ref: x }); } }, h('label', null, t('رقم التذكرة', 'Ticket reference'), h('input', { name: 'ref', dir: 'ltr', maxlength: 16, placeholder: 'LTE-', value: ref })), h('button', { class: 'btn btn-small' }, t('ابحث', 'Find')));
  const [r, mine] = await Promise.all([api(`/provider/bookings?${new URLSearchParams(Object.entries(ref ? { ref } : { ...st, when: st.when === 'all' ? '' : st.when }).filter(([, x]) => x))}`), api('/provider/experiences')]);
  if (ref && r.items.length === 1) { location.replace(to('bookings', { id: r.items[0].id })); return; }
  const select = (label, key, options) => h('label', null, label, h('select', { value: st[key], onchange: (ev) => goto({ [key]: ev.target.value }) }, options.map(([k, x]) => h('option', { value: k }, x))));
  body.replaceChildren(...[h('div', { class: 'filters' }, find, !ref && [
    select(t('الوقت', 'When'), 'when', [['upcoming', t('القادمة', 'Upcoming')], ['past', t('السابقة', 'Past')], ['all', t('الكل', 'All')]]),
    select(t('الحالة', 'Status'), 'status', [['', t('الكل', 'All')], ...Object.entries(STATUS).map(([k, x]) => [k, t(x[0], x[1])])]),
    mine.length > 1 && select(t('التجربة', 'Experience'), 'experience', [['', t('كل تجاربي', 'All of mine')], ...mine.map((e) => [e.id, pick(e, 'title')])])]),
  !ref && h('p', { class: 'note' }, r.total ? t(`${num(r.total)} حجز`, `${num(r.total)} booking${r.total === 1 ? '' : 's'}`) : ''),
  ...(r.items.length ? r.items.map((b) => guestRow(b, () => bookingList(body, session, q))) : [empty(ref ? t('لا حجز بهذا الرقم على تجاربك.', 'No booking with this reference on your experiences.') : t('لا حجوزات هنا.', 'No bookings here.'), ref && h('a', { class: 'btn btn-line', href: to('bookings') }, t('كل الحجوزات', 'All bookings')))]),
  !ref && pager(r, (n) => goto({ page: n }))].filter(Boolean));
}

async function oneBooking(body, id) {
  const b = await api(`/provider/bookings/${encodeURIComponent(id)}`), again = () => oneBooking(body, id), live = ['pending', 'confirmed'].includes(b.status), started = new Date(b.starts_at) <= Date.now();
  const rows = (items) => h('dl', { class: 'co-rows' }, items.filter(Boolean).map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x))));
  const digits = b.phone?.replace(/[^+\d]/g, '');
  body.replaceChildren(back(to('bookings'), t('كل الحجوزات', 'All bookings')),
    h('header', { class: 'guest-head' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, name(b)[0]), h('div', null, h('h2', { dir: 'auto' }, name(b)), h('p', { class: 'tags' }, badge(STATUS, b.status), Number(b.total_jod) > 0 && b.payment_status && badge(PAY, b.payment_status), arrived(b)))),
    h('div', { class: 'actions' }, confirmButton(b, again), arrivalButton(b, again), b.status === 'confirmed' && started && h('button', { class: 'btn btn-small', type: 'button', onclick: setStatus(b, 'completed', again, t('سُجّل كمكتمل', 'Marked as completed')) }, t('اكتملت التجربة', 'Mark as completed')), live && h('button', { class: 'btn btn-small btn-danger', type: 'button', onclick: setStatus(b, 'cancelled', again, t('أُلغي الحجز', 'Booking cancelled')) }, t('إلغاء الحجز', 'Cancel booking'))),
    h('div', { class: 'grid-2' },
      h('section', { class: 'co-part' }, h('h2', null, t('الحجز', 'Booking')), rows([[t('التجربة', 'Experience'), pick(b, 'title')], [t('الموعد', 'When'), when(b.starts_at)], [t('الأشخاص', 'People'), people(b.participants)], [t('رقم التذكرة', 'Ticket'), h('span', { dir: 'ltr' }, b.reference)], [t('حجز يوم', 'Booked on'), when(b.created_at)], b.reef_pledge && [t('ميثاق المرجان', 'Reef promise'), t('وافق عليه', 'Accepted')]]), h('a', { href: to('calendar', { slot: b.slot_id }) }, t('كل القادمين في هذا الموعد', 'Everyone coming at this time'))),
      h('section', { class: 'co-part' }, h('h2', null, t('المبلغ', 'Amount')), rows([[`${jod(b.unit_price_jod)} × ${b.participants}`, jod(b.total_jod)], [t('الدفع', 'Payment'), badge(PAY, b.payment_status)]])),
      h('section', { class: 'co-part' }, h('h2', null, t('التواصل والطلبات', 'Contact and requests')),
        b.contact_open ? [b.phone ? h('div', { class: 'actions' }, h('a', { class: 'btn btn-small btn-line', href: `tel:${digits}` }, t('اتصل', 'Call')), h('b', { class: 'phone', dir: 'ltr' }, b.phone)) : h('p', { class: 'muted' }, t('لم يترك رقم هاتف.', 'No phone number was left.')), b.notes && h('p', { class: 'notes', dir: 'auto' }, b.notes)] : h('p', { class: 'muted' }, t('أُخفيت بيانات التواصل لأن الحجز ملغى أو مضى عليه أكثر من 7 أيام.', 'Contact details are hidden because the booking was cancelled or ended more than 7 days ago.')),
        h('p', { class: 'note' }, t('استخدم هذه البيانات لهذا الحجز فقط. كل فتح لها يُسجّل.', 'Use these details for this booking only. Every view is recorded.')))));
}

export async function calendar(body, session, q) {
  if (q.get('slot')) { await departure(body, q.get('slot')); return; }
  const day = /^\d{4}-\d\d-\d\d$/.test(q.get('from') ?? '') ? q.get('from') : isoDay(Date.now()), shift = (n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const rows = await api(`/provider/departures?from=${day}&days=7`), short = { day: 'numeric', month: 'long' };
  const nav = (n, label) => h('a', { class: 'btn btn-small btn-line', href: to('calendar', { from: shift(n) }) }, label);
  body.replaceChildren(h('div', { class: 'row' }, h('h2', null, `${fmtDate(`${day}T09:00:00Z`, short)} – ${fmtDate(`${shift(6)}T09:00:00Z`, short)}`), h('div', { class: 'actions' }, nav(-7, t('الأسبوع السابق', 'Previous week')), day !== isoDay(Date.now()) && h('a', { class: 'btn btn-small btn-line', href: to('calendar') }, t('اليوم', 'Today')), nav(7, t('الأسبوع التالي', 'Next week')))),
    ...Array.from({ length: 7 }, (_, i) => { const d = shift(i), list = rows.filter((s) => isoDay(s.starts_at) === d); return h('section', { class: 'day' }, h('h3', null, fmtDate(`${d}T09:00:00Z`, { weekday: 'long', day: 'numeric', month: 'long' })), list.length ? h('div', null, list.map(departureRow)) : h('p', { class: 'muted' }, t('لا مواعيد', 'Nothing scheduled'))); }));
}

async function departure(body, id) {
  const s = await api(`/provider/departures/${encodeURIComponent(id)}`), again = () => departure(body, id), here = s.guests.filter((g) => g.checked_in_at).reduce((n, g) => n + g.participants, 0);
  body.replaceChildren(back(to('calendar', { from: isoDay(s.starts_at) }), t('المواعيد', 'Calendar')),
    h('div', { class: 'row' }, h('div', null, h('h2', null, pick(s, 'title')), h('p', { class: 'meta' }, h('span', null, when(s.starts_at)), h('span', null, pick(s, 'location')))), h('button', { class: 'btn btn-small btn-line', type: 'button', onclick: () => print() }, t('طباعة القائمة', 'Print the list'))),
    h('dl', { class: 'kpis' }, [[t('محجوز', 'Booked'), `${num(s.booked)} / ${num(s.capacity)}`], [t('وصل', 'Arrived'), num(here)], [t('لم يصل بعد', 'Still to arrive'), num(s.booked - here)]].map(([k, x]) => h('div', null, h('dt', null, k), h('dd', { dir: 'ltr' }, x)))),
    s.guests.length ? h('div', null, s.guests.map((g) => h('article', { class: 'guest' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, name(g)[0]), h('div', null, h('h3', { dir: 'auto' }, h('a', { href: to('bookings', { id: g.id }) }, name(g))), h('p', { class: 'tags' }, people(g.participants), badge(STATUS, g.status), g.payment_status && badge(PAY, g.payment_status), arrived(g), g.has_notes && h('span', { class: 'status warn' }, t('طلب خاص', 'Request')), h('small', { class: 'muted', dir: 'ltr' }, g.reference))), h('div', { class: 'actions' }, confirmButton(g, again), arrivalButton(g, again, s.starts_at))))) : empty(t('لم يحجز أحد هذا الموعد بعد.', 'Nobody has booked this time yet.')),
    h('p', { class: 'note' }, t('تسجيل الوصول يفتح قبل الموعد بست ساعات، ويغلق بعده بيوم.', 'Check-in opens six hours before the start and closes a day after.')));
}

const ACTIONS = { 'host.view_guest': ['فتح بيانات زبون', 'Opened a guest’s details'], 'host.view_departure': ['فتح قائمة موعد', 'Opened a guest list'], 'host.check_in': ['سجّل وصول زبون', 'Checked a guest in'], 'host.check_in_undo': ['تراجع عن تسجيل وصول', 'Undid a check-in'], 'booking.confirmed': ['أكّد حجزاً', 'Confirmed a booking'], 'booking.completed': ['أنهى حجزاً', 'Completed a booking'], 'booking.cancel': ['ألغى حجزاً', 'Cancelled a booking'], 'booking.create': ['حجز تجربة', 'Booked an experience'], 'experience.submit': ['أرسل تجربة للمراجعة', 'Sent an experience for review'], 'experience.archive': ['أرشف تجربة', 'Archived an experience'], 'mfa.on': ['فعّل التحقق بخطوتين', 'Turned on two-step verification'], 'mfa.off': ['أوقف التحقق بخطوتين', 'Turned off two-step verification'] };
export async function security(body, session) {
  const rows = await api('/provider/activity');
  body.replaceChildren(securityCard(session),
    h('section', { class: 'panel stack' }, h('h2', null, t('كيف نحمي زبائنك', 'How your customers are protected')), h('ul', { class: 'ticks' }, [t('لا يرى حجوزاتك مزوّد آخر.', 'No other host can see your bookings.'), t('رقم الهاتف لا يظهر في القوائم، بل داخل الحجز فقط، ويختفي بعد 7 أيام من التجربة أو عند الإلغاء.', 'Phone numbers never appear in lists, only inside a booking. They disappear 7 days after the experience or on cancellation.'), t('تخرج من حسابك تلقائياً بعد 30 دقيقة دون استخدام.', 'You are signed out after 30 minutes without use.')].map((x) => h('li', null, icon('check'), h('span', null, x)))), h('p', null, h('a', { href: link('/profile') }, t('تغيير كلمة المرور', 'Change your password')))),
    h('section', { class: 'panel stack' }, h('h2', null, t('آخر ما جرى من حسابك', 'Recent activity on your account')), h('p', { class: 'note' }, t('إذا رأيت شيئاً لم تفعله، غيّر كلمة مرورك فوراً: يخرج الجميع من حسابك.', 'If you see something you did not do, change your password now. Everyone else is signed out.')),
      rows.length ? h('div', { class: 'table-wrap' }, h('table', null, h('tbody', null, rows.map((r) => h('tr', null, h('td', null, ACTIONS[r.action] ? t(...ACTIONS[r.action]) : r.action), h('td', { dir: 'ltr' }, r.reference ?? ''), h('td', null, fmtDate(r.at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))))))) : h('p', { class: 'muted' }, t('لا شيء بعد.', 'Nothing yet.'))));
  $('h2', body)?.focus?.();
}
