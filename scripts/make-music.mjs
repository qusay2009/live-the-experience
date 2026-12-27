// Writes the original background tunes of the virtual world: plucked strings (Karplus-Strong), a breathy flute, hand drums and claps.
// Everything is composed and synthesised here; nothing is sampled or taken from a song. Needs ffmpeg. Run: node scripts/make-music.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const R = 44100, OUT = 'src/static/music';
const SCALE = [0, 1.5, 3, 5, 7, 8, 10]; // Bayati on D: the second degree lies between E flat and E
const hz = (deg, root = 146.83) => root * 2 ** ((SCALE[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7)) / 12);
const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function studio(seconds) {
  const n = Math.ceil(seconds * R), L = new Float32Array(n), S = new Float32Array(n), wetL = new Float32Array(n), wetR = new Float32Array(n), r = rand(77);
  const mix = (i, v, pan, wet) => { const k = ((i % n) + n) % n; L[k] += v * (1 - pan); S[k] += v * (1 + pan); wetL[k] += v * wet; wetR[k] += v * wet; }; // notes that ring past the end wrap round, so the loop has no gap
  return { r,
    pluck(at, f, vol, { pan = 0, long = 1.6, soft = 0.5, wet = 0.25 } = {}) { const N = Math.round(R / f), buf = Float32Array.from({ length: N }, () => r() * 2 - 1); for (let k = 0; k < 2; k++) for (let i = 1; i < N; i++) buf[i] = buf[i] * (1 - soft * 0.6) + buf[i - 1] * soft * 0.6; const o = Math.round(at * R), len = Math.round(long * R), damp = 0.9965 - f * 0.000004; let p = 0, last = 0; for (let i = 0; i < len; i++) { const v = buf[p]; buf[p] = (v + last) * 0.5 * damp; last = v; p = (p + 1) % N; mix(o + i, v * vol * Math.min(1, (len - i) / 4000), pan, wet); } },
    flute(at, f, len, vol, { pan = 0.15, wet = 0.6, from = f } = {}) { const o = Math.round(at * R), n0 = Math.round(len * R); let a = 0, air = 0; for (let i = 0; i < n0; i++) { const k = i / n0, t = i / R, env = Math.min(1, t / 0.09) * Math.min(1, (len - t) / 0.16), vib = 1 + 0.006 * Math.sin(t * 34) * Math.min(1, t / 0.4), F = (from + (f - from) * Math.min(1, t / 0.07)) * vib; a += (2 * Math.PI * F) / R; air = air * 0.86 + (r() * 2 - 1) * 0.14; mix(o + i, (Math.sin(a) + 0.32 * Math.sin(a * 2) + 0.12 * Math.sin(a * 3) + air * 0.55) * vol * env * (1 - 0.15 * k), pan, wet); } },
    pad(at, f, len, vol, pan = 0) { const o = Math.round(at * R), n0 = Math.round(len * R); for (let i = 0; i < n0; i++) { const t = i / R, env = Math.sin(Math.PI * Math.min(1, i / n0)) ** 0.8; let v = 0; for (const d of [-0.35, 0, 0.42]) v += Math.sin(2 * Math.PI * (f + d) * t) + 0.35 * Math.sin(4 * Math.PI * (f + d * 0.7) * t + 1); mix(o + i, v * vol * env, pan, 0.8); } },
    dum(at, vol) { const o = Math.round(at * R); let a = 0; for (let i = 0; i < R * 0.32; i++) { const t = i / R; a += (2 * Math.PI * (62 + 74 * Math.exp(-t * 34))) / R; mix(o + i, (Math.sin(a) * Math.exp(-t * 11) + (r() * 2 - 1) * Math.exp(-t * 150) * 0.3) * vol, -0.05, 0.12); } },
    tak(at, vol, tone = 1) { const o = Math.round(at * R); let y = 0, z = 0; for (let i = 0; i < R * 0.12; i++) { const t = i / R, w = r() * 2 - 1; y += 0.62 * (w - y); z += 0.18 * (y - z); mix(o + i, ((y - z) * 1.1 + Math.sin(2 * Math.PI * 410 * tone * t) * 0.35) * Math.exp(-t * 42) * vol, 0.2, 0.2); } },
    clap(at, vol) { for (const d of [0, 0.011, 0.019]) { const o = Math.round((at + d + r() * 0.004) * R); let y = 0, z = 0; for (let i = 0; i < R * 0.1; i++) { const t = i / R, w = r() * 2 - 1; y += 0.34 * (w - y); z += 0.11 * (y - z); mix(o + i, (y - z) * 2 * Math.exp(-t * 48) * vol, -0.3 + d * 30, 0.45); } } },
    save(name) { // a small room, then a gentle limit
      for (const [wet, out, taps] of [[wetL, L, [1557, 1617, 1491, 1422, 1277]], [wetR, S, [1580, 1640, 1514, 1445, 1300]]]) for (const d of taps) { const b = new Float32Array(d); let p = 0, low = 0; for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const v = b[p]; low = v * 0.72 + low * 0.28; b[p] = wet[i] * 0.2 + low * 0.8; p = (p + 1) % d; if (pass) out[i] += v * 0.32; } }
      let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(S[i])); const pcm = new Int16Array(n * 2), g = 1.35 / top; for (let i = 0; i < n; i++) { pcm[i * 2] = Math.tanh(L[i] * g) * 30000; pcm[i * 2 + 1] = Math.tanh(S[i] * g) * 30000; }
      const raw = `/tmp/${name}.raw`; writeFileSync(raw, new Uint8Array(pcm.buffer)); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(R), '-ac', '2', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '96k', `${OUT}/${name}.mp3`]); rmSync(raw); } };
}
mkdirSync(OUT, { recursive: true });
const X = null;
// Each phrase is two bars of eight eighth notes. X rests.
function tune({ name, bpm, form, phrases, beat, lead = 'pluck', clap = false, bass = true, flute = [] }) {
  const e = 30 / bpm, s = studio(form.length * 16 * e), { r } = s;
  form.forEach((key, b) => { const at = b * 16 * e, line = phrases[key], full = b >= 2;
    line.forEach((d, i) => { if (d === X) return; const T = at + i * e + (r() - 0.5) * 0.008, v = (i % 4 ? 0.2 : 0.27) * (0.9 + r() * 0.2); if (lead === 'pluck') { s.pluck(T, hz(d + 7), v, { pan: -0.12 }); if (full) s.pluck(T + 0.012, hz(d), v * 0.5, { pan: 0.25, soft: 0.8 }); if (i % 4 === 2 && full) s.pluck(T + e / 2, hz(d + 7), v * 0.45, { pan: -0.12, long: 0.6 }); } });
    if (bass) for (const [i, d] of [[0, 0], [6, 0], [8, line[8] ?? 0], [12, 4]]) s.pluck(at + i * e, hz(d - 7), 0.3, { long: 1.2, soft: 1, wet: 0.08 });
    if (beat && b >= 1) for (let bar = 0; bar < 2; bar++) [...beat].forEach((c, i) => { const T = at + (bar * 8 + i) * e; if (c === 'D') s.dum(T, 0.62); if (c === 'T') s.tak(T, 0.3); if (c === 't') s.tak(T, 0.13, 1.4); if (c !== '-' && i % 2 && full) s.tak(T + e / 2, 0.06, 1.6); });
    if (clap && full) for (const i of [2, 6, 10, 14]) s.clap(at + i * e, 0.3);
    if (flute.includes(b)) { let from = hz(line.find((d) => d !== X) + 7); for (let i = 0; i < 16; i++) { if (line[i] === X || (i % 2 && r() < 0.6)) continue; let k = 1; while (i + k < 16 && (line[i + k] === X || (i + k) % 2) && k < 4) k++; const f = hz(line[i] + 7); s.flute(at + i * e, f, k * e * 0.98, 0.1, { from }); from = f; } } });
  s.save(name); console.log(name, `${(form.length * 16 * e).toFixed(0)} s`);
}
tune({ name: 'port-dance', bpm: 116, form: 'AABACBCAABDDCBA'.split(''), beat: 'DT-TDtTt', clap: true, flute: [6, 7, 10, 11],
  phrases: { A: [0, 2, 3, 3, 4, 3, 2, X, 3, 2, 1, 2, 0, X, 0, X], B: [4, 4, 5, 4, 3, 4, 3, 2, 3, 3, 4, 3, 2, 1, 2, X], C: [4, 5, 6, 5, 4, X, 4, 3, 2, 3, 4, 3, 2, 1, 0, X], D: [7, 6, 5, 6, 4, X, 5, 4, 3, 4, 3, 2, 1, 2, 0, X] } });
