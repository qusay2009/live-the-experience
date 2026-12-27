export const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
export const t = (ar, en) => (lang === 'en' ? en : ar);
export const pick = (o, key) => o?.[`${key}_${lang}`] || o?.[`${key}_ar`] || '';
export const link = (path) => (lang === 'en' ? `/en${path}` : path);
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, x) { try { localStorage.setItem(k, x); } catch { /* storage blocked: the choice lasts for this page only */ } },
};

// Builds DOM nodes. Text always becomes a text node, never HTML, so nothing a user typed can run as code.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, x] of Object.entries(props ?? {})) {
    if (x === undefined || x === null || x === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), x);
    else if (k === 'class') el.className = x;
    else if (k === 'value') continue; // set last: a <select> needs its options first
    else if (k === 'vars') for (const [n, y] of Object.entries(x)) el.style.setProperty(n, y);
    else el.setAttribute(k, x === true ? '' : x);
  }
  el.append(...children.flat(3).filter((c) => c !== undefined && c !== null && c !== false).map((c) => (c instanceof Node ? c : String(c))));
  if (props?.value !== undefined && props.value !== null) { if (tag === 'option') el.setAttribute('value', props.value); else el.value = props.value; }
  return el;
}
const SVG = 'http://www.w3.org/2000/svg';
export function icon(name) {
  const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
  s.setAttribute('class', `icon icon-${name}`); s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', `#i-${name}`); s.append(u);
  return s;
}

