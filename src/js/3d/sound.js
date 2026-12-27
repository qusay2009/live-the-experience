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
  return {
    engine,
    toggle() { if (!ctx) init(); on = !on; ctx.resume(); sea.gain.setTargetAtTime(on ? 0.045 : 0, ctx.currentTime, 0.3); return on; },
    under(is) { if (ctx) tone.frequency.setTargetAtTime(is ? 170 : 520, ctx.currentTime, 0.2); },
    splash: (p = 1) => burst(900, 0.5, 0.16 * Math.min(p, 1.6)), click: () => burst(3400, 0.03, 0.09), shutter: () => { burst(4200, 0.05, 0.2); setTimeout(() => burst(2600, 0.06, 0.16), 70); }, good: () => { note(523, 0); note(659, 0.1); note(784, 0.2, 0.4); }, bad: () => { note(220, 0, 0.3); note(185, 0.14, 0.4); },
    stop() { ctx?.close(); },
  };
}
