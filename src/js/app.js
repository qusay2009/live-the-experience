import { $, $$, api, fmtDate, getSession, h, icon, lang, link, loginUrl, pick, setRates, signOut, store, t } from './lib/core.js';

// Page code loads on demand: each page downloads only its own module.
const PAGES = {
  home: () => import('./pages/home.js'), experiences: () => import('./pages/experiences.js'), experience: () => import('./pages/experience.js'),
  checkout: () => import('./pages/checkout.js'), live: () => import('./pages/live.js'),
  reef: () => import('./pages/reef.js'), initiatives: () => import('./pages/initiatives.js'), auth: () => import('./pages/auth.js'), contact: () => import('./pages/contact.js'),
  profile: () => import('./pages/profile.js'), bookings: () => import('./pages/bookings.js'), favorites: () => import('./pages/favorites.js'),
  provider: () => import('./pages/provider.js'), admin: () => import('./pages/admin.js'),
};
const page = document.body.dataset.page;

// ---------- monitoring: errors and two speed numbers, without personal data
let sent = 0;
const report = (body) => { if (sent++ < 5) fetch('/api/telemetry', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-LTE-Request': '1' }, body: JSON.stringify({ page: location.pathname, ...body }) }).catch(() => {}); };
addEventListener('error', (e) => { if (e.message) report({ kind: 'error', message: e.message.slice(0, 280) }); });
addEventListener('unhandledrejection', (e) => report({ kind: 'error', message: String(e.reason?.message ?? e.reason).slice(0, 280) }));
let lcp = 0, cls = 0;
try {
  new PerformanceObserver((l) => { lcp = l.getEntries().at(-1).startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => l.getEntries().forEach((x) => { if (!x.hadRecentInput) cls += x.value; })).observe({ type: 'layout-shift', buffered: true });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && lcp && Math.random() < 0.1) report({ kind: 'vitals', lcp: Math.round(lcp), cls: Math.round(cls * 1000) / 1000 }); }, { once: true });
} catch { /* older browser */ }