// ---------- API
export class ApiError extends Error { constructor(status, data) { super(data?.error ?? 'NETWORK'); this.status = status; this.data = data ?? {}; } }
export async function api(path, { method = 'GET', body } = {}) {
  const form = body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method, credentials: 'same-origin', body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      headers: { 'X-LTE-Request': '1', ...(body !== undefined && !form && { 'Content-Type': 'application/json' }) },
    });
  } catch { throw new ApiError(0, { error: 'NETWORK' }); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

const MESSAGES = {
  NETWORK: ['لا يوجد اتصال بالإنترنت. تحقق منه وحاول مجدداً.', 'No internet connection. Check it and try again.'],
  AUTH_REQUIRED: ['سجّل الدخول أولاً.', 'Please sign in first.'],
  INVALID_CREDENTIALS: ['البريد أو كلمة المرور غير صحيحة.', 'The email or password is not correct.'],
  EMAIL_NOT_CONFIRMED: ['فعّل حسابك من الرابط الذي أرسلناه إلى بريدك.', 'Activate your account with the link we emailed you.'],
  ACCOUNT_SUSPENDED: ['هذا الحساب موقوف. تواصل معنا.', 'This account is suspended. Please contact us.'],
  LINK_INVALID: ['انتهت صلاحية الرابط أو استُخدم من قبل. اطلب رابطاً جديداً.', 'This link has expired or was already used. Ask for a new one.'],
  SAME_PASSWORD: ['هذه كلمة مرورك الحالية. اختر واحدة مختلفة.', 'That is already your password. Choose a different one.'],
  FORBIDDEN: ['ليس لديك صلاحية لهذا الإجراء.', 'You do not have permission to do this.'],
  NOT_FOUND: ['لم نجد ما تبحث عنه.', 'We could not find that.'],
  SLOT_UNAVAILABLE: ['لم يعد هذا الموعد متاحاً. اختر موعداً آخر.', 'That time is no longer available. Pick another.'],
  SLOT_TOO_SOON: ['بقي أقل من ساعة على هذا الموعد. اختر موعداً آخر.', 'That time starts in under an hour. Pick another.'],
  NOT_ENOUGH_SEATS: ['لا توجد مقاعد كافية في هذا الموعد.', 'There are not enough seats left at that time.'],
  PARTICIPANTS_RANGE: ['عدد الأشخاص خارج الحد المسموح لهذه التجربة.', 'That group size is not allowed for this experience.'],
  PRICE_CHANGED: ['تغيّر السعر قبل قليل. حدّث الصفحة لرؤية السعر الجديد.', 'The price has just changed. Refresh to see the new one.'],
  REEF_PLEDGE_REQUIRED: ['وافق على ميثاق المرجان لإكمال الحجز.', 'Accept the reef promise to finish booking.'],
  OWN_EXPERIENCE: ['لا يمكنك حجز تجربتك الخاصة.', 'You cannot book your own experience.'],
  TOO_LATE_TO_CANCEL: ['انتهت مدة الإلغاء لهذا الحجز. تواصل معنا.', 'It is too late to cancel this booking. Please contact us.'],
  WRONG_CODE: ['الرمز غير صحيح أو انتهت مدته. اكتب الرمز الظاهر الآن في التطبيق.', 'That code is wrong or has expired. Enter the one showing now.'],
  CODE_NEEDED: ['أدخل رمز التحقق بخطوتين أولاً من صفحتك كمزوّد.', 'Pass two-step verification first, from your host pages.'],
  CHECK_IN_CLOSED: ['تسجيل الوصول يفتح قبل الموعد بست ساعات ويغلق بعده بيوم.', 'Check-in opens six hours before the start and closes a day after.'],
  INVALID_STATE: ['تغيّرت الحالة منذ فتحت الصفحة. حدّثها وحاول مجدداً.', 'This has changed since you opened the page. Refresh and try again.'],
  ALREADY_REVIEWED: ['قيّمت هذا الحجز من قبل.', 'You have already reviewed this booking.'],
  ALREADY_EXISTS: ['سجّلنا هذا من قبل.', 'We already have this.'],
  UNSUPPORTED_IMAGE: ['استخدم صورة JPG أو WebP أو PNG.', 'Use a JPG, WebP or PNG photo.'],
  TOO_LARGE: ['الصورة كبيرة جداً. الحد 5 ميغابايت.', 'The photo is too large. The limit is 5 MB.'],
  TOO_MANY_IMAGES: ['الحد الأقصى 8 صور لكل تجربة.', 'Each experience can have up to 8 photos.'],
  REEF_PRACTICES_REQUIRED: ['لا تُنشر تجربة بحرية من دون التزام بالإحاطة وعدم اللمس.', 'A sea experience needs the briefing and no-touch commitments before publishing.'],
  PROVIDER_NOT_APPROVED: ['وافق على مزوّد الخدمة أولاً.', 'Approve the host first.'],
  CANNOT_EDIT_SELF: ['لا يمكنك تعديل صلاحياتك بنفسك.', 'You cannot change your own access.'],
  PAYMENTS_OFF: ['الدفع متوقف حالياً.', 'Payment is currently off.'],
  NOT_CONFIGURED: ['الخادم غير مهيأ بعد. راجع README.', 'The server is not set up yet. See the README.'],
};
export function explain(e) {
  const code = e.data?.error ?? e.message, wait = e.data?.retry_after;
  if (code === 'LOGIN_LOCKED') { const m = Math.max(1, Math.ceil(wait / 60)); return t(`محاولات كثيرة غير صحيحة. انتظر ${m} دقيقة أو أعد تعيين كلمة المرور.`, `Too many wrong attempts. Wait ${m} minute${m > 1 ? 's' : ''} or reset your password.`); }
  if (code === 'RATE_LIMITED') return t('طلبات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول.', 'Too many requests in a short time. Wait a little, then try again.');
  return MESSAGES[code] ? t(...MESSAGES[code]) : t('حدث خطأ من جهتنا. حاول بعد قليل.', 'Something went wrong on our side. Try again shortly.');
}
const REASONS = {
  required: ['هذا الحقل مطلوب.', 'This field is required.'], too_short: ['النص قصير جداً.', 'This is too short.'], too_long: ['النص طويل جداً.', 'This is too long.'],
  email: ['اكتب بريداً صحيحاً مثل name@example.com.', 'Enter a valid email such as name@example.com.'], weak: ['كلمة المرور لا تحقق الشروط.', 'The password does not meet the rules.'],
  range: ['القيمة خارج الحد المسموح.', 'This value is out of range.'], invalid: ['تحقق من هذه القيمة.', 'Check this value.'], mismatch: ['كلمتا المرور غير متطابقتين.', 'The passwords do not match.'],
};

// ---------- formatting (Western digits in both languages, prices in dinars)
const tag = lang === 'en' ? 'en-GB' : 'ar-JO-u-nu-latn', zone = 'Asia/Amman';
export const num = (n, o) => new Intl.NumberFormat(tag, o).format(n);
export const fmtDate = (d, o = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat(tag, { timeZone: zone, ...o }).format(new Date(d));
export const fmtTime = (d) => fmtDate(d, { hour: 'numeric', minute: '2-digit' });
export const isoDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(d)); // YYYY-MM-DD in Aqaba
export function duration(min) {
  const hrs = Math.floor(min / 60), m = min % 60;
  if (lang === 'en') return [hrs && `${hrs} h`, m && `${m} min`].filter(Boolean).join(' ');
  const H = hrs === 1 ? 'ساعة' : hrs === 2 ? 'ساعتان' : hrs <= 10 ? `${hrs} ساعات` : `${hrs} ساعة`;
  return [hrs && H, m && `${m} دقيقة`].filter(Boolean).join(' و');
}
export const jod = (n) => `${num(n, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} ${t('د.أ', 'JOD')}`;
export const people = (n) => (lang === 'en' ? `${n} ${n === 1 ? 'person' : 'people'}` : n === 1 ? 'شخص واحد' : n === 2 ? 'شخصان' : n <= 10 ? `${n} أشخاص` : `${n} شخصاً`);
let rates = [];
export const setRates = (r) => { rates = r; };
export function price(n) {
  if (Number(n) === 0) return { main: t('مجاني', 'Free'), extra: '' };
  const r = rates.find((x) => x.code === store.get('currency'));
  return { main: jod(Number(n)), extra: r ? `≈ ${num(n * r.units_per_jod, { maximumFractionDigits: 0 })} ${r.code}` : '' };
}

// ---------- feedback
export function toast(text, bad = false) {
  const box = $('#toasts'), el = h('div', { class: `toast${bad ? ' bad' : ''}` }, text);
  box.append(el);
  setTimeout(() => el.remove(), 5000);
}
export function modal(title, body, { wide = false } = {}) {
  const d = h('dialog', { class: wide ? 'wide' : '', 'aria-label': title },
    h('div', { class: 'dialog-head' }, h('h2', null, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('إغلاق', 'Close'), onclick: () => d.close() }, icon('close'))), body);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
export const confirmBox = (title, text, yes, danger = true) => new Promise((done) => {
  let ok = false;
  const d = modal(title, h('div', { class: 'stack' }, h('p', null, text), h('div', { class: 'actions' },
    h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-coral'}`, type: 'button', onclick: () => { ok = true; d.close(); } }, yes),
    h('button', { class: 'btn btn-line', type: 'button', onclick: () => d.close() }, t('رجوع', 'Go back')))));
  d.addEventListener('close', () => done(ok));
});
export function askText(title, label, yes) {
  return new Promise((done) => {
    let out = null;
    const input = h('textarea', { rows: 3, maxlength: 500, name: 'note' });
    const d = modal(title, h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); out = input.value.trim(); d.close(); } }, h('label', null, label, input), h('button', { class: 'btn' }, yes)));
    d.addEventListener('close', () => done(out));
  });
}
export const empty = (text, ...actions) => h('div', { class: 'empty' }, h('p', null, text), actions);
export const failed = (e, retry) => empty(explain(e), retry && h('button', { class: 'btn', type: 'button', onclick: retry }, t('إعادة المحاولة', 'Try again')));
export const skeletons = (n) => Array.from({ length: n }, () => h('div', { class: 'card', 'aria-hidden': 'true' }, h('div', { class: 'skeleton sk-media' }), h('div', { class: 'skeleton sk-line' })));

