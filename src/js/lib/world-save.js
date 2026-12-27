// Keeps the progress of the virtual world: always in this browser, and in the account as well when the visitor is signed in.
import { fresh, further, read } from './world-data.js';
import { api } from './core.js';

const KEY = 'lte-world';
export const local = { read() { try { return read(localStorage.getItem(KEY)); } catch { return fresh(); } }, write(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: play goes on without saving */ } } };
export function makeStore() {
  let timer = 0, dirty = false, save; const st = { signed: false, state: 'local', onChange: null };
  const send = async () => { clearTimeout(timer); timer = 0; if (!dirty || !st.signed) return; dirty = false; try { await api('/world', { method: 'PUT', body: { save } }); st.state = 'account'; } catch { dirty = true; st.state = 'waiting'; } st.onChange?.(); };
  st.load = async () => { save = local.read(); try { const r = await api('/world'); st.signed = r.signed; if (r.signed) { const theirs = r.save ? read(r.save) : null; const best = theirs ? further(save, theirs) : save; dirty = best !== theirs; save = best; st.state = 'account'; if (dirty) send(); } } catch { /* offline: this browser's copy is used */ } local.write(save); return save; };
  st.keep = (s) => { save = s; save.at = Date.now(); local.write(save); dirty = true; if (st.signed && !timer) timer = setTimeout(send, 6000); }; st.flush = send; st.reset = () => { const s = fresh(); s.who = save.who; st.keep(s); send(); return s; }; return st;
}
