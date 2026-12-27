// Two-step verification and automatic sign-out for the pages that show other people's data.
import { api, h, icon, link, loginUrl, modal, onForm, store, t, toast } from './core.js';
import { qr } from './ticket.js';

const codeInput = () => h('input', { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', dir: 'ltr', class: 'code', required: true, pattern: '\\d{6}', maxlength: 6, placeholder: '000000' });
const errorBox = () => h('p', { class: 'form-error', role: 'alert' });
export function codeForm(label, submit) {
  const f = h('form', { class: 'form', novalidate: true }, h('label', null, t('الرمز من تطبيق المصادقة', 'Code from your authenticator app'), codeInput()), errorBox(), h('button', { class: 'btn btn-coral', type: 'submit' }, label));
  onForm(f, (x) => submit(x.code));
  return f;
}
// Resolves once the session has passed the second step, or at once for accounts that do not use it.
export const secondStep = (app, session) => (session.mfa !== 'needed' ? Promise.resolve() : new Promise((done) => {
  app.removeAttribute('aria-busy');
  app.replaceChildren(h('div', { class: 'panel gate' }, icon('shield'), h('h2', null, t('خطوة أخيرة للدخول', 'One last step')), h('p', null, t('هذه الصفحة فيها بيانات زبائن. اكتب الرمز الظاهر في تطبيق المصادقة على هاتفك.', 'This page holds customers’ details. Enter the code shown in the authenticator app on your phone.')),
    codeForm(t('متابعة', 'Continue'), async (code) => { await api('/auth/mfa/verify', { method: 'POST', body: { code } }); session.mfa = 'on'; done(); }),
    h('p', { class: 'note' }, t('فقدت هاتفك؟ تواصل معنا لنتأكد من هويتك.', 'Lost your phone? Contact us so we can check it is you.'), ' ', h('a', { href: link('/contact') }, t('تواصل معنا', 'Contact us')))));
  app.querySelector('input').focus();
}));

export function securityCard(session) {
  const box = h('section', { class: 'panel stack' });
  const draw = () => {
    const on = session.mfa === 'on';
    box.replaceChildren(h('div', { class: 'row' }, h('h2', null, t('التحقق بخطوتين', 'Two-step verification')), h('span', { class: `status ${on ? 'ok' : 'warn'}` }, on ? t('مفعّل', 'On') : t('غير مفعّل', 'Off'))),
      h('p', null, on ? t('لا يفتح أحد صفحاتك وبيانات زبائنك بكلمة المرور وحدها.', 'Nobody can open your pages or your customers’ details with the password alone.') : t('حتى لو عرف أحد كلمة مرورك، لن يرى زبائنك من دون رمز من هاتفك. ننصح بتفعيله الآن.', 'Even if someone learns your password, they cannot see your customers without a code from your phone. We recommend turning it on now.')),
      h('div', { class: 'actions' }, h('button', { class: `btn ${on ? 'btn-line' : 'btn-coral'}`, type: 'button', onclick: on ? off : start }, on ? t('إيقاف', 'Turn off') : t('تفعيل', 'Turn on'))));
  };
  const post = (path, body) => api(path, { method: 'POST', body });
  function start() {
    const f = h('form', { class: 'form', novalidate: true }, h('label', null, t('كلمة مرورك الحالية', 'Your current password'), h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password', dir: 'ltr' })), errorBox(), h('button', { class: 'btn btn-coral', type: 'submit' }, t('التالي', 'Next')));
    const d = modal(t('تفعيل التحقق بخطوتين', 'Turn on two-step verification'), f);
    onForm(f, async (x) => {
      const r = await post('/auth/mfa/start', { password: x.password });
      f.replaceWith(h('div', { class: 'stack' }, h('ol', { class: 'mfa-steps' }, h('li', null, t('نزّل تطبيق مصادقة مثل Google Authenticator أو Microsoft Authenticator.', 'Install an authenticator app, such as Google Authenticator or Microsoft Authenticator.')), h('li', null, t('امسح هذا الرمز من التطبيق.', 'Scan this code with the app.'))),
        h('div', { class: 'mfa-qr' }, qr(r.uri, t('رمز إعداد التحقق بخطوتين', 'Two-step setup code'))), h('details', null, h('summary', null, t('لا أستطيع المسح', 'I can’t scan it')), h('p', { class: 'note' }, t('أدخل هذا المفتاح في التطبيق يدوياً:', 'Type this key into the app:')), h('code', { dir: 'ltr' }, r.secret.match(/.{1,4}/g).join(' '))),
        codeForm(t('تفعيل', 'Turn on'), async (code) => { await post('/auth/mfa/verify', { code }); session.mfa = 'on'; d.close(); draw(); toast(t('فُعّل التحقق بخطوتين وخرجت أجهزتك الأخرى.', 'Two-step verification is on. Your other devices are signed out.')); })));
    });
  }
  function off() {
    const d = modal(t('إيقاف التحقق بخطوتين', 'Turn off two-step verification'), codeForm(t('إيقاف', 'Turn off'), async (code) => { await post('/auth/mfa/off', { code }); session.mfa = 'off'; d.close(); draw(); toast(t('أُوقف التحقق بخطوتين.', 'Two-step verification is off.')); }));
  }
  draw();
  return box;
}

// Signs out for real after 30 minutes without a touch, in every open tab. A computer left open at the marina shows nothing.
const IDLE = 30 * 60e3, KEY = 'host-seen';
export function autoSignOut() {
  let last = 0;
  const seen = () => { if (Date.now() - last > 15e3) { last = Date.now(); store.set(KEY, last); } };
  const check = async () => {
    if (Date.now() - Number(store.get(KEY) ?? last) < IDLE) return;
    document.querySelector('#app').replaceChildren(); // the names go first, whatever the network does
    await api('/auth/logout', { method: 'POST', body: {} }).catch(() => {});
    location.replace(`${loginUrl()}&idle=1`);
  };
  seen();
  for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, seen, { passive: true });
  setInterval(check, 30e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // the Back button must not bring back a page after signing out
}
