// The game is kept in this browser only. Nothing is sent to the site.
import { fresh, read, settle } from './game-data.js';
const KEY = 'lte-game';
export function load() { try { return read(localStorage.getItem(KEY)); } catch { return fresh(); } }
export function keep(save) { const won = settle(save); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: the game goes on without saving */ } return won; }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* nothing was saved */ } }
