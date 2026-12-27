import { $, $$, api, failed, h, jod, link, num, pick, skeletons, t } from '../lib/core.js';
import { activityRow, card, stars } from '../lib/cards.js';
import { startReef } from '../lib/reefsim.js';

export default async function home({ config, calm }) {
  startReef(calm);
  hero(calm); depth(); finder();
  const cards = $('#cards');
  let data;
  const load = async () => {
    cards.replaceChildren(...skeletons(5));
    try { [data] = await Promise.all([api('/home'), config]); } catch (e) { cards.replaceChildren(failed(e, load)); return; }
    show('');
    fill(data);
  };
  const show = (cat) => {
    cards.removeAttribute('aria-busy');
    const list = data.experiences.filter((e) => !cat || e.category === cat).slice(0, 5);
    cards.replaceChildren(...list.map((e, i) => card(e, i, { sizes: i ? '(min-width: 900px) 25vw, 90vw' : '(min-width: 900px) 50vw, 90vw' })));
  };
  $$('#tabs button').forEach((b) => b.addEventListener('click', async () => {
    if (!data) return;
    $$('#tabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const cat = b.dataset.cat;
    if (data.experiences.filter((e) => !cat || e.category === cat).length < 4) {
      const more = await api(`/experiences?category=${cat}&size=5`).catch(() => ({ items: [] }));
      const known = new Set(data.experiences.map((e) => e.id));
      data.experiences.push(...more.items.filter((e) => !known.has(e.id)));
    }
    show(cat);
  }));
  load();
}

function fill({ stats, reviews, activities }) {
  const rows = [[stats.experiences, t('تجربة منشورة', 'live experiences')], [stats.bookings, t('حجز', 'bookings')], [stats.pledges, t('تعهد بحماية المرجان', 'reef promises')], [stats.reef_reports, t('بلاغ عن الشعاب', 'reef reports')], [stats.initiatives, t('مبادرة قادمة', 'upcoming initiatives')]];
  $('#stats').replaceChildren(...rows.map(([n, label]) => h('div', null, h('dt', null, label), h('dd', null, num(n)))));
  const isDemo = stats.demo_experiences > 0;
  $('#stats-demo').hidden = !isDemo; $('#stats-note').hidden = !isDemo;
  $('#voices').replaceChildren(...reviews.map((r) => h('figure', { class: 'voice' }, stars(r.rating), h('blockquote', { dir: 'auto' }, r.comment), h('figcaption', null, `${r.author_name} · `, h('a', { href: link(`/experiences/${r.experiences.slug}`) }, pick(r.experiences, 'title'))))));
  $('#acts').replaceChildren(...(activities.length ? activities.map((a) => activityRow(a)) : [h('p', { class: 'muted' }, t('لا مبادرات معلنة حالياً.', 'No initiatives announced right now.'))]));
}

function hero(calm) {
  if (calm) return;
  const media = $('#hero-media');
  let queued = false;
  addEventListener('scroll', () => {
    if (queued || scrollY > innerHeight) return;
    queued = true;
    requestAnimationFrame(() => { media.style.translate = `0 ${Math.round(scrollY * 0.16)}px`; queued = false; });
  }, { passive: true });
}

// The gauge on the side: how "deep" the visitor has scrolled.
function depth() {
  const box = $('#depth'), label = $('b', box), marks = $$('[data-depth]');
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight, k = Math.min(scrollY / max, 1), mid = scrollY + innerHeight / 2;
    let m = 0;
    for (let i = 0; i < marks.length; i++) {
      const top = marks[i].offsetTop, d = Number(marks[i].dataset.depth), next = Number(marks[i + 1]?.dataset.depth ?? 40);
      if (mid >= top) m = d + (next - d) * Math.min((mid - top) / marks[i].offsetHeight, 1);
    }
    label.textContent = `${Math.round(m)} m`;
    label.style.transform = `translateY(${k * box.offsetHeight}px)`;
    box.classList.toggle('on', scrollY > innerHeight * 0.6);
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
}

function finder() {
  const form = $('#finder'), box = $('#suggest'), q = form.elements.q;
  form.elements.date.min = new Date().toISOString().slice(0, 10);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams([...new FormData(form)].filter(([, x]) => x));
    location.href = `${link('/experiences')}${p.size ? `?${p}` : ''}`;
  });
  let timer, last = 0;
  q.addEventListener('input', () => {
    clearTimeout(timer);
    if (q.value.trim().length < 2) { box.hidden = true; return; }
    timer = setTimeout(async () => {
      const mine = ++last;
      const r = await api(`/experiences?size=5&q=${encodeURIComponent(q.value.trim())}`).catch(() => null);
      if (!r || mine !== last) return; // a newer keystroke already asked again
      box.replaceChildren(...(r.items.length ? r.items.map((e) => h('a', { href: link(`/experiences/${e.slug}`) }, pick(e, 'title'), h('span', null, Number(e.price_jod) ? jod(e.price_jod) : t('مجاني', 'Free')))) : [h('a', { href: link('/experiences') }, t('لا نتائج مطابقة. تصفّح كل التجارب', 'No matches. Browse everything'))]));
      box.hidden = false;
    }, 250);
  });
  document.addEventListener('click', (e) => { if (!form.contains(e.target)) box.hidden = true; });
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') box.hidden = true; if (e.key === 'ArrowDown' && !box.hidden) { e.preventDefault(); $('a', box)?.focus(); } });
}
