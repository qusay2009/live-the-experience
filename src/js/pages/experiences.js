import { $, api, empty, failed, h, pick, skeletons, store, t } from '../lib/core.js';
import { card, picture } from '../lib/cards.js';
import { recent, recentUrl } from '../lib/ticket.js';

const FIELDS = ['q', 'category', 'place', 'date', 'people', 'min_price', 'max_price', 'sort', 'duration', 'reef'];
export default async function experiences({ config }) {
  const form = $('#filters'), box = $('#cards'), pager = $('#pager'), count = $('#count'), fixed = $('.catalog').dataset.category;
  const f = form.elements;
  f.date.min = new Date().toISOString().slice(0, 10);
  if (fixed) { f.category.value = fixed; f.category.closest('label').hidden = true; }
  const fromUrl = () => {
    const p = new URLSearchParams(location.search);
    for (const k of FIELDS) { if (fixed && k === 'category') continue; if (k === 'reef') f.reef.checked = p.get('reef') === '1'; else f[k].value = p.get(k) ?? (k === 'sort' ? 'popular' : ''); }
    if (!f.sort.value) f.sort.value = 'popular';
    return Math.max(1, Number(p.get('page')) || 1);
  };
  let page = fromUrl(), run = 0;
  if (['place', 'date', 'people', 'min_price', 'max_price', 'duration'].some((k) => f[k].value) || f.reef.checked) open(true);

  async function load({ push = true } = {}) {
    const mine = ++run;
    const p = new URLSearchParams([...new FormData(form)].filter(([k, x]) => x && !(k === 'sort' && x === 'popular')));
    if (fixed) p.delete('category');
    if (page > 1) p.set('page', page);
    if (push) history.pushState(null, '', p.size ? `?${p}` : location.pathname);
    const q = new URLSearchParams(p);
    if (fixed) q.set('category', fixed);
    const [lo, hi] = (q.get('duration') ?? '').split('-');
    q.delete('duration'); if (hi) { q.set('min_duration', lo); q.set('max_duration', hi); }
    box.setAttribute('aria-busy', 'true');
    box.replaceChildren(...skeletons(6)); pager.replaceChildren();
    let r;
    try { [r] = await Promise.all([api(`/experiences?${q}`), config]); } catch (e) { if (mine === run) { box.replaceChildren(failed(e, () => load({ push: false }))); count.textContent = ''; } return; }
    if (mine !== run) return;
    box.removeAttribute('aria-busy');
    count.textContent = r.total ? t(`${r.total} تجربة`, `${r.total} experience${r.total === 1 ? '' : 's'}`) : '';
    box.replaceChildren(...(r.items.length ? r.items.map((e, i) => card(e, i, { eager: i < 3 })) : [empty(t('لا توجد تجارب بهذه المواصفات. جرّب تاريخاً آخر أو سعراً أعلى.', 'Nothing matches. Try another date or a higher price.'), h('button', { class: 'btn', type: 'button', onclick: () => form.reset() }, t('مسح الفلاتر', 'Clear filters')))]));
    const pages = Math.ceil(r.total / r.size);
    if (pages > 1) pager.replaceChildren(...Array.from({ length: pages }, (_, i) => h('button', { type: 'button', 'aria-current': i + 1 === page ? 'page' : null, 'aria-label': t(`صفحة ${i + 1}`, `Page ${i + 1}`), onclick: () => { page = i + 1; load(); $('.catalog').scrollIntoView(); } }, i + 1)));
  }
  function open(on) { $('#more-filters').classList.toggle('open', on); $('#toggle-filters').setAttribute('aria-expanded', String(on)); }
  $('#toggle-filters').addEventListener('click', () => open(!$('#more-filters').classList.contains('open')));
  let timer;
  const changed = () => { page = 1; load(); };
  form.addEventListener('input', (e) => { clearTimeout(timer); if (e.target.matches('[type="search"], [type="number"], [name="place"]')) timer = setTimeout(changed, 400); });
  form.addEventListener('change', (e) => { if (!e.target.matches('[type="search"], [type="number"], [name="place"]')) changed(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); changed(); });
  form.addEventListener('reset', () => setTimeout(() => { if (fixed) f.category.value = fixed; changed(); }));
  addEventListener('popstate', () => { page = fromUrl(); load({ push: false }); });
  load({ push: false });
  const seen = recent(store).slice(0, 4);
  if (seen.length > 1) $('.catalog').append(h('section', { class: 'recent' }, h('h2', null, t('شاهدتها مؤخراً', 'Recently viewed')), h('div', { class: 'recent-row' }, seen.map((x) => h('a', { href: recentUrl(x) }, picture(x.image, x.activity, { alt: '', sizes: '96px' }), h('span', null, pick(x, 'title')))))));
}
