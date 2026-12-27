import { $, api, fmtDate, getSession, h, loginUrl, onForm, t, toast, upload } from '../lib/core.js';
import { PRACTICES } from '../lib/cards.js';
import { startReef } from '../lib/reefsim.js';

export const REPORT_STATUS = { new: ['جديد', 'New', 'warn'], reviewing: ['قيد المتابعة', 'In review', 'warn'], resolved: ['عولج', 'Resolved', 'ok'], dismissed: ['أُغلق', 'Closed', ''] };
export default async function reef({ calm }) {
  startReef(calm);
  $('#practices').append(...Object.values(PRACTICES).map((p) => h('li', null, h('b', null, t(p[0], p[1])), h('span', null, t(p[2], p[3])))));
  const form = $('#report-form'), today = new Date().toISOString().slice(0, 10);
  Object.assign(form.elements.seen_on, { max: today, value: today });
  form.elements.photo.addEventListener('change', (e) => { const f = e.target.files[0]; if (f) $('.file span', form).textContent = f.name; });
  const s = await getSession();
  onForm(form, async (x) => {
    if (!s.user) { toast(t('سجّل الدخول لإرسال البلاغ حتى نتمكن من متابعته معك.', 'Sign in to send the report, so we can follow up with you.')); setTimeout(() => { location.href = loginUrl(); }, 1200); return; }
    const file = form.elements.photo.files[0];
    const photo_path = file ? (await upload('reef', file)).path : null;
    await api('/reef-reports', { method: 'POST', body: { type: x.type, place: x.place, seen_on: x.seen_on, depth_m: x.depth_m, description: x.description, photo_path } });
    form.reset(); form.elements.seen_on.value = today;
    toast(t('وصل بلاغك. شكراً لأنك تحمي المرجان.', 'We have your report. Thank you for looking after the reef.'));
    mine();
  });
  const mine = async () => {
    const rows = await api('/reef-reports').catch(() => []);
    if (rows.length) $('#my-reports').replaceChildren(h('h3', null, t('بلاغاتي', 'My reports')), ...rows.map((r) => { const st = REPORT_STATUS[r.status]; return h('div', { class: 'item' }, h('div', { class: 'row' }, h('b', { dir: 'auto' }, r.place), h('span', { class: `status ${st[2]}` }, t(st[0], st[1]))), h('p', { class: 'note' }, fmtDate(r.seen_on), r.admin_note && ` · ${r.admin_note}`)); }));
  };
  if (s.user) mine();
}
