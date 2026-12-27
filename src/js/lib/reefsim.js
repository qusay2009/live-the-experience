import { $, $$, api, act, getSession, loginUrl, t, toast } from './core.js';

const STATES = [
  [0, 'شعاب نابضة بالحياة. هكذا نحب أن نجدها ونتركها.', 'A reef full of life. This is how we like to find it, and leave it.'],
  [1, 'خطأ واحد يكفي ليبدأ اللون بالانسحاب.', 'One careless habit is enough for the colour to start fading.'],
  [2, 'بعض الأسماك رحلت. الشعاب تحت ضغط واضح.', 'Some fish have left. The reef is clearly under stress.'],
  [4, 'شعاب باهتة وهادئة. التعافي قد يحتاج سنوات طويلة.', 'A pale, quiet reef. Recovery can take many years.'],
];
export function startReef(calm) {
  const sim = $('#sim');
  if (!sim) return;
  $$('.coral', sim).forEach((c) => c.style.setProperty('--c', c.getAttribute('color')));
  sim.dataset.bleach = '';
  const boxes = $$('input', sim), fish = $$('.reef-fish .swim', sim), state = $('#sim-state');
  const update = () => {
    const bad = boxes.filter((b) => !b.checked).length;
    sim.style.setProperty('--stress', bad * 18);
    fish.forEach((f, i) => { f.style.opacity = i < fish.length - Math.round((bad / boxes.length) * fish.length) ? 1 : 0; f.style.transition = 'opacity 1.4s'; });
    state.textContent = t(...STATES.filter(([n]) => bad >= n).at(-1).slice(1));
  };
  boxes.forEach((b) => b.addEventListener('change', update));
  update();
  if (!calm) new IntersectionObserver(([x]) => sim.classList.toggle('paused', !x.isIntersecting)).observe(sim);

  const btn = $('#pledge');
  const done = () => { btn.lastChild.textContent = t('تعهدك مسجّل. شكراً لك', 'Your promise is recorded. Thank you'); btn.disabled = true; };
  getSession().then((s) => { if (s.pledged) done(); });
  btn.addEventListener('click', async () => {
    const s = await getSession();
    if (!s.user) { toast(t('سجّل الدخول لنسجّل تعهدك.', 'Sign in so we can record your promise.')); setTimeout(() => { location.href = loginUrl(); }, 900); return; }
    act(btn, async () => { await api('/pledge', { method: 'POST', body: {} }); done(); }, t('البحر يشكرك.', 'The sea thanks you.'));
  });
}
