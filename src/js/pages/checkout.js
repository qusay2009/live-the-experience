// Booking as a purchase: your choice, your details, payment, confirmation. The order summary stays in view all the way.
// Address: /checkout?e=<experience>&slot=<time>&n=<people>. After booking it becomes /checkout?done=<booking>, which can be reopened.
import { $, act, api, explain, failed, fieldError, clearErrors, duration, fmtDate, fmtTime, getSession, h, icon, jod, lang, link, people, pick, price, t } from '../lib/core.js';
import { picture, demo, rating } from '../lib/cards.js';
import { ticket } from '../lib/ticket.js';
import { guideBox } from '../lib/guide.js';

const q = new URLSearchParams(location.search), root = $('#checkout');
const when = (d) => `${fmtDate(d)}${t('، ', ', ')}${fmtTime(d)}`;
const STEPS = [['اختيارك', 'Your choice'], ['بياناتك', 'Your details'], ['الدفع', 'Payment'], ['التأكيد', 'Confirmation']];
const progress = (at) => h('ol', { class: 'progress', 'aria-label': t('خطوات الحجز', 'Booking steps') }, STEPS.map((x, i) => h('li', { class: i < at ? 'past' : '', 'aria-current': i === at ? 'step' : null }, h('i', { 'aria-hidden': 'true' }, i < at ? icon('check') : i + 1), h('span', null, t(...x)))));
const part = (title, ...body) => h('section', { class: 'co-part' }, title && h('h2', null, title), body);
const rows = (items) => h('dl', { class: 'co-rows' }, items.filter(Boolean).map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x))));
const wide = matchMedia('(min-width: 1001px)'); // beside the form on a computer, one line that opens on a phone
wide.addEventListener('change', () => { const d = $('.co-side'); if (d) d.open = wide.matches; });
const screen = (at, main, side) => { root.removeAttribute('aria-busy'); root.replaceChildren(progress(at), side ? h('div', { class: 'co-grid' }, h('div', { class: 'co-main' }, main), h('details', { class: 'co-side', open: wide.matches }, side)) : h('div', { class: 'co-done' }, main)); };
const stop = (title, text, slug) => screen(0, part(title, h('p', null, text), h('a', { class: 'btn btn-coral', href: link(slug ? `/experiences/${slug}?book=1#book` : '/experiences') }, slug ? t('اختر موعداً آخر', 'Pick another time') : t('تصفّح التجارب', 'Browse experiences'))));

