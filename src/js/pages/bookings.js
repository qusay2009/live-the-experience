import { $, api, act, confirmBox, empty, failed, fmtDate, fmtTime, h, jod, link, modal, onForm, people, pick, requireUser, t, toast } from '../lib/core.js';
import { picture } from '../lib/cards.js';
import { payStep, ticket } from '../lib/ticket.js';

export const STATUS = { pending: ['بانتظار التأكيد', 'Awaiting confirmation', 'warn'], confirmed: ['مؤكد', 'Confirmed', 'ok'], completed: ['مكتمل', 'Completed', ''], cancelled: ['ملغى', 'Cancelled', 'bad'] };
export const PAY = { unpaid: ['غير مدفوع', 'Unpaid', 'warn'], demo_paid: ['مدفوع (تجريبي)', 'Paid (demo)', 'ok'], paid: ['مدفوع', 'Paid', 'ok'], failed: ['فشل الدفع', 'Payment failed', 'bad'], refunded: ['مُعاد', 'Refunded', ''] };
export const badge = (map, k) => h('span', { class: `status ${map[k]?.[2] ?? ''}` }, map[k] ? t(map[k][0], map[k][1]) : k);
export const tabs = (items, current, onPick) => h('div', { class: 'tabs', role: 'tablist' }, items.map(([k, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === current), onclick: () => onPick(k) }, label)));
export const pager = (r, go) => (r.page > 1 || r.more || r.total > r.page * r.size) && h('div', { class: 'pager' }, r.page > 1 && h('button', { type: 'button', onclick: () => go(r.page - 1) }, t('السابق', 'Previous')), (r.more || r.total > r.page * r.size) && h('button', { type: 'button', onclick: () => go(r.page + 1) }, t('التالي', 'Next')));

