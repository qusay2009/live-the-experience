// Hands on the controls: keyboard and mouse, or a thumb stick and buttons on a phone. Everything ends up in one small object.
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', KeyC: 'sink', ControlLeft: 'sink' };
const TAPS = { KeyE: 'use', KeyX: 'sit', KeyF: 'dance', KeyM: 'map', KeyQ: 'music', Escape: 'menu', Enter: 'use' };
export function makeInput(canvas) {
  const held = new Set(), stick = { x: 0, y: 0 }, pads = new Set(), input = { x: 0, y: 0, run: false, jump: false, sink: false, turnX: 0, turnY: 0, zoom: 0, looking: false, onTap: null, locked: false, touch: matchMedia('(pointer: coarse)').matches, stick, pads };
  const typing = (e) => e.target.closest?.('input,textarea,select');
  let id = null, px = 0, py = 0, pinch = 0; const fingers = new Map();
  const on = {
    keydown(e) { if (typing(e) || e.metaKey || e.altKey) return; const tap = TAPS[e.code]; if (input.locked) { if (tap === 'menu') input.onTap?.('menu'); return; } if (e.code === 'Enter' && e.target.closest?.('button,a')) return; if (KEYS[e.code]) { if (e.code === 'Space' && e.target.closest?.('button,a')) e.target.blur(); e.preventDefault(); held.add(e.code); } else if (tap && !e.repeat) { e.preventDefault(); input.onTap?.(tap); } },
    keyup(e) { held.delete(e.code); }, blur() { held.clear(); pads.clear(); stick.x = stick.y = 0; },
    pointermove(e) { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) input.zoom += (pinch - d) * 0.012; pinch = d; return; } if (e.pointerId !== id) return; const k = 3.4 / Math.max(320, canvas.clientHeight); input.turnX -= (e.clientX - px) * k; input.turnY += (e.clientY - py) * k * 0.8; px = e.clientX; py = e.clientY; },
    pointerup(e) { fingers.delete(e.pointerId); pinch = 0; if (e.pointerId === id) { id = null; input.looking = false; } },
  };
  on.pointercancel = on.pointerup;
  const down = (e) => { if (e.button) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (id === null) { id = e.pointerId; px = e.clientX; py = e.clientY; input.looking = true; } }, wheel = (e) => { e.preventDefault(); input.zoom += Math.sign(e.deltaY) * 0.5; };
  for (const [k, f] of Object.entries(on)) addEventListener(k, f); canvas.addEventListener('pointerdown', down); canvas.addEventListener('wheel', wheel, { passive: false });
  input.read = () => { const is = (n) => !input.locked && (pads.has(n) || [...held].some((c) => KEYS[c] === n)); let x = is('right') - is('left') + (input.locked ? 0 : stick.x), y = is('up') - is('down') - (input.locked ? 0 : stick.y); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } input.x = x; input.y = y; input.run = is('run'); input.jump = is('jump'); input.sink = is('sink'); return input; };
  input.clear = () => { held.clear(); pads.clear(); stick.x = stick.y = 0; };
  input.off = () => { for (const [k, f] of Object.entries(on)) removeEventListener(k, f); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('wheel', wheel); };
  return input;
}
