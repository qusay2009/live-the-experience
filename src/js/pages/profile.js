import { $, api, act, confirmBox, failed, fmtDate, h, icon, link, onForm, pick, requireUser, signOut, t, toast, upload } from '../lib/core.js';
import { stars } from '../lib/cards.js';
import { securityCard } from '../lib/secure.js';
import { passwordField, passwordsMatch } from './auth.js';

const REVIEW = { pending: t('قيد المراجعة', 'Being checked'), approved: t('منشور', 'Published'), rejected: t('لم يُنشر', 'Not published') };
export default async function profile() {
  const session = await requireUser(), { user } = session, app = $('#app');
  app.removeAttribute('aria-busy');
  const file = h('input', { type: 'file', accept: 'image/*' });
  file.addEventListener('change', async () => { if (!file.files[0]) return; await act(file, () => upload('avatar', file.files[0]), t('حُفظت صورتك', 'Photo saved')); location.reload(); });
  const nameForm = h('form', { class: 'form panel', novalidate: true }, h('h2', null, t('بياناتي', 'My details')), h('label', null, t('الاسم الكامل', 'Full name'), h('input', { name: 'full_name', value: user.full_name, required: true, minlength: 2, maxlength: 80 })), h('label', null, t('البريد الإلكتروني', 'Email'), h('input', { value: user.email, disabled: true, dir: 'ltr' })), h('p', { class: 'form-error', role: 'alert' }), h('button', { class: 'btn', type: 'submit' }, t('حفظ', 'Save')));
  onForm(nameForm, async (x) => { await api('/me', { method: 'PATCH', body: x }); toast(t('حُفظت التغييرات', 'Changes saved')); });
  const eye = () => h('button', { type: 'button', class: 'icon-btn', 'data-eye': true, 'aria-pressed': 'false', 'aria-label': t('إظهار كلمة المرور', 'Show password') }, icon('eye'));
  const pw = h('form', { class: 'form panel', novalidate: true }, h('h2', null, t('كلمة المرور', 'Password')),
    h('label', null, t('الحالية', 'Current'), h('span', { class: 'pw' }, h('input', { name: 'current', type: 'password', required: true, autocomplete: 'current-password', dir: 'ltr' }), eye())), h('label', null, t('الجديدة', 'New'), h('span', { class: 'pw' }, h('input', { name: 'password', type: 'password', required: true, autocomplete: 'new-password', dir: 'ltr' }), eye())),
    h('ul', { class: 'pw-rules' }, [['len', t('10 أحرف على الأقل', '10 characters or more')], ['case', t('حرف كبير وصغير بالإنجليزية', 'Upper and lower case')], ['num', t('رقم', 'A number')], ['sym', t('رمز', 'A symbol')]].map(([k, x]) => h('li', { 'data-rule': k }, x))),
    h('label', null, t('تأكيد الجديدة', 'Confirm new'), h('input', { name: 'confirm', type: 'password', required: true, autocomplete: 'new-password', dir: 'ltr' })), h('p', { class: 'form-error', role: 'alert' }), h('button', { class: 'btn', type: 'submit' }, t('تغيير كلمة المرور', 'Change password')));
  passwordField(pw);
  onForm(pw, async (x) => { if (!passwordsMatch(pw, x)) return; await api('/auth/password', { method: 'POST', body: { current: x.current, password: x.password } }); pw.reset(); toast(t('تغيّرت كلمة المرور وخرجت أجهزتك الأخرى.', 'Password changed. Your other devices are signed out.')); });
  const reviews = h('section', null);
  app.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'profile-head' }, user.avatar_path ? h('img', { class: 'avatar', src: `/api/media/avatars/${user.avatar_path}`, alt: '' }) : h('span', { class: 'avatar' }, user.full_name[0]), h('div', null, h('h2', null, user.full_name), h('p', { class: 'muted' }, t(`عضو منذ ${fmtDate(user.created_at, { month: 'long', year: 'numeric' })}`, `Member since ${fmtDate(user.created_at, { month: 'long', year: 'numeric' })}`)), h('div', { class: 'row' }, h('label', { class: 'file' }, icon('camera'), t('تغيير الصورة', 'Change photo'), file), user.avatar_path && h('button', { class: 'link', type: 'button', onclick: (e) => act(e.currentTarget, async () => { await api('/me/avatar', { method: 'DELETE' }); location.reload(); }) }, t('إزالة الصورة', 'Remove photo'))))),
    h('div', { class: 'actions' }, h('a', { class: 'btn btn-line', href: link('/bookings') }, t('حجوزاتي', 'My bookings')), h('a', { class: 'btn btn-line', href: link('/favorites') }, t('المفضلة', 'Favourites')), h('button', { class: 'btn btn-line', type: 'button', onclick: signOut }, t('تسجيل الخروج', 'Sign out'))),
    h('div', { class: 'two' }, nameForm, pw), session.mfa === 'needed' ? null : securityCard(session), reviews));
  const load = async () => {
    try {
      const rows = await api('/reviews');
      reviews.replaceChildren(h('h2', null, t('تقييماتي', 'My reviews')), ...(rows.length ? rows.map((r) => h('article', { class: 'item' }, h('div', { class: 'row' }, h('a', { href: link(`/experiences/${r.experience.slug}`) }, pick(r.experience, 'title')), stars(r.rating)), h('p', { dir: 'auto' }, r.comment), h('div', { class: 'row' }, h('span', { class: 'status' }, REVIEW[r.status]), h('button', { class: 'link', type: 'button', onclick: async (e) => { const b = e.currentTarget; if (await confirmBox(t('حذف التقييم؟', 'Delete this review?'), t('لا يمكن التراجع عن الحذف.', 'This cannot be undone.'), t('حذف', 'Delete'))) act(b, async () => { await api(`/reviews/${r.id}`, { method: 'DELETE' }); load(); }, t('حُذف التقييم', 'Review deleted')); } }, t('حذف', 'Delete'))))) : [h('p', { class: 'muted' }, t('لم تكتب أي تقييم بعد.', 'You have not written any reviews yet.'))]));
    } catch (e) { reviews.replaceChildren(failed(e, load)); }
  };
  load();
}