tune({ name: 'fishermen-evening', bpm: 88, form: 'AABBACDCABA'.split(''), beat: 'D-TtD-Tt', flute: [3, 5, 6, 9],
  phrases: { A: [0, X, 1, 2, 3, X, 2, 1, 2, X, 1, 0, 1, X, 0, X], B: [4, X, 3, 4, 5, X, 4, 3, 4, 3, 2, 3, 2, X, 1, X], C: [2, 3, 4, X, 4, 5, 4, X, 3, 2, 3, 1, 2, X, 0, X], D: [7, X, 6, 5, 4, X, 5, 4, 3, X, 4, 3, 2, 1, 0, X] } });
tune({ name: 'morning-tide', bpm: 72, form: 'AABCBAACA'.split(''), beat: '', flute: [1, 3, 4, 6, 7],
  phrases: { A: [0, X, X, 2, X, 3, X, X, 4, X, 3, X, 2, X, X, X], B: [4, X, 5, X, 6, X, 5, X, 4, X, X, 3, 2, X, X, X], C: [3, X, 2, X, 1, X, 2, X, 0, X, X, X, X, X, X, X] } });
{ const s = studio(80), chords = [[0, 4, 7], [3, 7, 9], [2, 5, 9], [4, 8, 11], [0, 4, 9]]; for (let i = 0; i < 10; i++) chords[i % 5].forEach((d, k) => s.pad(i * 8 - 1, hz(d), 11, 0.05 - k * 0.008, (k - 1) * 0.4)); for (let i = 0; i < 46; i++) { const d = [0, 2, 4, 7, 9, 11][Math.floor(s.r() * 6)]; s.pluck(i * 1.74 + s.r() * 0.6, hz(d + 7), 0.09, { long: 2.6, soft: 0.9, wet: 0.9, pan: s.r() - 0.5 }); } s.save('under-water'); console.log('under-water 80 s'); }
writeFileSync(`${OUT}/tracks.json`, `${JSON.stringify([{ file: 'port-dance.mp3', ar: 'رقصة الميناء', en: 'Port dance' }, { file: 'fishermen-evening.mp3', ar: 'سهرة الصيادين', en: 'Fishermen’s evening' }, { file: 'morning-tide.mp3', ar: 'موج الصباح', en: 'Morning tide' }, { file: 'under-water.mp3', ar: 'تحت الماء', en: 'Under water' }], null, 2)}\n`);
