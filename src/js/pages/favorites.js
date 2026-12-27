import { $, api, empty, failed, h, link, requireUser, t } from '../lib/core.js';
import { card } from '../lib/cards.js';

export default async function favorites({ config }) {
  await requireUser();
  const app = $('#app');
  const none = () => empty(t('لم تحفظ أي تجربة بعد. اضغط القلب على التجربة التي تعجبك.', 'Nothing saved yet. Press the heart on any experience you like.'), h('a', { class: 'btn btn-coral', href: link('/experiences') }, t('تصفّح التجارب', 'Browse experiences')));
  const load = async () => {
    try {
      const [rows] = await Promise.all([api('/favorites'), config]);
      const box = h('div', { class: 'cards' }, rows.map((e, i) => card(e, i)));
      box.addEventListener('fav', (e) => { if (!e.detail.on) { e.target.closest('.card').remove(); if (!box.childElementCount) app.replaceChildren(none()); } });
      app.replaceChildren(rows.length ? box : none()); app.removeAttribute('aria-busy');
    } catch (e) { app.replaceChildren(failed(e, load)); }
  };
  load();
}