// ---------- header
const nav = $('#nav'), burger = $('#burger');
const setMenu = (open) => { nav.classList.toggle('open', open); burger.setAttribute('aria-expanded', String(open)); };
burger.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { setMenu(false); $$('.menu-panel').forEach((m) => { m.hidden = true; }); } });
$$('#nav-links a').forEach((a) => { if (location.pathname.startsWith(new URL(a.href).pathname)) a.setAttribute('aria-current', 'page'); });
const onScroll = () => nav.classList.toggle('solid', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();
$('#theme').addEventListener('click', () => {
  const root = document.documentElement, dark = root.dataset.theme !== 'dark';
  if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme;
  store.set('theme', dark ? 'dark' : 'light');
  dispatchEvent(new Event('themechange'));
});
$('.lang').addEventListener('click', (e) => { e.currentTarget.search = location.search; e.currentTarget.hash = location.hash; });

const NOTES = {
  booking_confirmed: ['تأكد حجزك', 'Booking confirmed'], booking_pending: ['حجزك بانتظار تأكيد المزوّد', 'Your booking is waiting for the host'], booking_completed: ['اكتملت تجربتك. شاركنا تقييمك', 'Your experience is complete. Tell us how it went'], booking_cancelled: ['أُلغي الحجز', 'Booking cancelled'],
  provider_new_booking: ['حجز جديد', 'New booking'], provider_booking_cancelled: ['ألغى الزائر حجزه', 'A guest cancelled'], provider_approved: ['تمت الموافقة على حسابك كمزوّد خدمة', 'Your host account is approved'], provider_rejected: ['لم تتم الموافقة على طلبك', 'Your host request was not approved'], provider_suspended: ['أُوقف حسابك كمزوّد خدمة', 'Your host account was suspended'],
  experience_published: ['نُشرت تجربتك', 'Your experience is live'], experience_rejected: ['تحتاج تجربتك إلى تعديل', 'Your experience needs changes'], experience_archived: ['أُزيلت تجربتك من العرض', 'Your experience was taken down'],
  reef_report_new: ['وصل بلاغك', 'We have your report'], reef_report_reviewing: ['بلاغك عن المرجان قيد المتابعة', 'We are looking into your reef report'], reef_report_resolved: ['عولج بلاغك عن المرجان. شكراً لك', 'Your reef report was resolved. Thank you'], reef_report_dismissed: ['أُغلق بلاغك عن المرجان', 'Your reef report was closed'],
};
function menu(button, panel) {
  const box = h('div', { class: 'menu' }, button, panel);
  panel.hidden = true; button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => { const open = panel.hidden; $$('.menu-panel').forEach((m) => { m.hidden = true; }); panel.hidden = !open; button.setAttribute('aria-expanded', String(open)); });
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); } });
  return box;
}
getSession().then(({ user, unread }) => {
  const box = $('#account');
  if (!user) { $('a', box).href = page === 'auth' ? link('/login') : loginUrl(); return; }
  const face = user.avatar_path ? h('img', { class: 'avatar', src: `/api/media/avatars/${user.avatar_path}`, alt: '' }) : h('span', { class: 'avatar', 'aria-hidden': 'true' }, user.full_name.trim()[0]);
  const list = h('div', { class: 'menu-panel' });
  const bell = h('button', { class: 'icon-btn bell', type: 'button', 'aria-label': t('الإشعارات', 'Notifications'), 'data-n': unread > 0 ? (unread > 9 ? '9+' : unread) : null, onclick: async () => {
    if (list.childElementCount) return;
    const items = await api('/notifications').catch(() => []);
    list.append(...(items.length ? items.map((n) => h(/^provider_(new|booking)/.test(n.type) && /^LTE-\w+$/.test(n.data.reference ?? '') ? 'a' : 'div', { class: `note-item${n.read_at ? '' : ' new'}`, href: /^provider_(new|booking)/.test(n.type) && `${link('/provider/bookings')}?ref=${encodeURIComponent(n.data.reference)}` }, t(...(NOTES[n.type] ?? ['تحديث على حسابك', 'Account update'])), n.data.title_ar && `: ${pick(n.data, 'title')}`, n.data.note && ` (${n.data.note})`, h('div', { class: 'note' }, fmtDate(n.created_at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })))) : [h('div', { class: 'note-item' }, t('لا إشعارات بعد.', 'No notifications yet.'))]));
    if (unread) { api('/notifications/read', { method: 'POST', body: {} }).catch(() => {}); bell.removeAttribute('data-n'); }
  } }, icon('bell'));
  const links = h('div', { class: 'menu-panel' },
    h('a', { href: link('/profile') }, t('حسابي', 'My account')), h('a', { href: link('/bookings') }, t('حجوزاتي', 'My bookings')), h('a', { href: link('/favorites') }, t('المفضلة', 'Favourites')),
    user.role !== 'admin' && h('a', { href: link('/provider') }, user.role === 'provider' ? t('لوحة المزوّد', 'Host dashboard') : t('انضم كمزوّد', 'Become a host')),
    user.role === 'admin' && h('a', { href: link('/admin') }, t('لوحة الإدارة', 'Administration')),
    h('button', { type: 'button', onclick: signOut }, t('تسجيل الخروج', 'Sign out')));
  box.replaceChildren(menu(bell, list), menu(h('button', { class: 'icon-btn', type: 'button', 'aria-label': t(`قائمة حساب ${user.full_name}`, `Account menu for ${user.full_name}`) }, face), links));
});

// ---------- currency and contact links
const config = api('/config').then((c) => {
  setRates(c.rates);
  const sel = $('#currency');
  sel.append(...c.rates.map((r) => h('option', { value: r.code }, r.code)));
  sel.value = store.get('currency') ?? 'JOD';
  if (!sel.value) sel.value = 'JOD';
  sel.addEventListener('change', () => { store.set('currency', sel.value); location.reload(); });
  const k = c.settings.contact ?? {}, soc = $('#social');
  const items = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['x', 'X'], ['youtube', 'YouTube']].filter(([key]) => /^https:\/\//.test(k[key] ?? ''));
  if (items.length) { soc.hidden = false; soc.append(...items.map(([key, name]) => h('a', { href: k[key], target: '_blank', rel: 'noopener' }, name))); }
  return c;
}).catch(() => ({ rates: [], settings: {} }));

// ---------- scroll reveal and counters
const seen = new IntersectionObserver((list) => list.forEach((x) => {
  if (!x.isIntersecting) return;
  seen.unobserve(x.target);
  x.target.classList.add('in');
  if (x.target.dataset.count) countUp(x.target);
}), { threshold: 0.2 });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function countUp(el) {
  const end = Number(el.dataset.count), start = performance.now();
  if (calm) return;
  const step = (now) => { const k = Math.min((now - start) / 1400, 1); el.textContent = Math.round(end * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
$$('.reveal, [data-count]').forEach((el) => seen.observe(el));

PAGES[page]?.().then((m) => m.default({ config, calm, lang })).catch((e) => report({ kind: 'error', message: `page ${page}: ${e.message}` }));
