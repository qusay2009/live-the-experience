import { $, api, h, onForm, t } from '../lib/core.js';

export default async function contact({ config }) {
  const form = $('#contact-form');
  onForm(form, async (x) => { await api('/contact', { method: 'POST', body: x }); form.replaceWith(h('div', { class: 'panel', role: 'status' }, h('h2', null, t('وصلت رسالتك', 'Message received')), h('p', null, t('سنرد على بريدك.', 'We will reply by email.')))); });
  const { settings } = await config, k = settings.contact ?? {};
  $('#contact-info').append(...[k.email && h('p', null, h('a', { href: `mailto:${k.email}`, dir: 'ltr' }, k.email)), k.phone && h('p', null, h('a', { href: `tel:${k.phone.replace(/[^+\d]/g, '')}`, dir: 'ltr' }, k.phone)), h('p', { class: 'muted' }, t('فريقنا متواجد للرد على استفسارات الحجز ومزوّدي الخدمة.', 'Our team is here for booking and host questions.'))].filter(Boolean));
}
