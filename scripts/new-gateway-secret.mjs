// Creates the secret that lets the website's server functions call the protected login and rate-limit functions.
// The secret goes into a private local file, and only its hash goes into the database. Nothing secret is printed.
import { createHash, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const secret = randomBytes(32).toString('hex'), file = '.env.gateway';
writeFileSync(file, `GATEWAY_SECRET=${secret}\n`, { mode: 0o600 });
console.log(`1) Copy the value from ${file} into Cloudflare Pages > Settings > Variables and Secrets as GATEWAY_SECRET (type: Secret). Then delete the file.
2) Run this in the Supabase SQL editor (it is only a hash):

insert into private.gateway (id, secret_hash) values (true, '${createHash('sha256').update(secret).digest('hex')}')
on conflict (id) do update set secret_hash = excluded.secret_hash;`);