export default async function bookings({ config }) {
  await requireUser();
  const app = $('#app'), { settings } = await config, hours = settings.cancel_window_hours ?? 24;
  const load = async (tab = 'upcoming', page = 1) => {
    const bar = tabs([['upcoming', t('القادمة', 'Upcoming')], ['completed', t('المكتملة', 'Completed')], ['cancelled', t('الملغاة', 'Cancelled')]], tab, (k) => load(k));
    app.replaceChildren(bar, h('div', { class: 'skeleton sk-block' }));
    let r;
    try { r = await api(`/bookings?tab=${tab}&page=${page}`); } catch (e) { app.replaceChildren(bar, failed(e, () => load(tab, page))); return; }
    app.removeAttribute('aria-busy');
    const none = { upcoming: t('لا حجوزات قادمة.', 'No upcoming bookings.'), completed: t('لم تكمل أي تجربة بعد.', 'No completed experiences yet.'), cancelled: t('لا حجوزات ملغاة.', 'No cancelled bookings.') }[tab];
    app.replaceChildren(bar, ...(tab === 'upcoming' && r.items.length ? [h('p', { class: 'note' }, t(`الإلغاء متاح حتى ${hours} ساعة قبل الموعد.`, `You can cancel up to ${hours} hours before the start.`))] : []),
      ...(r.items.length ? r.items.map((b) => row(b, () => load(tab, page))) : [empty(none, tab === 'upcoming' && h('a', { class: 'btn btn-coral', href: link('/experiences') }, t('اختر تجربة', 'Find an experience')))]), pager(r, (p) => load(tab, p)) || '');
  };
  function row(b, reload) {
    const e = b.experience, active = ['pending', 'confirmed'].includes(b.status) && new Date(b.starts_at) > Date.now(), canCancel = active && new Date(b.starts_at) - Date.now() > hours * 36e5;
    return h('article', { class: 'booking' }, picture(e.images.find((i) => i.status === 'approved'), 'custom', { alt: '', sizes: '150px' }),
      h('div', null, h('h3', null, h('a', { href: link(`/experiences/${e.slug}`) }, pick(e, 'title'))), h('p', { class: 'meta' }, h('span', null, `${fmtDate(b.starts_at)}${t('، ', ', ')}${fmtTime(b.starts_at)}`), h('span', null, people(b.participants)), h('span', null, h('b', null, Number(b.total_jod) ? jod(b.total_jod) : t('مجاني', 'Free')))), h('p', null, badge(STATUS, b.status), ' ', Number(b.total_jod) > 0 && b.payment && badge(PAY, b.payment.status), ' ', h('small', { class: 'muted', dir: 'ltr' }, b.reference)), b.notes && h('p', { class: 'note', dir: 'auto' }, b.notes)),
      h('div', { class: 'actions' },
        active && Number(b.total_jod) > 0 && b.payment?.status === 'unpaid' && settings.payment_mode === 'demo' && h('button', { class: 'btn btn-small', type: 'button', onclick: () => pay(b, reload) }, t('ادفع الآن', 'Pay now')),
        active && h('button', { class: 'btn btn-small btn-line', type: 'button', onclick: () => modal(b.status === 'pending' ? t('حجزك بانتظار التأكيد', 'Waiting for the host') : t('تذكرتك', 'Your ticket'), ticket(b, e, Number(b.total_jod) > 0 && t(...PAY[b.payment?.status ?? 'unpaid']))) }, t('التذكرة', 'Ticket')),
        canCancel && h('button', { class: 'btn btn-small btn-danger', type: 'button', onclick: async (ev) => { const btn = ev.currentTarget; if (await confirmBox(t('إلغاء الحجز؟', 'Cancel this booking?'), t(`سنحرر مقاعدك في «${pick(e, 'title')}».`, `Your seats on “${pick(e, 'title')}” will be released.`), t('نعم، ألغِ الحجز', 'Yes, cancel it'))) act(btn, async () => { await api(`/bookings/${b.id}/cancel`, { method: 'POST', body: {} }); reload(); }, t('أُلغي الحجز', 'Booking cancelled')); } }, t('إلغاء', 'Cancel')),
        b.status === 'completed' && !b.review?.id && !b.review?.length && h('button', { class: 'btn btn-small btn-coral', type: 'button', onclick: () => review(b, reload) }, t('قيّم التجربة', 'Write a review'))));
  }
  function pay(b, reload) {
    const d = modal(t('الدفع', 'Payment'), payStep(jod(b.total_jod), { onPay: (btn) => act(btn, async () => { await api(`/bookings/${b.id}/pay-demo`, { method: 'POST', body: {} }); d.close(); reload(); }, t('سُجّلت الدفعة التجريبية', 'Demo payment recorded')) }));
  }
  function review(b, reload) {
    const scale = (name, label) => h('label', null, label, h('select', { name, required: true }, h('option', { value: '' }, t('اختر', 'Choose')), [5, 4, 3, 2, 1].map((n) => h('option', { value: n }, t(`${n} من 5`, `${n} out of 5`)))));
    const form = h('form', { class: 'form', novalidate: true }, scale('rating', t('تقييمك للتجربة', 'Your rating')), b.experience.is_marine && scale('reef_rating', t('كم حافظ الطاقم على المرجان؟', 'How well did the crew protect the reef?')), h('label', null, t('تعليقك', 'Your comment'), h('textarea', { name: 'comment', rows: 4, maxlength: 1000 })), h('p', { class: 'form-error', role: 'alert' }), h('button', { class: 'btn btn-coral', type: 'submit' }, t('إرسال التقييم', 'Send review')));
    const d = modal(pick(b.experience, 'title'), form);
    onForm(form, async (x) => { await api('/reviews', { method: 'POST', body: { booking_id: b.id, rating: Number(x.rating), reef_rating: x.reef_rating, comment: x.comment } }); d.close(); toast(t('شكراً! يظهر تقييمك بعد المراجعة.', 'Thank you! Your review appears once it is checked.')); reload(); });
  }
  load();
}