// Runs an action from a button: blocks double clicks and reports failure in words.
export async function act(btn, fn, done) {
  if (btn.getAttribute('aria-busy') === 'true') return;
  btn.setAttribute('aria-busy', 'true');
  try { await fn(); if (done) toast(done); } catch (e) { toast(explain(e), true); } finally { btn.removeAttribute('aria-busy'); }
}

// ---------- forms
export function fieldError(form, name, reason) {
  const input = form.elements[name];
  if (!input || !input.closest) return false;
  const id = `err-${name}`;
  input.setAttribute('aria-invalid', 'true');
  $(`#${id}`, form)?.remove();
  input.closest('label')?.append(h('span', { class: 'field-error', id }, t(...(REASONS[reason] ?? REASONS.invalid))));
  input.setAttribute('aria-errormessage', id);
  return true;
}
export function clearErrors(form) {
  $$('.field-error', form).forEach((x) => x.remove());
  $$('[aria-invalid]', form).forEach((x) => x.removeAttribute('aria-invalid'));
  const box = $('.form-error', form); if (box) box.textContent = '';
}
// Friendly checks first, then submit(values). The server repeats every check; these only save a round trip.
export function onForm(form, submit) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors(form);
    const values = Object.fromEntries(new FormData(form));
    let first;
    for (const el of form.elements) {
      if (!el.name || el.validity?.valid !== false) continue;
      const v = el.validity;
      fieldError(form, el.name, v.valueMissing ? 'required' : v.typeMismatch ? 'email' : v.tooShort ? 'too_short' : v.tooLong ? 'too_long' : v.rangeOverflow || v.rangeUnderflow ? 'range' : 'invalid');
      first ??= el;
    }
    if (first) { first.focus(); return; }
    const btn = $('[type="submit"], button:not([type])', form);
    btn?.setAttribute('aria-busy', 'true');
    try { await submit(values, form); } catch (err) {
      const d = err.data ?? {};
      if (!(d.error === 'INVALID_INPUT' && d.field && fieldError(form, d.field, d.reason))) { const box = $('.form-error', form); if (box) box.textContent = explain(err); else toast(explain(err), true); }
      else form.elements[d.field].focus();
    } finally { btn?.removeAttribute('aria-busy'); }
  });
}