export default async function checkout({ config }) {
  const { settings = {} } = await config;
  if (q.get('done')) { reopen(q.get('done')); return; }
  const slug = q.get('e') ?? '', n = Number(q.get('n'));
  if (!/^[a-z0-9-]{1,120}$/.test(slug) || !Number.isInteger(n) || n < 1) { stop(t('لم تختر تجربة بعد', 'Nothing chosen yet'), t('اختر تجربة وموعداً، ثم تكمل الحجز من هنا.', 'Choose an experience and a time, then finish booking here.')); return; }
  let e, slot, s;
  const load = async () => {
    try {
      const [exp, slots, session] = await Promise.all([api(`/experiences/${slug}`), api(`/experiences/${slug}/slots`), getSession()]);
      e = exp; s = session; slot = slots.find((x) => x.id === q.get('slot'));
    } catch (err) { root.replaceChildren(failed(err, err.status === 404 ? undefined : load)); return; }
    if (!slot || slot.seats_left < n || n < e.min_people || n > e.max_people) { stop(t('هذا الموعد لم يعد متاحاً', 'This time is no longer available'), t('امتلأت مقاعده أو أُغلق. لم يُحجز شيء.', 'Its seats were taken or it was closed. Nothing was booked.'), slug); return; }
    start();
  };

  // ---------- steps two and three share what the visitor typed, so going back loses nothing
  const data = { name: '', forOther: false, phone: '', notes: '', pledge: false, pay: 'now' };
  const key = crypto.randomUUID(); // the same key on every retry: one click, one booking
  let sum, free, cancelBy, canCancel, bought = false;
  function start() {
    sum = Math.round(e.price_jod * n * 100) / 100; free = sum === 0;
    cancelBy = new Date(slot.starts_at) - (settings.cancel_window_hours ?? 24) * 36e5; canCancel = cancelBy > Date.now();
    data.name = s.user?.full_name ?? '';
    history.replaceState({ step: 1 }, '');
    addEventListener('popstate', (ev) => { if (bought) location.replace(link('/bookings')); else if (ev.state?.step) show(ev.state.step); });
    show(1);
  }
  function show(step) { step === 2 ? payment() : details(); scrollTo({ top: 0 }); }
  const go = (step) => { history.pushState({ step }, ''); show(step); $('.co-main h2')?.setAttribute('tabindex', '-1'); $('.co-main h2')?.focus({ preventScroll: true }); };

  const cancelText = () => (canCancel ? t(`إلغاء مجاني حتى ${when(cancelBy)}`, `Free cancellation until ${when(cancelBy)}`) : t('انتهت مدة الإلغاء المجاني لهذا الموعد', 'The free cancellation period for this time has passed'));
  function summary() {
    const p = price(sum);
    return [
      h('summary', null, h('span', null, h('b', null, pick(e, 'title')), h('small', null, `${fmtDate(slot.starts_at, { day: 'numeric', month: 'long' })}${t('، ', ', ')}${fmtTime(slot.starts_at)} · ${people(n)}`)), h('b', null, p.main)),
      h('div', { class: 'co-card' }, h('div', { class: 'co-exp' }, picture(e.images[0], e.activity, { alt: '', sizes: '110px' }), h('div', null, e.is_demo && demo(), h('h3', null, pick(e, 'title')), h('p', { class: 'meta' }, rating(e), h('span', null, icon('pin'), pick(e, 'location')))))),
      h('div', { class: 'co-card' }, h('h3', null, t('تفاصيل حجزك', 'Your booking details')), rows([[t('اليوم', 'Day'), fmtDate(slot.starts_at)], [t('الساعة', 'Time'), t(`${fmtTime(slot.starts_at)} إلى ${fmtTime(+new Date(slot.starts_at) + e.duration_min * 6e4)}`, `${fmtTime(slot.starts_at)} to ${fmtTime(+new Date(slot.starts_at) + e.duration_min * 6e4)}`)], [t('المدة', 'Length'), duration(e.duration_min)], [t('الأشخاص', 'People'), people(n)], [t('المزوّد', 'Host'), e.provider.business_name]]),
        h('a', { href: link(`/experiences/${slug}?book=1#book`) }, t('تغيير اختيارك', 'Change your selection'))),
      h('div', { class: 'co-card' }, h('h3', null, t('ملخص السعر', 'Price summary')), !free && rows([[`${jod(e.price_jod)} × ${people(n)}`, jod(sum)]]),
        h('div', { class: 'co-total' }, h('span', null, t('المجموع', 'Total')), h('b', null, p.main)), p.extra && h('p', { class: 'note' }, t(`${p.extra} تقريباً. الدفع بالدينار الأردني.`, `About ${p.extra.replace('≈ ', '')}. You pay in Jordanian dinars.`)), h('p', { class: canCancel ? 'good' : 'note' }, cancelText())),
    ];
  }

  function details() {
    if (!s.user) {
      const next = `?next=${encodeURIComponent(location.pathname + location.search)}`;
      screen(1, part(t('سجّل الدخول لتكمل الحجز', 'Sign in to finish booking'), h('p', null, t('نحفظ حجزك وتذكرتك في حسابك. اختيارك محفوظ وستعود إلى هنا مباشرة.', 'Your booking and ticket are kept in your account. Your choice is saved and you come straight back here.')), h('div', { class: 'actions start' }, h('a', { class: 'btn btn-coral', href: link('/login') + next }, t('تسجيل الدخول', 'Sign in')), h('a', { class: 'btn btn-line', href: link('/register') + next }, t('إنشاء حساب', 'Create account')))), summary());
      return;
    }
    const own = (k) => (e[`${k}_${lang}`]?.length ? e[`${k}_${lang}`] : e[`${k}_ar`] ?? []), includes = own('includes'), bring = own('bring');
    const guest = h('label', { hidden: !data.forOther }, t('اسم الضيف الرئيسي', 'Lead guest’s name'), h('input', { name: 'guest', maxlength: 80, value: data.guest ?? '', autocomplete: 'off' }));
    const who = (value, label) => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'who', value, checked: (value === 'other') === data.forOther, onchange: () => { data.forOther = value === 'other'; guest.hidden = !data.forOther; } }), h('span', null, label));
    const form = h('form', { class: 'form', novalidate: true },
      guideBox(e, t('قبل أن تحجز، اعرف هذه', 'Before you book, know this')),
      part(t('أدخل بياناتك', 'Enter your details'),
        h('div', { class: 'co-account' }, icon('user'), h('div', null, h('b', null, s.user.full_name), h('span', { dir: 'ltr' }, s.user.email ?? ''))),
        h('fieldset', { class: 'co-who' }, h('legend', null, t('لمن هذا الحجز؟', 'Who is this booking for?')), who('me', t('أنا من سيشارك', 'I am taking part')), who('other', t('أحجز لشخص آخر', 'I am booking for someone else'))), guest,
        h('label', null, t('رقم الهاتف (اختياري)', 'Phone number (optional)'), h('input', { name: 'phone', type: 'tel', dir: 'ltr', autocomplete: 'tel', maxlength: 20, pattern: '\\+?[0-9 \\(\\)\\-]{7,20}', value: data.phone }), h('small', { class: 'note' }, t('ليصل إليك المزوّد إذا تغيّر حال البحر أو نقطة اللقاء.', 'So the host can reach you if the sea or the meeting point changes.')))),
      part(t('طلبات خاصة', 'Special requests'), h('label', null, t('اكتبها للمزوّد (اختياري)', 'Write to the host (optional)'), h('textarea', { name: 'notes', rows: 3, maxlength: 400, value: data.notes }), h('small', { class: 'note' }, t('الطلبات غير مضمونة، ويحاول المزوّد تلبيتها.', 'Requests are not guaranteed, but the host will do their best.')))),
      (includes.length > 0 || bring.length > 0) && part(t('معلومات تهمك', 'Good to know'), h('div', { class: 'grid-2' }, [[t('السعر يشمل', 'The price covers'), includes], [t('أحضر معك', 'Bring with you'), bring]].filter(([, x]) => x.length).map(([k, x]) => h('div', null, h('h3', null, k), h('ul', { class: 'ticks' }, x.map((y) => h('li', null, icon('check'), h('span', null, y)))))))),
      e.is_marine && h('label', { class: 'check reef-box' }, h('input', { type: 'checkbox', name: 'reef_pledge', required: true, checked: data.pledge }), h('span', null, t('ميثاق المرجان: قرأت التعليمات. لن ألمس المرجان أو أقف عليه، ولن أجمع كائناً أو أطعم سمكة أو أترك مخلفات.', 'My reef promise: I have read the instructions. I will not touch or stand on coral, collect anything, feed fish or leave litter.'))),
      h('div', { class: 'co-next' }, h('button', { class: 'btn btn-coral', type: 'submit' }, free ? t('التالي: مراجعة وتأكيد', 'Next: review and confirm') : t('التالي: الدفع', 'Next: payment'))));
    const keep = () => { const x = form.elements; Object.assign(data, { guest: x.guest.value.trim(), phone: x.phone.value.trim(), notes: x.notes.value.trim(), pledge: x.reef_pledge?.checked ?? false }); };
    form.addEventListener('input', keep);
    form.addEventListener('submit', (ev) => {
      ev.preventDefault(); keep(); clearErrors(form);
      const bad = [data.forOther && !data.guest && ['guest', 'required'], !form.elements.phone.validity.valid && ['phone', 'invalid'], e.is_marine && !data.pledge && ['reef_pledge', 'required']].filter(Boolean);
      bad.forEach((x) => fieldError(form, ...x));
      if (bad.length) form.elements[bad[0][0]].focus(); else go(2);
    });
    screen(1, form, summary());
  }

  function payment() {
    const demoPay = !free && settings.payment_mode === 'demo';
    if (!demoPay) data.pay = 'later';
    const button = h('button', { class: 'btn btn-coral btn-pay', type: 'button' }), error = h('p', { class: 'form-error', role: 'alert' });
    const card = h('div', { class: 'co-demo' }, h('p', null, h('span', { class: 'demo' }, 'Demo'), ' ', t('هذه خانات بوابة الدفع كما ستظهر لاحقاً. مقفلة الآن: لا نطلب بطاقة ولا يُخصم أي مبلغ.', 'These are the payment fields as they will look later. They are locked now: no card is asked for and nothing is charged.')),
      h('div', { class: 'co-fields', 'aria-hidden': 'true' }, [[t('رقم البطاقة', 'Card number'), '•••• •••• •••• DEMO', 'wide'], [t('تاريخ الانتهاء', 'Expiry'), 'MM / YY'], [t('رمز الأمان', 'Security code'), '•••']].map(([k, x, c]) => h('div', { class: c }, h('span', null, k), h('b', { dir: 'ltr' }, x)))));
    const label = () => { button.textContent = free ? t('تأكيد الحجز', 'Confirm booking') : data.pay === 'now' ? t(`ادفع ${jod(sum)} وأكّد (تجريبي)`, `Pay ${jod(sum)} and book (demo)`) : t('أكّد الحجز وادفع لاحقاً', 'Book now, pay later'); card.hidden = data.pay !== 'now'; };
    const choice = (value, title, text) => h('label', { class: 'co-choice' }, h('input', { type: 'radio', name: 'pay', value, checked: data.pay === value, onchange: () => { data.pay = value; label(); } }), h('span', null, h('b', null, title), h('small', null, text)));
    button.addEventListener('click', async () => {
      error.textContent = ''; button.disabled = true; button.setAttribute('aria-busy', 'true');
      const notes = [data.forOther && t(`اسم الضيف: ${data.guest}`, `Guest: ${data.guest}`), data.notes].filter(Boolean).join('\n');
      try {
        const b = await api('/bookings', { method: 'POST', body: { slot_id: slot.id, participants: n, expected_total: sum, key, notes, phone: data.phone, reef_pledge: data.pledge } });
        let paid = false, payError;
        if (demoPay && data.pay === 'now') try { await api(`/bookings/${b.id}/pay-demo`, { method: 'POST', body: {} }); paid = true; } catch (err) { payError = explain(err); }
        bought = true;
        history.replaceState({}, '', `${location.pathname}?done=${b.id}`); // Back must not offer the same purchase again
        done({ ...b, starts_at: slot.starts_at, participants: n }, e, { paid, payError, settings }); scrollTo({ top: 0 });
      } catch (err) { error.textContent = explain(err); button.disabled = false; button.removeAttribute('aria-busy'); }
    });
    label();
    screen(2, [
      !free && part(t('متى تريد أن تدفع؟', 'When would you like to pay?'), h('div', { class: 'co-choices' }, demoPay && choice('now', t('ادفع الآن', 'Pay now'), t('يكتمل حجزك وتصلك التذكرة مدفوعة', 'Your booking is complete and the ticket is marked paid')), choice('later', t('ادفع لاحقاً', 'Pay later'), t('نحجز مقاعدك الآن وتدفع من «حجوزاتي» قبل الموعد', 'We hold your seats and you pay from “My bookings” before the day'))), card),
      part(t('راجع قبل التأكيد', 'Check before you confirm'), rows([[t('الاسم', 'Name'), data.forOther ? data.guest : s.user.full_name], data.phone && [t('الهاتف', 'Phone'), h('span', { dir: 'ltr' }, data.phone)], data.notes && [t('طلباتك', 'Requests'), data.notes], [t('الموعد', 'When'), when(slot.starts_at)], [t('الأشخاص', 'People'), people(n)]]), h('button', { class: 'link', type: 'button', onclick: () => history.back() }, t('تعديل البيانات', 'Edit details'))),
      part(t('سياسة الإلغاء', 'Cancellation policy'), h('p', { class: canCancel ? 'good' : '' }, cancelText()), h('p', { class: 'note' }, canCancel ? t('تلغي بنفسك من «حجوزاتي» دون تواصل مع أحد.', 'Cancel it yourself from “My bookings”. No need to contact anyone.') : t('إذا اضطررت للإلغاء فتواصل معنا.', 'If you need to cancel, contact us.'))),
      h('div', { class: 'co-next' }, error, button, h('p', { class: 'note' }, t('بالتأكيد أنت توافق على ', 'By confirming you agree to the '), h('a', { href: link('/terms'), target: '_blank' }, t('شروط الاستخدام', 'terms of use')), '. ', e.instant_confirm ? t('التأكيد فوري.', 'Confirmation is instant.') : t('يراجع المزوّد الطلب ثم يؤكده.', 'The host reviews the request, then confirms it.')))], summary());
  }
  load();
}

