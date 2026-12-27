import qrcode from 'qrcode-generator';
import { fmtDate, fmtTime, h, icon, link, people, pick, t, toast } from './core.js';

const svg = (tag, attrs) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, x] of Object.entries(attrs)) el.setAttribute(k, x); return el; };
function qr(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  const box = svg('svg', { viewBox: `0 0 ${n + 4} ${n + 4}`, role: 'img', 'aria-label': t('رمز التذكرة', 'Ticket code'), 'shape-rendering': 'crispEdges' });
  box.append(svg('rect', { width: n + 4, height: n + 4, fill: '#fff' }), svg('path', { d, fill: '#03202e' }));
  return box;
}
const stamp = (d) => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, '');
const plain = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
export function calendarFile(b, e) {
  const title = pick(e, 'title');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Live the Experience//Booking//EN', 'BEGIN:VEVENT', `UID:${b.reference}@live-the-experience`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(b.starts_at)}`, `DTEND:${stamp(+new Date(b.starts_at) + e.duration_min * 6e4)}`,
    `SUMMARY:${plain(title)}`, `LOCATION:${plain(pick(e, 'location'))}`, `DESCRIPTION:${plain(t(`رقم الحجز ${b.reference}`, `Booking ${b.reference}`))}`, 'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', `DESCRIPTION:${plain(title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export async function share(title, url) {
  if (navigator.share) { try { await navigator.share({ title, url }); } catch { /* closed by the person */ } return; }
  try { await navigator.clipboard.writeText(url); toast(t('نُسخ الرابط', 'Link copied')); } catch { toast(url); }
}
// b: reference, starts_at, participants, status. e: title, location, duration_min and maybe lat/lng. The code opens the host's booking page.
export function ticket(b, e, paid) {
  const save = () => { const a = h('a', { href: URL.createObjectURL(new Blob([calendarFile(b, e)], { type: 'text/calendar' })), download: `${b.reference}.ics` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  return h('div', { class: 'ticket' },
    h('div', { class: 'ticket-main' }, h('p', { class: 'ticket-brand' }, t('تذكرة تجربة', 'Experience ticket')), h('h3', null, pick(e, 'title')),
      h('dl', null, [[t('اليوم', 'Day'), fmtDate(b.starts_at)], [t('الساعة', 'Time'), fmtTime(b.starts_at)], [t('العدد', 'Guests'), people(b.participants)], [t('المكان', 'Place'), pick(e, 'location')], [t('الدفع', 'Payment'), paid]].filter(([, x]) => x).map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x))))),
    h('div', { class: 'ticket-code' }, qr(`${location.origin}/provider?ref=${b.reference}`), h('b', { dir: 'ltr' }, b.reference), h('small', null, t('اعرضها للمزوّد عند الوصول', 'Show it to the host on arrival'))),
    h('div', { class: 'ticket-tools' }, h('button', { class: 'btn btn-small btn-line', type: 'button', onclick: save }, icon('calendar'), t('أضف إلى التقويم', 'Add to calendar')), h('button', { class: 'btn btn-small btn-line', type: 'button', onclick: () => print() }, t('طباعة أو حفظ PDF', 'Print or save as PDF')),
      e.lat && h('a', { class: 'btn btn-small btn-line', target: '_blank', rel: 'noopener', href: `https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lng}#map=15/${e.lat}/${e.lng}` }, icon('pin'), t('المنطقة على الخريطة', 'Area on the map'))));
}

// Pay now or later. Resolves true when paid. No card details are asked for: demo mode records the amount, nothing is charged.
export function payStep(amount, { onPay, onLater }) {
  const pay = h('button', { class: 'btn btn-coral btn-wide', type: 'button' }, t(`ادفع ${amount} (تجريبي)`, `Pay ${amount} (demo)`));
  pay.addEventListener('click', () => onPay(pay));
  return h('div', { class: 'pay' }, h('div', { class: 'pay-card', 'aria-hidden': 'true' }, h('span', { class: 'demo' }, 'Demo'), h('b', { dir: 'ltr' }, '•••• •••• •••• DEMO'), h('span', null, amount)),
    h('p', null, t('هذه خطوة الدفع كما ستظهر للزائر. وضع تجريبي: لا نطلب بطاقة ولا يُخصم أي مبلغ.', 'This is the payment step as guests will see it. Demo mode: no card is asked for and nothing is charged.')), pay,
    onLater && h('button', { class: 'btn btn-line btn-wide', type: 'button', onclick: onLater }, t('احجز الآن وادفع لاحقاً', 'Reserve now, pay later')),
    h('p', { class: 'note' }, t('بعد ربط بوابة دفع مرخصة ينتقل الزائر من هنا إلى صفحتها الآمنة.', 'Once a licensed gateway is connected, guests continue from here to its secure page.')));
}
export const steps = (at) => h('ol', { class: 'steps' }, [t('بياناتك', 'Details'), t('الدفع', 'Payment'), t('التذكرة', 'Ticket')].map((x, i) => h('li', { class: i < at ? 'past' : '', 'aria-current': i === at ? 'step' : null }, x)));

// Remember the last few listings on this device only.
const KEY = 'recent';
export const remember = (store, e) => { const old = recent(store).filter((x) => x.slug !== e.slug); store.set(KEY, JSON.stringify([{ slug: e.slug, title_ar: e.title_ar, title_en: e.title_en, activity: e.activity, image: e.images[0]?.asset_key ? { asset_key: e.images[0].asset_key } : null }, ...old].slice(0, 6))); };
export const recent = (store) => { try { return JSON.parse(store.get(KEY) ?? '[]').filter((x) => /^[a-z0-9-]+$/.test(x.slug)); } catch { return []; } };
export const recentUrl = (x) => link(`/experiences/${x.slug}`);
