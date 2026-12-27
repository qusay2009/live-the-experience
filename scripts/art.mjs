// Original vector artwork: the reef in the "keep it alive" scene, and a cover for every activity that has no photo yet.
// Deterministic (seeded), so builds are repeatable. Everything here was drawn for this project; no licence is needed.
import { mkdirSync, writeFileSync } from 'node:fs';

const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const n = (x) => Math.round(x * 10) / 10;

// ---------- corals. Each uses currentColor, so CSS can bleach it.
export function branching(x, y, size, seed, { spread = 0.55, levels = 4, w = size / 10 } = {}) {
  const r = rng(seed); const byWidth = {};
  const grow = (px, py, a, len, lv, sw) => {
    const bend = (r() - 0.5) * 0.35, mx = px + Math.cos(a) * len * 0.5, my = py + Math.sin(a) * len * 0.5;
    const ex = px + Math.cos(a + bend) * len, ey = py + Math.sin(a + bend) * len;
    (byWidth[n(sw)] ??= []).push(`M${n(px)} ${n(py)}Q${n(mx)} ${n(my)} ${n(ex)} ${n(ey)}`);
    if (lv <= 0) return;
    const kids = lv > 2 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      let d = a + bend + (i - (kids - 1) / 2) * spread * (1.1 + r() * 0.5);
      d = Math.min(Math.max(d, -Math.PI + 0.25), -0.25);
      grow(ex, ey, d, len * (0.66 + r() * 0.16), lv - 1, sw * 0.74);
    }
  };
  grow(x, y, -Math.PI / 2, size * 0.3, levels, w);
  return `<g fill="none" stroke="currentColor" stroke-linecap="round">${Object.entries(byWidth).map(([sw, d]) => `<path stroke-width="${sw}" d="${d.join('')}"/>`).join('')}</g>`;
}
export function table(x, y, w, seed) {
  const r = rng(seed), h = w * 0.34; let bumps = '';
  for (let i = 0; i <= 16; i++) { const t = i / 16; bumps += `<circle cx="${n(x - w / 2 + t * w)}" cy="${n(y - h - Math.sin(t * Math.PI) * w * 0.05 - r() * 3)}" r="${n(w * (0.022 + r() * 0.018))}"/>`; }
  return `<g fill="currentColor"><path d="M${n(x - w * 0.05)} ${y}Q${n(x - w * 0.04)} ${n(y - h * 0.6)} ${n(x - w / 2)} ${n(y - h * 0.92)}Q${x} ${n(y - h * 1.3)} ${n(x + w / 2)} ${n(y - h * 0.92)}Q${n(x + w * 0.05)} ${n(y - h * 0.6)} ${n(x + w * 0.08)} ${y}Z"/>${bumps}</g><path d="M${n(x - w * 0.42)} ${n(y - h * 0.86)}Q${x} ${n(y - h * 0.66)} ${n(x + w * 0.42)} ${n(y - h * 0.86)}" fill="none" stroke="#021c2a" stroke-opacity=".22" stroke-width="3"/>`;
}
export function brain(x, y, rad, seed) {
  const r = rng(seed); let lines = '';
  for (let k = 1; k <= 4; k++) {
    const q = rad * (k / 5); let d = '';
    for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI, wob = (i % 2 ? 1 : -1) * rad * 0.035 + (r() - 0.5) * 2; d += `${i ? 'L' : 'M'}${n(x + Math.cos(a) * (q + wob) * 1.12)} ${n(y + Math.sin(a) * (q + wob) * 0.86 - 1)}`; }
    lines += d;
  }
  return `<path d="M${n(x - rad * 1.16)} ${y}C${n(x - rad * 1.2)} ${n(y - rad * 1.1)} ${n(x + rad * 1.2)} ${n(y - rad * 1.1)} ${n(x + rad * 1.16)} ${y}Z" fill="currentColor"/><path d="${lines}" fill="none" stroke="#021c2a" stroke-opacity=".28" stroke-width="${n(rad * 0.06)}" stroke-linejoin="round" stroke-linecap="round"/>`;
}
export function tubes(x, y, size, seed, count = 5) {
  const r = rng(seed); let s = '';
  for (let i = 0; i < count; i++) { const h = size * (0.5 + r() * 0.5), w = size * 0.15, cx = x + (i - (count - 1) / 2) * w * 1.05, lean = (i - (count - 1) / 2) * size * 0.05;
    s += `<path d="M${n(cx - w * 0.36)} ${y}L${n(cx + lean - w * 0.5)} ${n(y - h)}h${n(w)}L${n(cx + w * 0.36)} ${y}Z" fill="currentColor"/><ellipse cx="${n(cx + lean)}" cy="${n(y - h)}" rx="${n(w * 0.5)}" ry="${n(w * 0.2)}" fill="#021c2a" fill-opacity=".4"/>`; }
  return s;
}
export function anemone(x, y, size, seed) {
  const r = rng(seed); let d = '';
  for (let i = 0; i < 15; i++) { const t = i / 14 - 0.5, h = size * (0.6 + r() * 0.35); d += `M${n(x + t * size * 0.7)} ${y}q${n(t * size * 0.5 + (r() - 0.5) * 12)} ${n(-h * 0.6)} ${n(t * size * 0.75)} ${n(-h)}`; }
  return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${n(size * 0.075)}" stroke-linecap="round"/>`;
}

