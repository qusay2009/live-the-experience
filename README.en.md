# LIVE THE EXPERIENCE | عيش التجربة

A bilingual platform for discovering and booking sea, nature and community experiences in Aqaba, built around reef protection.

Owner: Khalil Ashraf Khalil Al-Riyati. Developer: Qusay Ashraf Al-Riyati, qusayalrytai@gmail.com.

Visitors can play a 3D bay on the home page and three simulations (fishing, diving, boat) at `/live`, each ending in a booking.

Vanilla HTML, CSS and JavaScript; Three.js, self-hosted; Supabase (Auth, Postgres, Storage); Cloudflare Pages (hosting, CDN, API). The Arabic [README.md](README.md) has more detail, and the guides in `docs/` are in Arabic.

**Status.** Everything runs and is tested locally. Nothing has been deployed. Listings, reviews and initiatives are samples marked Demo. Payment is a demo mode. Production email, payment, hosting and legal review need your own accounts and decisions.

## Run locally

Needs Node.js 22+ and Docker.

```bash
npm install
npm run db:start      # local Supabase with tables and sample data
npm run setup:local   # writes .dev.vars and registers the local server secret
npm run dev           # http://localhost:8788  (emails appear at http://localhost:54324)
```

## Go live

1. Create a Supabase project. Run `database/production-setup.sql` in its SQL editor, **or** `npx supabase link` then `npx supabase db push --remote` followed by `database/reference-data.sql`. Do one of the two, not both.
2. `npm run gateway:new` and follow the two steps it prints.
3. In Supabase Authentication: set Site URL, keep email confirmation on, password length 10 with all character types, email OTP expiry 900 seconds, raise the rate limits (`docs/RATE-LIMITING.md`), add custom SMTP and paste the two templates from `supabase/templates/` (`docs/EMAIL.md`).
4. In Cloudflare Pages set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GATEWAY_SECRET`, `SITE_URL`. The service_role key is never needed there.
5. `SITE_URL=https://example.com npm run deploy`, then add your domain and turn on Always Use HTTPS.
6. First administrator: sign up normally, confirm the email, put that address in `database/create-first-admin.sql` and run it in the SQL editor.

## Tests

```bash
npm test && npm run lint
npx playwright install chromium && npm run test:browser
```

They need the local stack, with the site running on port 8788, and refuse to run against a remote project. For the payment test, restart the stack once after the first `setup:local`.
