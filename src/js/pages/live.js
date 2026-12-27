import { simGuide } from '../lib/guide.js';
import { $, $$, api, fmtDate, fmtTime, h, icon, jod, link, t, toast } from '../lib/core.js';

const SIMS = {
  game: { title: ['صيّاد العقبة', 'Aqaba Fisher'], slug: 'fishing-with-locals', q: ['صيد', 'fishing'], load: () => import('../3d/game.js').then((m) => m.game) },
  dive: { title: ['غطسة بين المرجان', 'Reef dive'], slug: 'coral-reef-dive', also: ['first-dive-lesson', 'لم تغص من قبل؟ ابدأ مع مدرب', 'Never dived? Start with an instructor'], q: ['غوص', 'dive'], load: () => import('../3d/dive.js').then((m) => m.dive) },
  cruise: { title: ['قيادة القارب', 'Drive the boat'], slug: 'glass-boat-trip', q: ['قارب', 'boat'], load: () => import('../3d/cruise.js').then((m) => m.cruise) },
};
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

export default async function live({ calm }) {
  const stage = $('#stage'), pick = $('#live-pick'), busy = $('#live-wait');
  let world, sim, hud;
  const { canRun } = await import('../3d/world.js');
  let game = null; const clear = () => { game?.dispose(); game = null; stage.classList.remove('world'); $('.world-load', stage)?.remove(); sim?.stop(); world?.sound?.stop(); world?.dispose(); $('canvas', stage)?.remove(); hud?.el.remove(); sim = world = hud = null; stage.classList.remove('on', 'playing'); };
  const canvas = () => { const c = h('canvas', { class: 'stage-canvas', tabindex: '-1', 'aria-hidden': 'true' }); $('#stage-poster').after(c); return c; };
  const menu = async () => {
    clear(); pick.hidden = false; history.replaceState(null, '', location.pathname);
    if (calm) return; // people who asked for less motion start the scene themselves by choosing a simulation
    const { idleScene } = await import('../3d/hero.js'); if (world || pick.hidden) return;
    const w = await idleScene(canvas()); if (pick.hidden) { w.dispose(); return; } world = w; world.start(); stage.classList.add('on');
  };
  // The virtual world. It is its own bundle (3D, physics and sound) and loads only after the visitor asks for it.
  async function enter(start, resume = null) {
    if ($('.world-load', stage)) return;
    clear(); pick.hidden = true; stage.classList.add('world'); history.replaceState(null, '', `${location.pathname}?try=${start}${location.search.includes('frame') ? '&frame' : ''}`);
    const bar = h('i'), step = h('p', { role: 'status' }, t('نجهّز العالم...', 'Preparing the world...')), cover = h('div', { class: 'world-load' }, h('b', null, t('عيش العقبة', 'Live Aqaba')), h('div', { class: 'w-bar' }, bar), step, h('a', { class: 'btn btn-glass', href: link('/live') }, t('إلغاء', 'Cancel'))); bar.style.transform = 'scaleX(0)'; stage.append(cover);
    const { openWorld } = await import('../world/index.js'), c = canvas(); c.setAttribute('aria-label', t('عالم العقبة ثلاثي الأبعاد', 'The 3D world of Aqaba')); c.removeAttribute('aria-hidden');
    game = await openWorld(stage, c, { start, resume, onStep: (k, text) => { bar.style.transform = `scaleX(${k})`; if (text) step.textContent = text; }, onExit: (o) => (o?.again ? enter(start, o.again) : menu()).catch(broken) });
    stage.classList.add('on', 'playing'); game.start(); game.focus(); cover.classList.add('gone'); setTimeout(() => cover.remove(), 750);
  }
  const open = (which) => { const at = { fishing: 'fishing', game: 'fishing', dive: 'dive', cruise: 'cruise', plaza: 'plaza', world: 'beach', beach: 'beach' }[which]; return at ? enter(at) : menu(); };
  async function play(which) {
    const name = which === 'fishing' ? 'game' : which, s = SIMS[name]; // older links say "fishing"
    if (!s || busy.hidden === false) return;
    busy.hidden = false; pick.hidden = true;
    const [{ createWorld }, { makeSound }, begin] = await Promise.all([import('../3d/world.js'), import('../3d/sound.js'), s.load(), wait(60)]);
    clear(); history.replaceState(null, '', `${location.pathname}?try=${name}&old=1`);
    world = await createWorld(canvas()); world.sound = makeSound(); world.onSurface = (u) => world?.sound.under(u);
    hud = makeHud(name, s); stage.append(hud.el); stage.classList.add('on', 'playing');
    const w = world, game = await begin(world, hud); if (world !== w) { game.stop(); return; } // the visitor left while people and boats were loading
    sim = game; hud.bind(sim); world.start(); busy.hidden = true; stage.scrollIntoView({ block: 'start' }); hud.brief(name);
    if (window.lteWorld) window.lteSim = sim;
  }

  function makeHud(name, s) {
    const say = h('p', { class: 'hud-say', role: 'status', 'aria-live': 'polite' }), main = h('button', { class: 'hud-main', type: 'button' }), bar = h('i'), meter = h('div', { class: 'hud-meter', hidden: true, role: 'img', 'aria-label': t('شدّ الخيط', 'Line tension') }, bar), prog = h('b', { class: 'hud-count' }), airBar = h('i'), air = h('div', { class: 'hud-air', hidden: true }, h('span', null, t('الهواء', 'Air')), h('div', null, airBar));
    const items = h('ul', { class: 'hud-list', hidden: true }), arrow = h('i', { 'aria-hidden': 'true' }, '▲'), way = h('span'), compass = h('div', { class: 'hud-way', hidden: true }, arrow, way), pads = h('div', { class: 'hud-pads' }), sheet = h('div', { class: 'hud-sheet', hidden: true }), focus = h('span'), frame = h('div', { class: 'hud-frame', hidden: true, 'aria-hidden': 'true' }, focus);
    const snd = h('button', { class: 'icon-btn', type: 'button', 'aria-pressed': 'false', 'aria-label': t('صوت البحر', 'Sea sound'), onclick: () => { const on = world.sound.toggle(); snd.setAttribute('aria-pressed', String(on)); snd.replaceChildren(icon(on ? 'sound' : 'mute')); } }, icon('mute'));
    const el = h('div', { class: `hud hud-${name}` },
      h('div', { class: 'hud-top' }, h('div', { class: 'hud-title' }, h('span', null, t(...s.title)), prog), h('div', { class: 'hud-tools' }, h('a', { class: 'btn btn-small btn-coral', href: link(`/experiences/${s.slug}?book=1#book`) }, t('احجز موعد', 'Book a time')), snd, h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('خروج من المحاكاة', 'Leave the simulation'), onclick: menu }, icon('close')))),
      items, air, frame, compass, say, h('div', { class: 'hud-low' }, pads, h('div', { class: 'hud-act' }, meter, main)), sheet);
    const hold = (btn, on) => { const set = (x) => (e) => { if (e.type === 'pointerdown') { e.preventDefault(); btn.focus({ preventScroll: true }); btn.setPointerCapture(e.pointerId); } btn.classList.toggle('down', x); on(x); }; btn.addEventListener('pointerdown', set(true)); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(k, set(false));
      btn.addEventListener('keydown', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { btn.classList.add('down'); on(true); } } }); btn.addEventListener('keyup', (e) => { if (['Space', 'Enter'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); btn.classList.remove('down'); on(false); } }); btn.addEventListener('contextmenu', (e) => e.preventDefault()); };
    const open = (...body) => { sheet.replaceChildren(...body.filter((x) => x instanceof Node)); sheet.hidden = false; $('button:not(.icon-btn), a', sheet)?.focus({ preventScroll: true }); };
    let photoTimer;
    const self = {
      el, open, close() { sheet.hidden = true; self.focusMain(); }, go: (n) => play(n).catch(broken), focusMain: () => main.focus({ preventScroll: true }), busy: () => !sheet.hidden,
      brief(which) { open(h('h2', null, t('قبل أن تبدأ', 'Before you start')), simGuide(which), h('div', { class: 'actions' }, h('button', { class: 'btn btn-coral', type: 'button', onclick: () => { sheet.hidden = true; self.focusMain(); } }, t('فهمت، ابدأ', 'Got it, start')))); },
      bind(game) { hold(main, (on) => (on ? game.press() : game.release())); const space = (on) => (e) => { if (e.code !== 'Space' || e.repeat || !sheet.hidden || e.target.closest?.('button,a,input,select,textarea')) return; e.preventDefault(); on ? game.press() : game.release(); }; el.keys = [space(true), space(false)]; addEventListener('keydown', el.keys[0]); addEventListener('keyup', el.keys[1]); const stop = game.stop; game.stop = () => { removeEventListener('keydown', el.keys[0]); removeEventListener('keyup', el.keys[1]); clearTimeout(photoTimer); stop(); }; },
      say(text, kind = '') { if (say.textContent !== text) say.textContent = text; say.className = `hud-say ${kind}`; }, main(label, mode = '') { if (main.textContent !== label) main.textContent = label; const c = `hud-main ${mode} ${main.classList.contains('down') ? 'down' : ''}`; if (main.className !== c) main.className = c; },
      meter(v, kind = 'good') { meter.hidden = v === null; if (v !== null) { bar.style.transform = `scaleX(${Math.min(1, v)})`; bar.className = kind; } }, progress(text) { prog.textContent = text; }, toast: (m) => toast(m), air(v) { air.hidden = false; airBar.style.transform = `scaleX(${Math.max(0, v)})`; airBar.className = v < 0.2 ? 'high' : 'good'; },
      list(rows) { items.hidden = false; items.replaceChildren(...rows.map(([label, done]) => h('li', { class: done ? 'done' : '' }, done ? icon('check') : h('i', { 'aria-hidden': 'true' }), label))); }, frame(on) { frame.hidden = !on; }, frameAt(x, y, locked) { frame.style.transform = `translate(${((x + 1) / 2) * el.clientWidth}px, ${((1 - y) / 2) * el.clientHeight}px) translate(-50%, -50%) scale(${locked ? 1 : 0.7})`; }, focus(label, done) { frame.classList.toggle('lock', Boolean(label) && !done); focus.textContent = label ? `${label}${done ? ' ✓' : ''}` : ''; },
      compass(angle, label) { compass.hidden = angle === null; if (angle !== null) { arrow.style.transform = `rotate(${angle}rad)`; if (way.textContent !== label) way.textContent = label; } },
      pads(rows) { pads.replaceChildren(...rows.map(([label, on, cls = '']) => { const b = h('button', { type: 'button', class: cls }, label); hold(b, on); return b; })); },
      card(title, text, buttons, latin) { open(h('h2', null, title), latin && h('p', { class: 'latin', lang: 'la', dir: 'ltr' }, latin), h('p', null, ...[text].flat()), h('div', { class: 'actions' }, buttons.map(([label, fn, first]) => h('button', { class: `btn ${first ? 'btn-coral' : 'btn-glass'}`, type: 'button', onclick: () => { const keep = sheet.firstChild; fn(); if (!first && sheet.firstChild === keep && sim.debug?.state === 'card') return; if (sheet.firstChild === keep) { sheet.hidden = true; self.focusMain(); } } }, label)))); },
      photo(src, title, text, latin) { clearTimeout(photoTimer); const card = h('figure', { class: 'hud-photo' }, h('img', { src, alt: title, width: 150, height: 150 }), h('figcaption', null, h('b', null, title), h('small', { lang: 'la', dir: 'ltr' }, latin), h('span', null, text))); $('.hud-photo', el)?.remove(); el.append(card); photoTimer = setTimeout(() => card.remove(), 6500); },
      finish({ title, text, photos = [] }) {
        self.say(''); self.main('', 'gone'); self.meter(null); pads.replaceChildren(); compass.hidden = frame.hidden = true; $('.hud-photo', el)?.remove(); world.sound.good();
        const offer = h('div', { class: 'offer' }, h('div', { class: 'skeleton sk-line' }));
        open(h('h2', null, title), h('p', null, text), photos.length && h('div', { class: 'album' }, photos.map((p, i) => h('a', { href: p.src, download: `aqaba-dive-${i + 1}.jpg`, title: t('حفظ الصورة', 'Save photo') }, h('img', { src: p.src, alt: p.name, width: 120, height: 120 }), h('span', null, p.name)))), offer, h('div', { class: 'actions' }, h('button', { class: 'btn btn-glass btn-small', type: 'button', onclick: () => play(name) }, t('مرة ثانية', 'Again')), h('button', { class: 'btn btn-glass btn-small', type: 'button', onclick: () => self.go('game') }, t('إلى لعبة صيّاد العقبة', 'To the Aqaba Fisher game')), h('button', { class: 'btn btn-glass btn-small', type: 'button', onclick: menu }, t('القائمة', 'Menu'))));
        bookable(s, offer);
      },
    };
    return self;
  }

  $$('[data-world]').forEach((b) => b.addEventListener('click', () => open(b.dataset.world).catch(broken)));
  $$('[data-sim]').forEach((b) => b.addEventListener('click', () => play(b.dataset.sim).catch(broken)));
  function broken(e) { busy.hidden = true; clear(); pick.hidden = false; toast(t('تعذّر تشغيل المشهد على هذا الجهاز. يمكنك الحجز مباشرة.', 'The scene could not start on this device. You can still book directly.'), true); throw e; }
  addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !sim) return; const x = $('.hud-sheet:not([hidden]) .gs-top .icon-btn'); x ? x.click() : menu(); });
  document.addEventListener('visibilitychange', () => { game?.pause(document.hidden); if (!world) return; document.hidden ? world.stop() : world.start(); });
  if (!canRun()) { for (const b of $$('[data-world]')) b.remove(); $$('[data-sim]').forEach((b) => { const s = SIMS[b.dataset.sim]; b.replaceWith(h('a', { href: link(`/experiences/${s.slug}`) }, [...b.childNodes])); }); $('.lead', pick).textContent = t('متصفحك لا يدعم الرسوم ثلاثية الأبعاد، لكن التجارب الحقيقية متاحة للحجز.', 'Your browser does not support 3D graphics, but the real experiences are open for booking.'); return; }
  addEventListener('pagehide', () => game?.store.flush());
  const query = new URLSearchParams(location.search), wanted = query.get('try');
  if (!wanted) menu().catch(broken); else if (query.has('old')) (SIMS[wanted] || wanted === 'fishing' ? play(wanted) : menu()).catch(broken); else open(wanted).catch(broken);
}