// ---------- animals and things
export const fish = {
  clown: (c = '#ff6b4a') => `<path d="M-34 0C-20 -19 14 -20 30 0C14 20 -20 19 -34 0Z" fill="${c}"/><path d="M-30 0L-46 -13Q-41 0 -46 13Z" fill="${c}"/><path d="M-8 -14Q0 -26 12 -14ZM-6 14Q0 24 8 14Z" fill="${c}"/><path d="M13 -13Q7 0 13 13L18 11Q13 0 18 -11ZM-8 -16Q-14 0 -8 16L-1 16.5Q-7 0 -1 -16.5ZM-28 -7Q-25 0 -28 7L-24 10Q-21 0 -24 -10Z" fill="#fff"/><circle cx="22" cy="-4" r="2.6" fill="#04202f"/>`,
  butterfly: () => `<path d="M-24 0C-20 -30 10 -30 24 -5L33 0L24 5C10 30 -20 30 -24 0Z" fill="#ffd34f"/><path d="M-22 -4L-38 -11V11L-22 4Z" fill="#fff4d6"/><path d="M12 -20Q18 0 12 20L18 14Q22 0 18 -14Z" fill="#04202f"/><path d="M-14 -20L4 22M-6 -23L10 16" stroke="#04202f" stroke-opacity=".35" stroke-width="2"/><circle cx="17" cy="-4" r="2.4" fill="#fff"/><circle cx="17.5" cy="-4" r="1.3" fill="#04202f"/>`,
  tang: () => `<path d="M-28 0C-20 -22 14 -21 30 0C14 21 -20 22 -28 0Z" fill="#2f6fe0"/><path d="M-25 0L-40 -13V13Z" fill="#ffd34f"/><path d="M-18 -10Q2 -18 18 -6Q4 -6 0 4Q-10 2 -18 -10Z" fill="#04202f" fill-opacity=".55"/><circle cx="21" cy="-3" r="2.5" fill="#fff"/><circle cx="21.6" cy="-3" r="1.4" fill="#04202f"/>`,
  tiny: (c = '#ff9a6b') => `<path d="M-9 0Q0 -6 10 0Q0 6 -9 0L-15 -5V5Z" fill="${c}"/>`,
};
export const turtle = `<g><path d="M30 -8Q56 -40 74 -34Q62 -14 38 2Z" fill="#5f8f6b"/><path d="M26 14Q42 38 58 38Q54 20 38 8Z" fill="#5f8f6b"/><path d="M-40 -8Q-58 -26 -66 -20Q-58 -8 -44 0ZM-38 10Q-54 24 -60 18Q-54 8 -42 4Z" fill="#5f8f6b"/><ellipse cx="58" cy="-2" rx="15" ry="10" fill="#7aa884"/><circle cx="64" cy="-5" r="2" fill="#04202f"/><path d="M-46 2C-38 -34 34 -36 46 -2C36 22 -34 24 -46 2Z" fill="#8a6a3f"/><path d="M-26 -2L-12 -18L8 -19L22 -4L8 11L-14 11ZM-12 -18L-18 -25M8 -19L14 -26M22 -4L42 -6M8 11L12 18M-14 11L-20 17M-26 -2L-44 1" fill="none" stroke="#e9d9bd" stroke-opacity=".6" stroke-width="2.4"/></g>`;
const diver = `<g stroke-linecap="round" stroke-linejoin="round"><path d="M-58 6L-92 -8M-58 14L-94 22" stroke="#ff6b4a" stroke-width="11"/><path d="M-6 6L-60 8M-6 12L-58 16" stroke="#04202f" stroke-width="15"/><path d="M-10 8L36 2" stroke="#04202f" stroke-width="27"/><path d="M-14 -13L26 -17" stroke="#ffd34f" stroke-width="14"/><path d="M30 8L58 26L78 20" stroke="#04202f" stroke-width="10" fill="none"/><circle cx="56" cy="-4" r="15" fill="#e2b48c"/><path d="M44 -12Q56 -26 68 -12L66 -4H48Z" fill="#04202f"/><rect x="58" y="-10" width="15" height="11" rx="4" fill="#7fdbda" stroke="#ff6b4a" stroke-width="3"/><path d="M68 6Q60 22 30 -12" fill="none" stroke="#33586b" stroke-width="4"/></g>`;
const person = (c, x = 0, y = 0, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="-64" r="11" fill="#c98f66"/><path d="M-13 -48Q0 -54 13 -48L16 -8H-16Z" fill="${c}"/><path d="M-9 -8V20M9 -8V20" stroke="#04384f" stroke-width="11" stroke-linecap="round"/></g>`;
const boat = (hull = '#fff', stripe = '#ff6b4a') => `<path d="M-120 0H128Q112 44 78 46H-84Q-112 40 -120 0Z" fill="${hull}"/><path d="M-116 12H122L118 22H-112Z" fill="${stripe}"/><path d="M-60 0V-40H48L70 0Z" fill="#0b5f83"/><path d="M-50 -8V-32H-20V-8ZM-12 -8V-32H18V-8ZM26 -8V-32H44L57 -8Z" fill="#bdf0ee"/><path d="M-78 -40H66V-48H-78Z" fill="${hull}"/>`;
const bubbles = (x, y, r) => Array.from({ length: 7 }, (_, i) => `<circle cx="${n(x + (r() - 0.5) * 26)}" cy="${n(y - i * 24 - r() * 10)}" r="${n(2 + r() * 5)}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>`).join('');

// ---------- scenes, 800 x 600
const W = 800, H = 600;
const ridge = (y, amp, seed, fill) => { const r = rng(seed); let d = `M0 ${y}`; for (let x = 0; x <= W; x += 50) d += `L${x} ${n(y - r() * amp - Math.sin(x / 140 + seed) * amp * 0.45)}`; return `<path d="${d}V${H}H0Z" fill="${fill}"/>`; };
const wave = (y, fill, o = 1, ph = 0) => { let d = `M0 ${y}`; for (let x = 0; x < W; x += 80) d += `q20 ${ph ? 9 : -9} 40 0t40 0`; return `<path d="${d}V${H}H0Z" fill="${fill}" fill-opacity="${o}"/>`; };
const SKY = { day: ['#9fe3ea', '#f6efe2', '#fff6dc'], sunset: ['#ff8a5c', '#ffd9a0', '#fff1c9'], dawn: ['#5a86b8', '#ffc7a6', '#fff1c9'], night: ['#04202f', '#0b5f83', '#f4ead9'] };
function surface(id, sky, body, seed, { sea = true, ground = '' } = {}) {
  const [a, b, sun] = SKY[sky]; const hill = sky === 'night' ? ['#06324a', '#042739'] : sky === 'day' ? ['#c99b7c', '#a87358'] : ['#b8604a', '#8d4238'];
  return `<defs><linearGradient id="${id}s" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="${id}w" x2="0" y2="1"><stop stop-color="#1fb5b5"/><stop offset="1" stop-color="#073b55"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id}s)"/><circle cx="590" cy="${sky === 'day' ? 120 : 236}" r="${sky === 'night' ? 34 : 56}" fill="${sun}"/>${ridge(330, 90, seed, hill[0])}${ridge(362, 60, seed + 9, hill[1])}${sea ? `<rect y="350" width="${W}" height="250" fill="url(#${id}w)"/>${wave(352, '#7fdbda', 0.55)}` : ground}${body}`;
}
function under(id, body, seed, { floor = true } = {}) {
  const r = rng(seed);
  const corals = !floor ? '' : [
    ['#ff6b4a', branching(90, 580, 250, seed + 1)], ['#ffb14a', brain(270, 588, 58, seed + 2)], ['#c86bd1', branching(705, 580, 270, seed + 3)],
    ['#f2598b', tubes(570, 588, 110, seed + 4)], ['#7fdbda', anemone(400, 590, 92, seed + 5)],
  ].map(([c, s]) => `<g color="${c}">${s}</g>`).join('');
  const rays = [140, 330, 520, 690].map((x) => `<path d="M${x} 0L${x - 130} ${H}H${x - 20}L${x + 46} 0Z" fill="#fff" fill-opacity=".07"/>`).join('');
  const school = Array.from({ length: 9 }, () => `<g transform="translate(${n(80 + r() * 260)} ${n(90 + r() * 120)}) scale(${n(0.9 + r() * 0.5)})">${fish.tiny()}</g>`).join('');
  return `<defs><linearGradient id="${id}u" x2="0" y2="1"><stop stop-color="#3cc7c5"/><stop offset=".5" stop-color="#0b7d9b"/><stop offset="1" stop-color="#05354d"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id}u)"/>${rays}${school}${floor ? `<path d="M0 560Q200 520 400 556T800 540V600H0Z" fill="#e9d9bd" fill-opacity=".55"/>` : ''}${corals}${body}${bubbles(480, 230, r)}`;
}
const at = (x, y, s, g, extra = '') => `<g transform="translate(${x} ${y}) scale(${s})${extra}">${g}</g>`;
const sandGround = `<path d="M0 380Q300 350 800 392V600H0Z" fill="#f0dfbf"/><path d="M0 470Q300 430 800 480V600H0Z" fill="#e4cda3"/>`;
const room = (id, body) => `<defs><linearGradient id="${id}r" x2="1" y2="1"><stop stop-color="#0b5f83"/><stop offset="1" stop-color="#04384f"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#${id}r)"/><path d="M250 330V170Q250 60 400 60T550 170V330Z" fill="#7fdbda" fill-opacity=".35"/><path d="M250 280q25 -9 50 0t50 0t50 0t50 0t50 0t50 0V330H250Z" fill="#7fdbda" fill-opacity=".7"/><rect y="430" width="${W}" height="170" fill="#c98f5c"/><rect y="430" width="${W}" height="14" fill="#e6b782"/>${body}`;
const palm = (x, y, s) => at(x, y, s, `<path d="M0 0Q14 -80 4 -160" stroke="#8a5a3c" stroke-width="14" fill="none"/><path d="M4 -160Q-60 -200 -104 -140Q-50 -168 4 -160Q-50 -140 -70 -80Q-20 -130 4 -160Q60 -205 112 -146Q54 -168 4 -160Q56 -140 78 -84Q30 -130 4 -160Q4 -210 40 -232Q4 -222 4 -160Z" fill="#1c7a5e"/>`);
const plate = `<ellipse rx="150" ry="42" fill="#fff"/><ellipse rx="118" ry="30" fill="#f4ead9"/><path d="M-96 -4Q0 -76 96 -4Q0 22 -96 -4Z" fill="#e8a13c"/>${at(4, -26, 1.7, `<path d="M-34 0C-20 -17 14 -18 30 0C14 18 -20 17 -34 0L-50 -13V13Z" fill="#cf6a3a"/><path d="M-14 -8L-8 8M-2 -10L4 9M10 -8L14 6" stroke="#7c3517" stroke-width="3"/><circle cx="20" cy="-3" r="2.6" fill="#04202f"/>`)}<path d="M70 -14a16 16 0 0 1 32 4Z" fill="#ffd34f"/>`;

export const covers = {
  hero: (i) => under(i, at(400, 120, 0.95, diver) + at(150, 330, 0.8, turtle), 7),
  'reef-dive': (i) => under(i, at(470, 280, 1.5, diver) + at(210, 380, 1.2, fish.butterfly()), 11),
  'dive-lesson': (i) => under(i, at(330, 250, 1.15, diver) + at(560, 320, 1.15, diver) + at(170, 420, 0.9, fish.clown()), 22),
  'boat-trip': (i) => surface(i, 'day', at(400, 372, 1.7, boat()) + `<path d="M0 440q40 -10 80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0V600H0Z" fill="#0b7d9b" fill-opacity=".72"/>` + `<g color="#ff6b4a">${branching(200, 600, 130, 3)}</g><g color="#ffb14a">${brain(600, 602, 46, 5)}</g>` + at(410, 540, 1, fish.tang()), 4),
  'launch-cruise': (i) => surface(i, 'sunset', at(360, 392, 1.5, boat('#fff', '#073b55')) + wave(456, '#073b55', 0.6), 14),
  fishing: (i) => surface(i, 'dawn', at(340, 400, 1.5, `<path d="M-120 -6Q0 26 124 -14Q100 40 60 42H-70Q-108 34 -120 -6Z" fill="#1c7a8f"/><path d="M-116 4Q0 34 118 -4" stroke="#ffd34f" stroke-width="6" fill="none"/>${person('#ff6b4a', 10, 6, 0.9)}<path d="M22 -34L112 -96" stroke="#5b3a26" stroke-width="4"/><path d="M112 -96V70" stroke="#fff" stroke-width="1.4"/>`) + wave(462, '#073b55', 0.55), 31),
  'jet-ski': (i) => surface(i, 'day', at(400, 420, 1.9, `<path d="M-92 14Q-40 -6 10 -10L60 -34L74 -28L62 -6Q104 2 112 14Q70 34 -80 30Z" fill="#ff6b4a"/><path d="M-84 20Q0 32 108 16L96 28Q0 42 -78 30Z" fill="#fff"/><g transform="translate(-6 -6)"><circle cx="8" cy="-68" r="11" fill="#c98f66"/><path d="M-12 -4L-6 -52Q8 -58 16 -48L14 -4Z" fill="#ffd34f"/><path d="M12 -42L62 -26" stroke="#c98f66" stroke-width="8" stroke-linecap="round"/><path d="M0 -4L28 8" stroke="#04384f" stroke-width="13" stroke-linecap="round"/></g>`) + `<path d="M30 470Q160 380 250 470T420 490Q220 560 30 520Z" fill="#fff" fill-opacity=".85"/>` + wave(500, '#0b5f83', 0.55), 8),
  'banana-boat': (i) => surface(i, 'day', at(390, 430, 1.7, `<path d="M-140 4Q0 44 146 -26Q152 -10 136 6Q20 74 -132 34Q-156 22 -140 4Z" fill="#ffd34f"/><path d="M-130 22Q10 62 140 -8" stroke="#e8a13c" stroke-width="5" fill="none"/>${[-84, -34, 16, 66].map((x, k) => person(['#ff6b4a', '#12a5a8', '#c86bd1', '#0b5f83'][k], x, 12 - Math.abs(k) * 6, 0.72)).join('')}`) + wave(500, '#0b5f83', 0.6), 18),
  parasailing: (i) => surface(i, 'day', at(330, 170, 1.7, `<path d="M-100 0A100 74 0 0 1 100 0Q84 -16 66 0Q50 -16 33 0Q16 -16 0 0Q-16 -16 -33 0Q-50 -16 -66 0Q-84 -16 -100 0Z" fill="#ff6b4a"/><path d="M-33 0A46 74 0 0 1 0 -74A46 74 0 0 1 33 0Q16 -16 0 0Q-16 -16 -33 0Z" fill="#ffd34f"/><path d="M-100 0L-4 78M-33 0L-3 78M33 0L3 78M100 0L4 78" stroke="#04384f" stroke-width="1.6"/>${at(0, 122, 0.55, person('#12a5a8'))}`) + `<path d="M340 372L600 440" stroke="#04384f" stroke-width="2"/>` + at(650, 440, 0.7, boat()) + wave(474, '#0b5f83', 0.6), 21),
  'group-cruise': (i) => surface(i, 'day', at(400, 384, 1.9, boat() + [-60, -28, 6, 38].map((x, k) => person(['#ff6b4a', '#ffd34f', '#12a5a8', '#c86bd1'][k], x, -58, 0.55)).join('')) + wave(464, '#0b5f83', 0.6), 27),
  'marine-life': (i) => under(i, at(430, 270, 2.1, turtle) + at(190, 400, 1, fish.tang()), 33),
  cleanup: (i) => under(i, at(360, 270, 1.4, diver) + at(520, 390, 1, `<path d="M-36 -30H36L28 46H-28Z" fill="#fff" fill-opacity=".25" stroke="#fff" stroke-width="3"/><path d="M-36 -30L28 46M-14 -30L30 20M36 -30L-28 46M14 -30L-30 20" stroke="#fff" stroke-width="2" stroke-opacity=".7"/><rect x="-14" y="-6" width="14" height="34" rx="5" fill="#7fdbda"/><rect x="4" y="4" width="14" height="24" rx="3" fill="#ff6b4a"/>`), 44),
  'coral-closeup': (i) => under(i, `<g color="#ff6b4a">${branching(400, 600, 560, 77, { levels: 5 })}</g>` + at(250, 230, 1.3, fish.clown()) + at(590, 180, 1.1, fish.butterfly()), 55),
  biodiversity: (i) => under(i, at(230, 250, 1.7, fish.butterfly()) + at(450, 180, 1.6, fish.tang()) + at(560, 350, 1.7, fish.clown()) + at(330, 390, 1, turtle), 66),
  buoyancy: (i) => under(i, at(400, 260, 1.8, diver) + `<path d="M150 390H650" stroke="#ffd34f" stroke-width="4" stroke-dasharray="14 12"/>`, 88),
  'beach-initiative': (i) => surface(i, 'day', palm(130, 470, 1.5) + person('#ff6b4a', 380, 500, 1.6) + person('#12a5a8', 500, 510, 1.5) + at(610, 500, 1.4, `<path d="M-30 -44Q0 -58 30 -44L36 20Q0 34 -36 20Z" fill="#0b5f83"/><path d="M-10 -52L0 -70L10 -52Z" fill="#0b5f83"/>`), 37, { sea: false, ground: `<rect y="340" width="800" height="90" fill="#12a5a8"/>${sandGround}` }),
  awareness: (i) => room(i, at(400, 420, 1, `<path d="M-190 -200H190V-20H-190Z" fill="#fff"/><path d="M-170 -60Q-90 -120 -20 -70T170 -90V-40H-170Z" fill="#12a5a8"/><path d="M-120 -180H-60V-90H-120ZM-50 -160H0V-90H-50Z" fill="#c99b7c"/><path d="M10 -150Q70 -170 110 -100" stroke="#ff6b4a" stroke-width="6" stroke-dasharray="4 14" stroke-linecap="round" fill="none"/>`) + person('#ff6b4a', 150, 520, 1.5) + person('#ffd34f', 660, 520, 1.4)),
  'local-food': (i) => room(i, at(400, 500, 1.6, plate) + at(130, 490, 1, `<path d="M-30 -60H30L22 20H-22Z" fill="#e0b04a"/><path d="M30 -46Q58 -30 24 -6" stroke="#e0b04a" stroke-width="8" fill="none"/>`)),
  'fisherman-day': (i) => surface(i, 'dawn', at(300, 470, 1.4, `<path d="M-120 -6Q0 26 124 -14Q100 40 60 42H-70Q-108 34 -120 -6Z" fill="#ff6b4a"/><path d="M-116 4Q0 34 118 -4" stroke="#fff" stroke-width="6" fill="none"/>`) + person('#073b55', 560, 500, 1.7) + `<path d="M470 420Q560 500 690 430L720 540Q590 590 450 530Z" fill="none" stroke="#fff" stroke-width="3"/><path d="M490 440L700 540M540 460L640 560M600 470L520 560M660 445L590 565" stroke="#fff" stroke-width="2" stroke-opacity=".8"/>`, 40, { sea: false, ground: `<rect y="340" width="800" height="130" fill="#12a5a8"/><path d="M0 460H800V600H0Z" fill="#d9b98a"/>` }),
  'maritime-trades': (i) => surface(i, 'day', at(380, 470, 1.8, `<path d="M-130 -30Q0 20 134 -44Q110 40 60 44H-76Q-116 30 -130 -30Z" fill="#c98f5c"/><path d="M-120 -8Q0 34 122 -18M-108 14Q0 46 104 8" stroke="#8a5a3c" stroke-width="4" fill="none"/><path d="M-70 44L-96 78M50 44L78 78" stroke="#5b3a26" stroke-width="10"/>`) + person('#12a5a8', 680, 520, 1.6), 46, { sea: false, ground: sandGround }),
  pottery: (i) => room(i, at(400, 520, 1.7, `<path d="M-60 0H60L50 16H-50Z" fill="#8a5a3c"/><path d="M-30 0C-78 -40 -52 -96 -22 -104V-122H22V-104C52 -96 78 -40 30 0Z" fill="#cf6a3a"/><path d="M-52 -58q13 -12 26 0t26 0t26 0t26 0" stroke="#7fdbda" stroke-width="6" fill="none"/><path d="M-46 -34H46" stroke="#fff" stroke-width="3" stroke-opacity=".6"/>`) + at(160, 500, 1, `<path d="M-24 0C-54 -30 -30 -60 -14 -66V-78H14V-66C30 -60 54 -30 24 0Z" fill="#12a5a8"/>`) + at(640, 500, 1.1, `<path d="M-40 -40H40Q36 0 0 0T-40 -40Z" fill="#ffb14a"/>`)),
  cooking: (i) => room(i, at(400, 490, 1.5, `<path d="M-96 -60H96V-6Q92 30 0 30T-96 -6Z" fill="#33586b"/><ellipse cy="-60" rx="96" ry="22" fill="#e8a13c"/><path d="M-96 -46H-124M96 -46H124" stroke="#04202f" stroke-width="10" stroke-linecap="round"/><path d="M-30 -96q-12 -18 0 -34t0 -34M20 -96q-12 -18 0 -34t0 -34" stroke="#fff" stroke-opacity=".6" stroke-width="5" fill="none" stroke-linecap="round"/>`)),
  community: (i) => surface(i, 'night', [180, 300, 500, 620].map((x, k) => person(['#ff6b4a', '#ffd34f', '#12a5a8', '#c86bd1'][k], x, 520, 1.4)).join('') + at(400, 520, 1.2, `<path d="M-40 20H40L26 0H-26Z" fill="#8a5a3c"/><path d="M-24 2Q-30 -40 0 -76Q30 -40 24 2Z" fill="#ff6b4a"/><path d="M-11 2Q-14 -20 0 -42Q14 -20 11 2Z" fill="#ffd34f"/>`), 51, { sea: false, ground: `<rect y="340" width="800" height="90" fill="#0b5f83"/><path d="M0 410Q300 390 800 420V600H0Z" fill="#7a6248"/>` }),
  'city-tour': (i) => surface(i, 'day', at(400, 470, 1.35, `<path d="M-220 0V-130H-200V-146H-176V-130H-150V-146H-126V-130H-90V-196H-66V-212H-40V-196H40V-212H66V-196H90V-130H126V-146H150V-130H176V-146H200V-130H220V0Z" fill="#c99b7c"/><path d="M-44 0V-90A44 48 0 0 1 44 -90V0Z" fill="#5b3a26"/><path d="M-90 -196V0M90 -196V0" stroke="#a87358" stroke-width="5"/>`) + palm(90, 520, 1.3) + palm(730, 520, 1.1), 60, { sea: false, ground: sandGround }),
  'family-beach': (i) => surface(i, 'day', at(250, 500, 1.6, `<path d="M0 0V-150" stroke="#8a5a3c" stroke-width="7"/><path d="M-100 -120A100 84 0 0 1 100 -120Z" fill="#ff6b4a"/><path d="M-34 -120Q-30 -190 0 -204Q30 -190 34 -120Z" fill="#fff"/>`) + person('#12a5a8', 470, 520, 1.5) + person('#ffd34f', 550, 526, 1) + at(660, 530, 1.1, `<path d="M-50 0V-40H-36V-54H-20V-40H20V-54H36V-40H50V0Z" fill="#d6b47c"/>`), 71, { sea: false, ground: `<rect y="340" width="800" height="100" fill="#12a5a8"/>${sandGround}` }),
  'wadi-rum': (i) => `<defs><linearGradient id="${i}s" x2="0" y2="1"><stop stop-color="#7cc4dc"/><stop offset="1" stop-color="#ffe0b8"/></linearGradient></defs><rect width="800" height="600" fill="url(#${i}s)"/><path d="M0 400V210L60 170L130 190L170 130L250 150L300 240L340 400Z" fill="#b8604a"/><path d="M430 400L460 260L520 200L560 120L640 100L700 160L760 150L800 220V400Z" fill="#a34e3a"/><path d="M60 170L80 400M170 130L190 400M560 120L550 400M640 100L660 400" stroke="#7d3528" stroke-opacity=".4" stroke-width="8"/><path d="M0 390Q400 350 800 396V600H0Z" fill="#e08a5a"/><path d="M0 480Q300 420 800 500V600H0Z" fill="#cf6a3a"/>` + at(400, 480, 1.4, `<path d="M-90 0V-34H-70L-52 -66H40L58 -34H92V0Z" fill="#f4ead9"/><path d="M-60 -36L-46 -58H-10V-36ZM0 -36V-58H34L46 -36Z" fill="#0b5f83"/><circle cx="-52" cy="4" r="19" fill="#04202f"/><circle cx="54" cy="4" r="19" fill="#04202f"/><circle cx="-52" cy="4" r="7" fill="#e9d9bd"/><circle cx="54" cy="4" r="7" fill="#e9d9bd"/>`),
  'culture-night': (i) => surface(i, 'night', at(400, 500, 1.7, `<path d="M-70 -20A70 44 0 0 0 70 -20Z" fill="#c98f5c"/><path d="M-60 -20L-84 -170M60 -20L84 -170M-92 -166H92" stroke="#8a5a3c" stroke-width="10" stroke-linecap="round"/><path d="M-40 -166L-14 -6M-20 -166L-7 -6M0 -166V-6M20 -166L7 -6M40 -166L14 -6" stroke="#f4ead9" stroke-width="2.4"/>`), 80, { sea: false, ground: `<rect y="340" width="800" height="110" fill="#0b5f83"/><path d="M0 440Q300 410 800 450V600H0Z" fill="#7a6248"/>` }),
  hike: (i) => surface(i, 'dawn', `<path d="M0 600V430Q160 360 300 300L420 270L470 300Q520 420 640 600Z" fill="#6d3a2f"/>` + person('#ff6b4a', 380, 262, 1.1) + person('#ffd34f', 300, 288, 0.95), 90),
  custom: (i) => under(i, at(420, 260, 1.7, fish.clown()) + at(230, 350, 1.2, fish.tang()), 99),
};

// ---------- the interactive reef, 1200 x 520
export function reefScene() {
  const L = [
    ['far', '#2b8f9e', branching(150, 470, 170, 1) + branching(1050, 470, 190, 2) + branching(620, 470, 150, 9)],
    ['a', '#ff6b4a', branching(210, 505, 330, 12, { levels: 5, spread: 0.6 })],
    ['b', '#ffb14a', brain(420, 508, 74, 13)],
    ['c', '#f2598b', tubes(545, 510, 150, 14, 6)],
    ['d', '#c86bd1', branching(1010, 505, 350, 15, { levels: 5, spread: 0.62 })],
    ['e', '#7ed957', table(760, 508, 250, 16)],
    ['f', '#ff8f6b', anemone(645, 512, 110, 17)],
    ['g', '#ffd34f', branching(870, 512, 130, 18, { spread: 0.8 })],
    ['h', '#f2598b', brain(1130, 512, 52, 19)],
    ['i', '#58d0c9', branching(60, 512, 150, 20, { spread: 0.7 })],
  ];
  const swim = [['clown', 640, 372, 0.8], ['butterfly', 340, 170, 0.95], ['tang', 860, 190, 1], ['clown', 500, 300, 0.6], ['butterfly', 1080, 120, 0.7]];
  const school = rng(5);
  return `<svg class="reef" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax slice" role="img" aria-labelledby="reef-title"><title id="reef-title">[[مشهد مرسوم لشعاب مرجانية يتغير لونها حسب اختياراتك|A drawn reef whose colours change with your choices]]</title>
<path class="reef-sand" d="M0 492Q300 462 620 488T1200 480V520H0Z"/>
${L.map(([k, c, s]) => `<g class="coral coral-${k}" color="${c}">${s}</g>`).join('\n')}
<g class="reef-fish">${swim.map(([k, x, y, s], i) => `<g transform="translate(${x} ${y})"><g class="swim swim-${i}"><g transform="scale(${s})">${fish[k]()}</g></g></g>`).join('')}
<g transform="translate(0 0)"><g class="swim swim-school">${Array.from({ length: 14 }, () => `<g transform="translate(${n(420 + school() * 260)} ${n(80 + school() * 110)})">${fish.tiny('#ff9a6b')}</g>`).join('')}</g></g>
<g transform="translate(200 110)"><g class="swim swim-turtle"><g transform="scale(1.05)">${turtle}</g></g></g></g>
</svg>`;
}

export function writeArt(outDir) {
  mkdirSync(outDir, { recursive: true });
  for (const [key, draw] of Object.entries(covers)) writeFileSync(`${outDir}/${key}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${draw('g')}</svg>`);
}