// ---------- step four
function done(b, e, { paid, payError, settings }) {
  const sum = Number(b.total_jod), ok = b.status !== 'pending', later = sum > 0 && !paid;
  const payLater = later && settings.payment_mode === 'demo' && h('button', { class: 'btn btn-line', type: 'button', onclick: (ev) => act(ev.currentTarget, async () => { await api(`/bookings/${b.id}/pay-demo`, { method: 'POST', body: {} }); done(b, e, { paid: true, settings }); }) }, t(`ادفع ${jod(sum)} الآن (تجريبي)`, `Pay ${jod(sum)} now (demo)`));
  screen(4, [
    h('header', { class: 'co-head' }, h('i', { class: ok ? '' : 'wait', 'aria-hidden': 'true' }, icon(ok ? 'check' : 'clock')), h('div', null, h('h2', null, ok ? t('تم تأكيد حجزك', 'Your booking is confirmed') : t('وصل طلبك إلى المزوّد', 'Your request reached the host')), h('p', null, ok ? t('مقاعدك محجوزة، وهذه تذكرتك. تجدها أيضاً في «حجوزاتي».', 'Your seats are saved and this is your ticket. It is also in “My bookings”.') : t('مقاعدك محجوزة إلى أن يرد المزوّد، وسنعلمك في إشعاراتك.', 'Your seats are held until the host replies. We will notify you.')))),
    payError && h('p', { class: 'form-error', role: 'alert' }, t(`حُجزت مقاعدك لكن الدفع لم يكتمل: ${payError}`, `Your seats are booked, but the payment did not go through: ${payError}`)),
    ticket(b, e, sum > 0 && (paid ? t('مدفوع (تجريبي)', 'Paid (demo)') : t('غير مدفوع بعد', 'Not paid yet'))),
    e.is_demo && h('p', { class: 'note' }, t('حجز تجريبي على تجربة Demo.', 'This is a test booking on a Demo listing.')),
    h('div', { class: 'actions start' }, payLater, h('a', { class: 'btn btn-coral', href: link('/bookings') }, t('عرض حجوزاتي', 'See my bookings')), h('a', { class: 'btn btn-line', href: link('/experiences') }, t('تجارب أخرى', 'More experiences')))]);
}
async function reopen(id) {
  const [r, c] = await Promise.all([api('/bookings?tab=upcoming').catch(() => null), api('/config').catch(() => ({}))]);
  const b = r?.items.find((x) => x.id === id);
  if (!b) { location.replace(link('/bookings')); return; }
  done(b, b.experience, { paid: ['paid', 'demo_paid'].includes(b.payment?.status), settings: c.settings ?? {} });
}
