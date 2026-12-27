// Sound. Two separate worlds that never silence each other: the surroundings (waves, wind, gulls, steps, engines) made live from noise,
// and the music player, an ordinary audio element with the site's own tunes or files the visitor picks from this device.
import { store, t } from '../lib/core.js';

const ENGINES = [{ low: 34, up: 60, cut: 330, type: 'sawtooth', vol: 0.9 }, { low: 26, up: 34, cut: 220, type: 'sawtooth', vol: 0.8 }, { low: 52, up: 135, cut: 760, type: 'sawtooth', vol: 1 }, { low: 30, up: 52, cut: 260, type: 'triangle', vol: 1.5 }];
export function makeAudio() {
  let ctx, noise, all, air, sea, seaTone, wind, motor, purr, motorTone, fire, water, gullAt = 3; const set = (() => { try { return { ambient: 0.8, music: 0.6, mute: false, ...JSON.parse(store.get('lte-sound') ?? '{}') }; } catch { return { ambient: 0.8, music: 0.6, mute: false }; } })();
  const save = () => store.set('lte-sound', JSON.stringify(set)), now = () => ctx.currentTime, loop = (type, freq, vol, to) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(to); s.start(0, Math.random() * 2); return { g: g.gain, f: f.frequency }; };
  const wake = () => { // browsers allow sound only after a tap or key
    if (!ctx) {
      ctx = new AudioContext(); noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      all = ctx.createGain(); all.connect(ctx.destination); air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 18000; air.connect(all); level();
      sea = loop('lowpass', 480, 0, air); seaTone = loop('bandpass', 1700, 0, air); wind = loop('bandpass', 260, 0.02, air); fire = loop('highpass', 2600, 0, air); water = loop('lowpass', 190, 0, all);
      motor = ctx.createGain(); motor.gain.value = 0; motorTone = ctx.createBiquadFilter(); motorTone.type = 'lowpass'; motorTone.frequency.value = 340; purr = [0, 9, -1200].map((c) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = c; o.connect(motorTone); o.start(); return o; }); motorTone.connect(motor).connect(air);
    }
    if (ctx.state === 'suspended') ctx.resume(); if (player.wanted && player.el.paused) player.el.play().catch(() => {});
  };
  const level = () => { if (all) all.gain.setTargetAtTime(set.mute ? 0 : set.ambient, now(), 0.1); if (player) player.el.volume = set.mute ? 0 : set.music; };
  const burst = (freq, len, vol, type = 'bandpass', to = air) => { if (!ctx || ctx.state !== 'running') return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), T = now(); s.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, T); g.gain.exponentialRampToValueAtTime(0.0001, T + len); s.connect(f).connect(g).connect(to); s.start(T, Math.random() * 2); s.stop(T + len); };
  const tone = (freq, at, len, vol, type = 'triangle', to = all, slide = freq) => { if (!ctx || ctx.state !== 'running') return; const o = ctx.createOscillator(), g = ctx.createGain(), T = now() + at; o.type = type; o.frequency.setValueAtTime(freq, T); o.frequency.exponentialRampToValueAtTime(slide, T + len); g.gain.setValueAtTime(0.0001, T); g.gain.linearRampToValueAtTime(vol, T + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, T + len); o.connect(g).connect(to); o.start(T); o.stop(T + len + 0.02); };
  const gull = () => { const f = 900 + Math.random() * 500, n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) tone(f, i * 0.24, 0.2, 0.022, 'sawtooth', air, f * 0.62); };

  // ---------- music
  const el = new Audio(); el.preload = 'none';
  const player = { el, list: [], at: 0, wanted: false, onChange: null,
    async load() { if (player.list.length) return; player.list = (await fetch('/music/tracks.json').then((r) => (r.ok ? r.json() : [])).catch(() => [])).map((x) => ({ name: t(x.ar, x.en), src: `/music/${x.file}` })); player.onChange?.(); },
    async play(i = player.at) { await player.load(); if (!player.list.length) return; player.at = (i + player.list.length) % player.list.length; const src = player.list[player.at].src; if (el.dataset.src !== src) { el.src = src; el.dataset.src = src; } player.wanted = true; level(); await el.play().catch(() => {}); player.onChange?.(); },
    pause() { player.wanted = false; el.pause(); player.onChange?.(); }, stop() { player.wanted = false; el.pause(); if (el.src) el.currentTime = 0; player.onChange?.(); }, next: () => player.play(player.at + 1), toggle: () => (el.paused ? player.play() : player.pause()),
    add(files) { const first = player.list.length; for (const f of files) player.list.push({ name: f.name.replace(/\.[^.]+$/, '').slice(0, 60), src: URL.createObjectURL(f), own: true }); player.play(first); } };
  el.addEventListener('ended', () => player.next()); for (const e of ['play', 'pause', 'timeupdate']) el.addEventListener(e, () => player.onChange?.(e)); el.addEventListener('error', () => { if (el.dataset.src) { player.failed = true; player.onChange?.(); } });

  let gulls = 0; return { set, player, wake, running: () => ctx?.state === 'running',
    volume(kind, v) { set[kind] = Math.min(1, Math.max(0, v)); if (v > 0) set.mute = false; save(); level(); }, mute(is = !set.mute) { set.mute = is; save(); level(); return is; },
    // near: metres to the waterline; deep: under water
    tick(dt, { near, under, speed, boat, fireNear, ashore }) {
      if (!ctx || ctx.state !== 'running') return; const T = now(), swell = 0.6 + 0.4 * Math.sin(T * 0.62), close = Math.exp(-Math.max(0, near) / 26); sea.g.setTargetAtTime((0.035 + close * 0.2 * swell) * (under ? 0.2 : 1), T, 0.3); seaTone.g.setTargetAtTime(close * 0.05 * Math.max(0, Math.sin(T * 0.62 - 0.5)) ** 2 * (under ? 0 : 1), T, 0.2); wind.g.setTargetAtTime((0.012 + Math.min(0.09, speed * 0.006)) * (under ? 0 : 1), T, 0.4); fire.g.setTargetAtTime(fireNear < 9 && !under ? 0.014 * (1 - fireNear / 9) * (0.4 + Math.random()) : 0, T, 0.05); water.g.setTargetAtTime(under ? 0.16 : 0, T, 0.3); air.frequency.setTargetAtTime(under ? 420 : 18000, T, 0.12);
      if (boat) { const e = ENGINES[boat.spec.tone], r = boat.rev; for (const o of purr) { if (o.type !== e.type) o.type = e.type; o.frequency.setTargetAtTime(e.low + r * e.up, T, 0.12); } motorTone.frequency.setTargetAtTime(e.cut * (0.6 + r), T, 0.15); motor.gain.setTargetAtTime(boat.engine ? (0.035 + r * 0.07) * e.vol : 0, T, 0.15); } else motor.gain.setTargetAtTime(0, T, 0.2);
      gullAt -= dt; if (gullAt < 0) { gullAt = 5 + Math.random() * 11; if (!under && ashore) { gull(); gulls++; } } },
    counts: () => ({ gulls, sea: sea?.g.value ?? 0, motor: motor?.gain.value ?? 0, state: ctx?.state ?? 'none' }),
    step: (kind, k = 1) => (kind === 'water' ? burst(700, 0.16, 0.07 * k) : kind === 'stone' ? burst(1500, 0.05, 0.06 * k) : burst(520, 0.09, 0.075 * k, 'lowpass')), splash: (p = 1) => { burst(900, 0.55, 0.22 * Math.min(p, 1.6)); burst(260, 0.4, 0.2 * Math.min(p, 1.6), 'lowpass'); }, click: () => burst(3400, 0.03, 0.09), thump: () => { tone(90, 0, 0.25, 0.4, 'sine', air, 45); burst(300, 0.18, 0.2, 'lowpass'); }, haul: () => burst(420, 0.35, 0.16), shutter: () => { burst(4200, 0.05, 0.16, 'bandpass', all); setTimeout(() => burst(2600, 0.06, 0.12, 'bandpass', all), 70); }, breath: (geared) => { if (geared) { burst(1100, 0.7, 0.05, 'bandpass', all); setTimeout(() => burst(320, 0.9, 0.1, 'lowpass', all), 900); } else burst(420, 0.4, 0.05, 'lowpass', all); }, pick: () => { burst(2400, 0.12, 0.08, 'bandpass', all); tone(620, 0.03, 0.12, 0.08); },
    good: () => { tone(523, 0, 0.22, 0.1); tone(659, 0.1, 0.22, 0.1); tone(784, 0.2, 0.45, 0.1); }, grand: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.6, 0.12)), bad: () => { tone(220, 0, 0.3, 0.12); tone(185, 0.14, 0.4, 0.12); },
    strum: () => { for (const [i, f] of [293.66, 349.23, 392, 440, 392].entries()) tone(f, i * 0.16, 0.8, 0.07, 'triangle', air); }, hold(is) { if (ctx) is ? ctx.suspend() : ctx.resume(); if (is) el.pause(); else if (player.wanted) el.play().catch(() => {}); },
    stop() { player.wanted = false; el.pause(); el.removeAttribute('src'); for (const x of player.list) if (x.own) URL.revokeObjectURL(x.src); ctx?.close(); } };
}
