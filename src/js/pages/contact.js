import { $, api, h, onForm, t } from '../lib/core.js';

export default async function contact({ config }) {
  const form = $('#contact-form');
  onForm(form, async (x) => { await api('/contact', { method: 'POST', body: x }); form.replaceWith(h('div', { class: 'panel', role: 'status' }, h('h2', null, t('وصلت رسالتك', 'Message received')), h('p', null, t('سنرد على بريدك.', 'We will reply by email.')))); });
  const { settings } = await config, k = settings.contact ?? {};
  $('#contact-info').append(...[k.email && h('p', null, h('a', { href: `mailto:${k.email}`, dir: 'ltr' }, k.email)), k.phone && h('p', null, h('a', { href: `tel:${k.phone.replace(/[^+\d]/g, '')}`, dir: 'ltr' }, k.phone)), h('h2', null, t('رأيت ضرراً على الشعاب؟', 'Seen damage on the reef?')), h('p', null, h('a', { href: `${document.documentElement.lang === 'en' ? '/en' : ''}/reef#report` }, t('أرسل بلاغاً مع الموقع والصورة', 'Send a report with the place and a photo')))].filter(Boolean));
}