// The real trip behind a simulation: its price, the next free time and a button that opens the calendar.
async function bookable(s, box) {
  try {
    const [e, slots] = await Promise.all([api(`/experiences/${s.slug}`), api(`/experiences/${s.slug}/slots`)]), next = slots.find((x) => x.seats_left >= e.min_people);
    box.replaceChildren(...[h('h3', null, t('جرّبتها هنا، والآن عيشها في البحر', 'You tried it here. Now live it at sea'), ' ', e.is_demo && h('span', { class: 'demo' }, 'Demo')),
      h('p', null, t(e.title_ar, e.title_en), t('، ', ', '), h('b', null, `${jod(Number(e.price_jod))} ${t('للشخص', 'per person')}`)), next && h('p', { class: 'note' }, t(`أقرب موعد: ${fmtDate(next.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}، ${fmtTime(next.starts_at)}`, `Next time: ${fmtDate(next.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}, ${fmtTime(next.starts_at)}`)),
      h('a', { class: 'btn btn-coral', href: link(`/experiences/${s.slug}?book=1#book`) }, t('احجز موعداً وادفع', 'Book a time and pay')), s.also && h('a', { class: 'also', href: link(`/experiences/${s.also[0]}?book=1#book`) }, t(s.also[1], s.also[2]))].filter(Boolean));
  } catch { box.replaceChildren(h('a', { class: 'btn btn-coral', href: `${link('/experiences')}?q=${encodeURIComponent(t(...s.q))}` }, t('شاهد التجارب المتاحة', 'See available trips'))); }
}
