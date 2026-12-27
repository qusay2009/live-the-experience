import { $, api, empty, failed, getSession, t } from '../lib/core.js';
import { activityRow } from '../lib/cards.js';

export default async function initiatives() {
  const box = $('#acts');
  const load = async () => {
    try {
      const s = await getSession();
      const [all, mine] = await Promise.all([api('/activities'), s.user ? api('/activities/mine') : []]);
      box.removeAttribute('aria-busy');
      box.replaceChildren(...(all.length ? all.map((a) => activityRow(a, mine, load)) : [empty(t('لا مبادرات معلنة حالياً. عد قريباً.', 'No initiatives announced right now. Check back soon.'))]));
    } catch (e) { box.replaceChildren(failed(e, load)); }
  };
  load();
}
