// Helpers for talking to the LOCAL Supabase stack only.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

export function localStatus() {
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
}
export function localSql(sql) {
  return execFileSync('docker', ['exec', '-i', 'supabase_db_live-the-experience', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8' }).trim();
}
export function readVars(file = '.dev.vars') {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^"|"$/g, '')]));
}