// Shrinks a photo in the browser before upload. Re-encoding also drops its metadata.
export async function shrink(file, max = 1600) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new ApiError(415, { error: 'UNSUPPORTED_IMAGE' }); });
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
  c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
  const make = (type) => new Promise((r) => c.toBlob(r, type, 0.82));
  const webp = await make('image/webp');
  return webp?.type === 'image/webp' ? webp : make('image/jpeg'); // some Safari versions cannot write WebP
}
export async function upload(kind, file, extra = {}) {
  const f = new FormData();
  f.set('kind', kind);
  for (const [k, x] of Object.entries(extra)) f.set(k, x);
  f.set('file', await shrink(file, kind === 'avatar' ? 512 : 1600), 'photo');
  return api('/uploads', { method: 'POST', body: f });
}

// ---------- session, loaded once per page
let session;
export const getSession = () => (session ??= api('/session').catch(() => ({ user: null })));
export const loginUrl = () => `${link('/login')}?next=${encodeURIComponent(location.pathname + location.search)}`;
export async function requireUser() {
  const s = await getSession();
  if (!s.user) { location.replace(loginUrl()); return new Promise(() => {}); }
  return s;
}
// Only same-site paths are followed after sign-in, so ?next= cannot send people to another website.
export function safeNext() {
  const n = new URLSearchParams(location.search).get('next');
  try { const u = new URL(n, location.origin); if (n?.startsWith('/') && u.origin === location.origin) return u.pathname + u.search; } catch { /* fall through */ }
  return link('/');
}
export async function signOut() { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {}); location.href = link('/'); }
