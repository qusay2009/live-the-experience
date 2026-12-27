import { $, $$, api, fieldError, getSession, h, lang, link, onForm, safeNext, t, toast } from '../lib/core.js';
import { codeForm } from '../lib/secure.js';

const RULES = { len: (p) => p.length >= 10, case: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p), num: (p) => /\d/.test(p), sym: (p) => /[^A-Za-z0-9\s]/.test(p) };
export function passwordField(form) {
  const p = form.elements.password;
  p?.addEventListener('input', () => $$('[data-rule]', form).forEach((li) => li.classList.toggle('ok', RULES[li.dataset.rule](p.value))));
  $$('[data-eye]', form).forEach((b) => b.addEventListener('click', () => { const i = b.previousElementSibling, show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-pressed', String(show)); }));
}
export const passwordsMatch = (form, x) => { if (x.password === x.confirm) return true; fieldError(form, 'confirm', 'mismatch'); form.elements.confirm.focus(); return false; };

export default async function auth() {
  const form = $('#auth-form'), kind = form.dataset.kind;
  passwordField(form);
  $$('[data-keep-next]').forEach((a) => { a.search = location.search; });
  // One-time tokens leave the address bar at once, so they do not stay in history or leak through links.
  const token = new URLSearchParams(location.search).get('token_hash');
  if (token) history.replaceState(null, '', location.pathname);
  if (['login', 'register'].includes(kind) && (await getSession()).user) { location.replace(safeNext()); return; }
  const done = (title, text, ...more) => { $('.auth-box h1').textContent = title; $$('.auth-box > p').forEach((p) => p.remove()); form.nextElementSibling?.classList.contains('stack') && form.nextElementSibling.remove(); form.hidden = false; form.replaceWith(h('div', { class: 'stack', role: 'status' }, h('p', null, text), more)); };
  const resend = (email) => h('button', { class: 'btn btn-line', type: 'button', onclick: async (e) => { e.currentTarget.disabled = true; await api('/auth/resend', { method: 'POST', body: { email } }).catch(() => {}); toast(t('إذا كان الحساب بانتظار التفعيل فستصلك رسالة جديدة.', 'If the account is waiting for activation, a new email is on its way.')); } }, t('إعادة إرسال رابط التفعيل', 'Resend activation link'));

  if (new URLSearchParams(location.search).has('idle')) form.before(h('p', { class: 'note', role: 'status' }, t('خرجت تلقائياً لحماية بيانات زبائنك.', 'You were signed out to protect your customers’ details.')));
  if (['reset', 'confirm'].includes(kind) && !token) { done(t('الرابط غير مكتمل', 'This link is incomplete'), t('افتح الرابط من الرسالة مباشرة، أو اطلب رابطاً جديداً.', 'Open it straight from the email, or ask for a new one.'), h('a', { class: 'btn', href: link('/forgot-password') }, t('طلب رابط جديد', 'Ask for a new link'))); return; }

  onForm(form, async (x) => {
    if (kind === 'login') {
      try { await api('/auth/login', { method: 'POST', body: { email: x.email, password: x.password, remember: x.remember === 'on' } }); }
      catch (e) { if (e.data?.error === 'EMAIL_NOT_CONFIRMED' && !$('.resend', form)) { const b = resend(x.email); b.classList.add('resend'); form.append(b); } throw e; }
      location.replace(safeNext());
    } else if (kind === 'register') {
      if (!passwordsMatch(form, x)) return;
      await api('/auth/register', { method: 'POST', body: { full_name: x.full_name, email: x.email, password: x.password, accept: true, locale: lang } });
      done(t('راجع بريدك', 'Check your email'), t(`أرسلنا رابط التفعيل إلى ${x.email}. إذا كان البريد مسجلاً من قبل فلن تصلك رسالة جديدة.`, `We sent an activation link to ${x.email}. If that email already has an account, no new message is sent.`), resend(x.email));
    } else if (kind === 'forgot') {
      await api('/auth/forgot', { method: 'POST', body: { email: x.email } });
      done(t('راجع بريدك', 'Check your email'), t('إذا كان لهذا البريد حساب، فستصلك رسالة خلال دقائق.', 'If this email has an account, a message will arrive within minutes.'));
    } else if (kind === 'reset') {
      if (!passwordsMatch(form, x)) return;
      const changed = () => done(t('تغيّرت كلمة المرور', 'Password changed'), t('سجّلنا خروجك من كل الأجهزة. ادخل بكلمة المرور الجديدة.', 'You have been signed out everywhere. Sign in with your new password.'), h('a', { class: 'btn btn-coral', href: link('/login') }, t('تسجيل الدخول', 'Sign in')));
      const r = await api('/auth/reset', { method: 'POST', body: { token_hash: token, password: x.password } });
      if (!r.code_needed) { changed(); return; }
      const box = h('div', { class: 'stack' }, h('p', null, t('حسابك محمي بخطوتين. اكتب الرمز من تطبيق المصادقة لحفظ كلمة المرور الجديدة.', 'Your account uses two-step verification. Enter the code from your authenticator app to save the new password.')), codeForm(t('حفظ كلمة المرور', 'Save password'), async (code) => { await api('/auth/reset-code', { method: 'POST', body: { code, password: x.password } }); changed(); }));
      form.hidden = true; form.after(box);
    } else {
      await api('/auth/confirm', { method: 'POST', body: { token_hash: token } });
      location.replace(link('/'));
    }
  });
}
