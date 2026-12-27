// Writes .dev.vars for local development and registers the API's gateway secret in the local database.
// Run after `npx supabase start` and after every `npx supabase db reset`:  npm run setup:local
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { localSql, localStatus, readVars } from './lib-local.mjs';

const status = localStatus();
if (!/127\.0\.0\.1|localhost/.test(status.API_URL)) throw new Error('This script only touches a local Supabase stack.');
const secret = readVars().GATEWAY_SECRET || randomBytes(32).toString('hex');
writeFileSync('.dev.vars', `# Local only. Never commit this file.
SUPABASE_URL=${status.API_URL}
SUPABASE_ANON_KEY=${status.PUBLISHABLE_KEY ?? status.ANON_KEY}
GATEWAY_SECRET=${secret}
SITE_URL=http://localhost:8788
ALLOWED_ORIGINS=
`, { mode: 0o600 });
// A throwaway secret so the payment webhook can be tested locally. It is read when the stack starts.
const hookEnv = 'supabase/functions/.env', firstRun = !existsSync(hookEnv);
if (firstRun) writeFileSync(hookEnv, `PAYMENT_WEBHOOK_SECRET=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
const hash = createHash('sha256').update(secret).digest('hex');
localSql(`insert into private.gateway (id, secret_hash) values (true, '${hash}') on conflict (id) do update set secret_hash = excluded.secret_hash;`);
console.log('Ready. .dev.vars written and the local gateway secret registered.');
if (firstRun) console.log('To run the payment webhook tests too, restart the stack once: npm run db:stop && npm run db:start');
