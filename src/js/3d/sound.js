// Sea sounds made from noise in the browser: nothing to download, silent until the visitor turns them on.
export function makeSound() {
  let ctx, sea, tone, on = false, noise;
  const init = () => {
    ctx = new AudioContext(); noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 520; sea = ctx.createGain(); sea.gain.value = 0;
    const swell = ctx.createOscillator(), depth = ctx.createGain(); swell.frequency.value = 0.13; depth.gain.value = 0.018; swell.connect(depth).connect(sea.gain); src.connect(tone).connect(sea).connect(ctx.destination); src.start(); swell.start();
  };
  let motor, purr; // the outboard: two low saw waves behind a soft filter
  const engine = (rev) => { if (!ctx || !on) { if (motor) motor.gain.value = 0; return; } if (!motor) { motor = ctx.createGain(); motor.gain.value = 0; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 340; purr = [0, 7].map((d) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = d * 9; o.connect(f); o.start(); return o; }); f.connect(motor).connect(ctx.destination); } motor.gain.setTargetAtTime(rev < 0 ? 0 : 0.012 + rev * 0.028, ctx.currentTime, 0.2); for (const o of purr) o.frequency.setTargetAtTime(38 + rev * 74, ctx.currentTime, 0.25); };
  const burst = (freq, len, vol, type = 'bandpass') => { if (!on) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random()); s.stop(t + len); };
  const note = (freq, at, len = 0.22) => { if (!on) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len); };
  // A plucked string, and our own short sailors' tune on it. Nothing is recorded or copied from a song.
  const out = () => { if (!ctx) init(); ctx.resume(); return ctx; };
  const pluck = (freq, at = 0, vol = 0.2) => { const c = out(), t = c.currentTime + at, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 9, t); f.frequency.exponentialRampToValueAtTime(freq * 2, t + 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8); f.connect(g).connect(c.destination); for (const d of [-4, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + 0.85); } };
  const drum = (at, low) => { const c = out(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(low ? 130 : 330, t); o.frequency.exponentialRampToValueAtTime(low ? 62 : 210, t + 0.12); g.gain.setValueAtTime(low ? 0.3 : 0.1, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (low ? 0.22 : 0.08)); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.25); };
  const STRINGS = [293.66, 329.63, 349.23, 392, 440]; let tune = 0;
  const LINE = [0, 2, 3, 3, 4, 3, 2, 3, 2, 2, 1, 2, 3, 2, 1, 0, 0, 2, 4, 4, 3, 4, 3, 2, 1, 3, 2, 1, 0, 0, 1, 0], STEP = 0.28;
  const bar = () => { LINE.forEach((n, i) => { pluck(STRINGS[n], i * STEP, i % 4 ? 0.13 : 0.18); if (i % 2) pluck(STRINGS[n], i * STEP + STEP / 2, 0.06); if (i % 8 === 0 || i % 8 === 3) drum(i * STEP, true); else if (i % 2 === 0 || i % 8 === 7) drum(i * STEP, false); }); };
  return {
    engine, string: (i) => pluck(STRINGS[i], 0, 0.24),
    tune(play) { clearInterval(tune); tune = 0; if (play) { bar(); tune = setInterval(bar, LINE.length * STEP * 1000); } },
    toggle() { if (!ctx) init(); on = !on; ctx.resume(); sea.gain.setTargetAtTime(on ? 0.045 : 0, ctx.currentTime, 0.3); return on; },
    under(is) { if (ctx) tone.frequency.setTargetAtTime(is ? 170 : 520, ctx.currentTime, 0.2); },
    splash: (p = 1) => burst(900, 0.5, 0.16 * Math.min(p, 1.6)), click: () => burst(3400, 0.03, 0.09), shutter: () => { burst(4200, 0.05, 0.2); setTimeout(() => burst(2600, 0.06, 0.16), 70); }, good: () => { note(523, 0); note(659, 0.1); note(784, 0.2, 0.4); }, bad: () => { note(220, 0, 0.3); note(185, 0.14, 0.4); },
    stop() { clearInterval(tune); ctx?.close(); },
  };
}
