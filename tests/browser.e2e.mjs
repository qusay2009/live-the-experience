// Walks the real site in a real browser: sign up, email link, book, demo payment, host and admin work.
// Needs the local stack and the site running on :8788 (npm run dev). Run with: npm run test:browser
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { emailOf, mailLink, PASSWORD, sql, totp } from './helpers.mjs';

const BASE = 'http://localhost:8788', SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
sql('delete from private.rate_limits'); // earlier runs share this machine's address
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); // software 3D, so the simulations run without a graphics card
const problems = [];
let done = 0;
const say = (x) => { done++; process.stdout.write(`ok ${done} ${x}\n`); };

async function person(name, viewport = { width: 1280, height: 900 }) {
  const p = await (await browser.newContext({ viewport, reducedMotion: 'reduce', locale: 'en-GB' })).newPage();
  p.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  p.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  p.setDefaultTimeout(8000);
  p.email = emailOf(name);
  p.shot = (x) => SHOTS && p.screenshot({ path: `${SHOTS}/${x}.jpg`, type: 'jpeg', quality: 75, fullPage: true });
  await p.goto(`${BASE}/en/register`);
  await p.fill('[name=full_name]', `${name} Tester`);
  await p.fill('[name=email]', p.email);
  const pw = p.locator('input[autocomplete="new-password"]');
  await pw.nth(0).fill(PASSWORD); await pw.nth(1).fill(PASSWORD);
  await p.check('[name=accept]');
  await p.click('main form [type=submit]');
  const token = await mailLink(p.email, 'email');
  await p.goto(`${BASE}/en/confirm?token_hash=${token}&type=email`);
  const go = p.locator('main button:visible');
  if (await go.count()) await go.first().click();
  await p.waitForURL((u) => !u.pathname.includes('confirm'));
  await p.waitForLoadState('networkidle');
  return p;
}
const tab = (p, name) => p.getByRole('tab', { name, exact: true }).click();
const dialog = (p) => p.locator('dialog[open]');

try {
  // Visitor books on a phone-sized screen
  const guest = await person('Guest', { width: 390, height: 844 });
  say('sign up, confirm by email, signed in');
  await guest.goto(`${BASE}/en/experiences/coral-reef-dive`);
  const next = guest.getByRole('button', { name: 'Next month' });
  await guest.locator('.days').waitFor();
  assert.equal(await guest.locator('#before .guide li').count(), 4, 'instructions are on the page before booking');
  if (await next.isEnabled()) await next.click();
  await guest.locator('.days button:enabled').nth(3).click();
  await guest.locator('.times button:enabled').first().click();
  await guest.locator('#book').getByRole('button', { name: 'Book now' }).click();
  await guest.waitForURL('**/en/checkout?**');
  await guest.getByRole('heading', { name: 'Enter your details' }).waitFor(); assert.equal(await guest.locator('.co-main .guide li').count(), 4, 'and again before paying'); await guest.shot('guest-details');
  await guest.getByRole('button', { name: 'Next: payment' }).click();
  await guest.locator('.field-error').waitFor();
  assert.equal(await guest.getByRole('heading', { name: 'Enter your details' }).isVisible(), true, 'pledge is required before a sea booking');
  say('sea booking is refused without the reef promise');
  await guest.check('[name=reef_pledge]');
  await guest.getByLabel('I am booking for someone else').check();
  await guest.getByLabel('Lead guest’s name').fill('Sample Guest');
  await guest.getByLabel('Phone number (optional)').fill('+962 7000 0000');
  await guest.getByRole('button', { name: 'Next: payment' }).click();
  await guest.getByRole('heading', { name: 'When would you like to pay?' }).waitFor();
  await guest.goBack(); assert.equal(await guest.getByLabel('Lead guest’s name').inputValue(), 'Sample Guest', 'going back keeps what was typed');
  await guest.getByRole('button', { name: 'Next: payment' }).click();
  assert.equal(await guest.locator('.co-demo input').count(), 0, 'no card is asked for in demo mode'); await guest.shot('guest-payment');
  await guest.getByRole('button', { name: /^Pay .* and book \(demo\)$/ }).click();
  await guest.getByRole('heading', { name: 'Your booking is confirmed' }).waitFor(); await guest.getByRole('img', { name: 'Ticket code' }).waitFor(); await guest.shot('guest-ticket');
  const code = await guest.locator('.ticket-code b').innerText();
  assert.match(code, /^LTE-[A-Z0-9]{10}$/);
  const [ics] = await Promise.all([guest.waitForEvent('download'), guest.getByRole('button', { name: 'Add to calendar' }).click()]);
  assert.equal(ics.suggestedFilename(), `${code}.ics`);
  await guest.reload(); await guest.getByText(code).waitFor(); // the confirmation page can be reopened
  await guest.getByRole('link', { name: 'See my bookings' }).click();
  await guest.getByText('Paid (demo)', { exact: true }).waitFor();
  assert.equal(await guest.getByRole('button', { name: 'Pay now' }).count(), 0);
  await guest.getByRole('button', { name: 'Ticket', exact: true }).click(); await dialog(guest).getByText(code).waitFor(); await dialog(guest).getByRole('button', { name: 'Close' }).click();
  say('book, pay in demo mode, get a ticket and a calendar file'); await guest.shot('guest-bookings');
  // A second booking, paid later
  await guest.goto(`${BASE}/en/experiences/coral-reef-dive`); await guest.locator('.days').waitFor();
  if (await next.isEnabled()) await next.click();
  await guest.locator('.days button:enabled').nth(4).click(); await guest.locator('.times button:enabled').first().click();
  await guest.locator('#book').getByRole('button', { name: 'Book now' }).click();
  await guest.check('[name=reef_pledge]'); await guest.getByRole('button', { name: 'Next: payment' }).click();
  await guest.getByRole('radio', { name: /Pay later/ }).check(); await guest.getByRole('button', { name: 'Book now, pay later' }).click();
  await guest.getByText('Not paid yet').waitFor();
  await guest.goto(`${BASE}/en/bookings`); await guest.getByRole('button', { name: 'Pay now' }).click();
  await dialog(guest).getByRole('button', { name: /^Pay .* \(demo\)$/ }).click();
  await guest.waitForFunction(() => document.querySelectorAll('.status.ok').length === 4);
  say('book now, pay later from my bookings');
  const visitor = await browser.newPage(); await visitor.goto(`${BASE}/en/checkout?e=coral-reef-dive&slot=00000000-0000-4000-8000-000000000000&n=1`);
  await visitor.getByText('This time is no longer available').waitFor(); await visitor.close();
  say('a time that has gone is explained, nothing is booked');
  await guest.locator('.booking').last().getByRole('button', { name: 'Cancel' }).click(); await guest.getByRole('button', { name: 'Yes, cancel it' }).click();
  await guest.waitForFunction(() => document.querySelectorAll('.booking').length === 1);
  await guest.locator('.booking').getByRole('button', { name: 'Cancel' }).click();
  await guest.getByRole('button', { name: 'Yes, cancel it' }).click();
  await guest.getByText('No upcoming bookings.').waitFor();
  say('cancel the booking');
  await guest.goto(`${BASE}/en/experiences`);
  await guest.locator('.cards .fav').first().click();
  await guest.waitForTimeout(400);
  await guest.goto(`${BASE}/en/favorites`);
  await guest.locator('.card h3').first().waitFor();
  say('save a favourite'); await guest.shot('guest-favourites');
  await guest.goto(`${BASE}/en/profile`); await guest.locator('main form').first().waitFor(); await guest.shot('guest-profile');

  // Host applies, administrator approves
  const host = await person('Host'), admin = await person('Admin');
  sql(`update public.profiles set role = 'admin' where id = (select id from auth.users where email = lower('${admin.email}'))`);
  await host.goto(`${BASE}/en/provider`);
  await host.fill('[name=business_name]', 'Browser test boats');
  await host.fill('main [name=description]', 'A host created by the automated browser test.');
  await host.fill('[name=contact_phone]', '+962 3 000 0000');
  await host.shot('host-apply');
  await host.getByRole('button', { name: 'Send request' }).click();
  await host.getByRole('heading', { name: 'Your request is in review' }).waitFor();
  await guest.goto(`${BASE}/en/admin`);
  await guest.getByText('This page is for platform administrators only.').waitFor();
  say('host applies; a normal member cannot open administration');
  await admin.goto(`${BASE}/en/admin`);
  await admin.locator('.kpis').waitFor(); await admin.waitForTimeout(400); await admin.shot('admin-overview');
  await tab(admin, 'Hosts');
  await admin.locator('.item', { hasText: 'Browser test boats' }).first().getByRole('button', { name: 'Approve' }).click();
  await admin.getByText('Decision saved').waitFor();
  say('administrator approves the host');

  await host.goto(`${BASE}/en/provider?ref=${code}`);
  await host.getByText('No booking with this reference on your experiences.').waitFor();
  say('a host cannot open another host’s ticket');
  await host.goto(`${BASE}/en/provider`);

  // Host adds an experience, photo and times, then sends it for review
  await host.reload(); await host.locator('.kpis').waitFor(); await host.waitForTimeout(400); await host.shot('host-overview');
  const page = (name) => host.locator('nav.tabs').getByRole('link', { name, exact: true }).click();
  await page('My experiences');
  await host.getByRole('button', { name: 'Add an experience' }).click();
  const title = `Browser test walk ${Date.now()}`;
  const values = { title_ar: 'جولة اختبار المتصفح', title_en: title, summary_ar: 'ملخص قصير للاختبار الآلي', summary_en: 'Short summary for the browser test', description_ar: 'وصف طويل بما يكفي لاختبار النموذج آلياً.', description_en: 'A description long enough for the automated form test.', location_ar: 'العقبة', location_en: 'Aqaba', price_jod: '12.50', duration_min: '90' };
  for (const [k, x] of Object.entries(values)) await dialog(host).locator(`[name=${k}]`).fill(x);
  await host.shot('host-editor');
  await dialog(host).getByRole('button', { name: 'Save' }).click();
  const mine = host.locator('.booking', { hasText: title });
  await mine.waitFor();
  await mine.getByRole('button', { name: 'Photos' }).click();
  const png = await host.screenshot({ type: 'png' });
  await dialog(host).locator('input[type=file]').setInputFiles({ name: 'walk.png', mimeType: 'image/png', buffer: png });
  await dialog(host).locator('figure img').waitFor();
  await dialog(host).getByRole('button', { name: 'Close' }).first().click();
  await mine.getByRole('button', { name: 'Times' }).click();
  await dialog(host).locator('[name=to]').fill(new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10));
  await dialog(host).getByRole('button', { name: 'Add times' }).click();
  await dialog(host).locator('tbody tr').first().waitFor(); await host.shot('host-times');
  await dialog(host).getByRole('button', { name: 'Close' }).first().click();
  await mine.getByRole('button', { name: 'Send for review' }).click();
  await mine.getByText('In review').waitFor();
  say('host adds an experience, a photo and times');
  await tab(admin, 'Photos');
  await admin.locator('main img').first().waitFor(); await admin.shot('admin-photos');
  await admin.getByRole('button', { name: 'Approve' }).first().click();
  await admin.waitForTimeout(500);
  await tab(admin, 'Experiences');
  await admin.locator('.item', { hasText: title }).getByRole('button', { name: 'Publish' }).click();
  await admin.locator('.item', { hasText: title }).getByText('Live').waitFor();
  say('administrator publishes it');
  // A guest books it, and the host sees who is coming
  await guest.goto(`${BASE}/en/experiences?q=${encodeURIComponent(title)}`); await guest.locator('.card h3 a', { hasText: title }).click();
  await guest.locator('.days button:enabled').last().click(); await guest.locator('.times button:enabled').first().click();
  await guest.locator('#book').getByRole('button', { name: 'Book now' }).click();
  await guest.getByLabel('Phone number (optional)').fill('+962 3 222 2222'); await guest.getByLabel('Write to the host (optional)').fill('One of us uses a wheelchair');
  if (await guest.locator('[name=reef_pledge]').count()) await guest.check('[name=reef_pledge]');
  await guest.getByRole('button', { name: /^Next/ }).click(); await guest.locator('.btn-pay').click(); await guest.locator('.ticket').waitFor();
  const ticket = await guest.locator('.ticket-code b').innerText();
  await host.goto(`${BASE}/en/provider`); await host.locator('.guest', { hasText: 'Guest' }).first().waitFor(); await host.shot('host-today');
  await page('Bookings'); await host.locator('.guest').first().waitFor();
  assert.equal(await host.getByText('222 2222').count(), 0, 'no phone numbers in the list'); await host.shot('host-bookings');
  await host.goto(`${BASE}/en/provider?ref=${ticket}`); // what scanning the ticket opens
  await host.getByText('+962 3 222 2222').waitFor(); await host.getByText('One of us uses a wheelchair').waitFor(); await host.shot('host-guest');
  await host.getByRole('link', { name: 'Everyone coming at this time' }).click(); await host.locator('.guest', { hasText: ticket }).waitFor(); await host.shot('host-departure');
  await page('Calendar'); await host.locator('.departure').first().waitFor(); await host.shot('host-calendar');
  await page('Earnings'); await host.locator('canvas').first().waitFor();
  say('host sees who booked, from the list, the ticket, the guest list and the calendar');
  await page('Security'); await host.getByRole('button', { name: 'Turn on' }).click();
  await dialog(host).locator('[name=password]').fill(PASSWORD); await dialog(host).getByRole('button', { name: 'Next' }).click();
  await dialog(host).getByRole('img', { name: 'Two-step setup code' }).waitFor(); await dialog(host).getByText('I can’t scan it').click();
  const secret = (await dialog(host).locator('code').innerText()).replaceAll(' ', '');
  await dialog(host).locator('[name=code]').fill(totp(secret)); await dialog(host).getByRole('button', { name: 'Turn on' }).click();
  await host.getByText('Nobody can open your pages').waitFor(); await host.shot('host-security');
  await host.context().clearCookies(); await host.goto(`${BASE}/en/login?next=%2Fen%2Fprovider`);
  await host.fill('[name=email]', host.email); await host.fill('[name=password]', PASSWORD); await host.locator('#auth-form [type=submit]').click();
  await host.getByRole('heading', { name: 'One last step' }).waitFor(); assert.equal(await host.locator('.guest').count(), 0); await host.shot('host-code');
  await host.locator('[name=code]').fill(totp(secret, 1)); await host.getByRole('button', { name: 'Continue' }).click();
  await host.locator('.guest').first().waitFor();
  say('two-step verification: password alone shows no guests, the code does');
  await host.clock.install(); await host.goto(`${BASE}/en/provider`); await host.locator('.guest').first().waitFor();
  await host.clock.fastForward('31:00'); await host.waitForURL(/\/login\?.*idle=1/);
  await host.goto(`${BASE}/en/provider`); await host.waitForURL(/\/login/);
  say('an idle host is signed out after 30 minutes');
  for (const s of ['Bookings', 'Users', 'Reviews', 'Reef reports', 'Content reports', 'Messages', 'Initiatives', 'Settings', 'Audit log']) {
    await tab(admin, s); await admin.locator('main .skeleton').waitFor({ state: 'detached' });
    assert.equal(await admin.locator('main .failed').count(), 0, s);
    if (['Users', 'Settings', 'Audit log', 'Initiatives'].includes(s)) await admin.shot(`admin-${s.split(' ')[0].toLowerCase()}`);
  }
  say('every administration section opens');

  // Reef report with a photo, contact form, sign out
  await guest.goto(`${BASE}/en/reef`);
  await guest.fill('main form [name=place]', 'South Coast'); await guest.fill('main form [name=description]', 'Fishing line around a coral head, automated test.');
  await guest.locator('main form [type=submit]').click();
  await guest.locator('.toast').first().waitFor();
  say('send a reef report');

  // The simulations, with the clock moved by hand
  const play = async (name) => {
    await guest.goto(`${BASE}/en/live?frame&old=1&try=${name}`); await guest.waitForFunction(() => window.lteSim, null, { timeout: 60000 });
    await guest.evaluate(() => { const w = window.lteWorld; w.stop(); w.start = () => {}; w.renderer.render = () => {}; window.steps = (n) => { for (let i = 0; i < n; i++) w.step(0.05); }; });
    assert.equal(await guest.locator('.hud-sheet .guide li').count(), 3, 'instructions come first'); await guest.getByRole('button', { name: 'Got it, start' }).click();
  };
  await guest.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })); // the test needs no internet
  await play('game');
  const textOf = (sel) => guest.locator(sel).innerText(), press = (name) => guest.locator('.hud-sheet').getByRole('button', { name }).first().click();
  const land = (fish) => guest.evaluate((f) => {
    const until = (state, max = 700) => { for (let i = 0; i < max && window.lteSim.debug.state !== state; i++) window.lteWorld.step(0.05); if (window.lteSim.debug.state !== state) throw new Error(`stuck in ${window.lteSim.debug.state}, wanted ${state}`); };
    const g = window.lteSim; if (g.debug.mode !== 'fish') { g.debug.put(20, 60, 0.6); window.steps(6); g.press(); g.release(); } until('aim'); g.press(); window.steps(20); g.release(); until('bite'); g.press(); g.release(); g.debug.angler.catch(f); g.debug.angler.reel(); g.press(); until('card', 100); g.release();
  }, fish);
  await land({ key: 'goat', cm: 14 }); assert.equal(await guest.locator('.hud-sheet .actions button').count(), 1, 'a young fish can only go back'); await press('Return it to the sea');
  await land({ key: 'tuna', cm: 60 }); await press('Put it in the basket'); await land({ key: 'emperor', cm: 50 }); await press('Put it in the basket'); await land({ litter: true }); await press('Take it aboard');
  assert.match(await textOf('.hud-count'), /Day 1 · 5 game dinars · 15 sea points/); say('fish: the young one returns, two go in the basket, litter comes aboard');
  await guest.locator('.hud-pads .wide').click(); assert.equal(await guest.evaluate(() => window.lteSim.debug.mode), 'sail');
  await guest.evaluate(() => { const g = window.lteSim; g.debug.berth(); window.steps(4); g.press(); window.steps(60); }); assert.equal(await guest.evaluate(() => window.lteSim.debug.mode), 'walk');
  const visit = async (x, name) => { await guest.evaluate((at) => { window.lteSim.debug.step(at, -154.8); window.steps(12); window.lteSim.press(); window.steps(10); }, x); await guest.locator('.hud-sheet h2', { hasText: name }).waitFor(); }, bye = () => guest.locator('.gs-top .icon-btn').click();
  await visit(87, 'Abu Salem'); await press('Sell fish'); assert.equal(await guest.locator('.gs-list li').count(), 2); await press(/Sell all/); assert.match(await textOf('.gs-say'), /Deal, 33 dinars/); await bye();
  await visit(78, 'Hajj Ayed'); await press(/Tell me/); await press('2004'); await press('Tell it again'); await press('1917'); assert.match(await textOf('.gs-say'), /heritage stays alive/); await bye();
  await visit(107, 'Umm Rashed'); await press('What do you need today?'); assert.match(await textOf('.gs-say'), /I want/); assert.match(await guest.locator('.gs-real').getAttribute('href'), /cooking-class$/); await bye();
  await visit(97.5, 'Abu Talal'); await press('What is the simsimiyya?'); await bye(); await visit(117, 'Rami'); await press(/Medium basket/); assert.match(await textOf('.gs-say'), /Enjoy your medium basket/); await bye();
  say('park, walk to the market, sell, hear a story, talk to everyone and buy a basket');
  await guest.evaluate(() => { window.lteSim.debug.step(95.6, -112); window.steps(10); window.lteSim.press(); window.steps(4); }); assert.match(await textOf('.hud-count'), /Day 2/);
  await guest.locator('.g-tools button', { hasText: 'Songs' }).click(); await press(/simsimiyya tune/); await guest.locator('.g-tools button', { hasText: 'Dance' }).click(); await guest.evaluate(() => window.steps(10)); assert.equal(await textOf('.hud-main'), 'Stop dancing');
  await guest.evaluate(() => { window.lteSim.press(); }); await guest.locator('.g-tools .g-radar').click(); await guest.locator('.leaflet-marker-icon').first().waitFor(); assert.equal(await guest.locator('.leaflet-marker-icon').count(), 8);
  await guest.locator('.gs-tabs button', { hasText: 'Aqaba Marine Reserve' }).click(); assert.match(await textOf('.gs-place'), /fishing is banned/i); await guest.goto(`${BASE}/en/live?frame&old=1&try=game`); await guest.waitForFunction(() => window.lteSim, null, { timeout: 60000 }); await guest.evaluate(() => window.lteWorld.stop()); assert.match(await textOf('.hud-count'), /Day 2/); say('songs, dancing, the map of Aqaba, and the game is still there after a reload');
  await play('dive');
  await guest.evaluate(() => { window.lteSim.debug.touch(); window.steps(90); });
  await guest.locator('.hud-sheet h2', { hasText: 'You touched the coral' }).waitFor(); await guest.getByRole('button', { name: 'I will back off and only look' }).click();
  await guest.evaluate(() => { for (const k of ['butterfly', 'clown', 'goldie', 'puffer', 'turtle']) { window.lteSim.debug.aim(k); window.steps(1); window.lteSim.press(); } });
  assert.equal(await guest.locator('.hud-count').innerText(), '5 of 11');
  for (const [k, name] of [['brain', 'Brain coral'], ['staghorn', 'Branching coral'], ['table', 'Table coral'], ['fire', 'Fire coral'], ['soft', 'Soft coral'], ['porites', 'Boulder coral']]) { await guest.evaluate((x) => window.lteSim.debug.learn(x), k); await guest.locator('.hud-sheet h2', { hasText: name }).waitFor(); assert.match(await textOf('.hud-sheet'), /Does touching harm it\? Yes/); await press('Got it'); }
  await guest.locator('.hud-sheet p', { hasText: 'Your coral care: 75%' }).waitFor({ timeout: 15000 });
  say('touching the coral in the dive shows what a touch does, and counts');
  await play('cruise');
  await guest.evaluate(() => { const d = window.lteSim.debug; d.put('litter'); window.steps(4); d.put('buoy'); window.steps(4); window.lteSim.press(); window.steps(150); });
  await guest.locator('.hud-sheet .btn-coral').click();
  await guest.evaluate(() => { window.lteSim.debug.put('pole'); window.steps(120); });
  await guest.locator('.hud-sheet h2', { hasText: 'flagpole' }).waitFor(); await guest.locator('.hud-sheet .btn-coral').click();
  await guest.evaluate(() => { window.steps(4); window.lteSim.debug.put('berth'); window.steps(6); window.lteSim.press(); window.steps(120); });
  await guest.locator('.offer').waitFor({ timeout: 15000 });
  say('play the dive and the boat trip to the end, each ends with a booking offer');

  // The virtual world, with real key presses; only the clock is moved by hand
  const world = async (at = 'world') => {
    await guest.goto(`${BASE}/en/live?frame&try=${at}`); await guest.waitForFunction(() => window.lteWorld?.ui && !document.querySelector('.world-load:not(.gone)'), null, { timeout: 90000 });
    await guest.evaluate(() => { const W = window.W = window.lteWorld; W.stop(); W.stage.start = () => {}; window.steps = (n) => { for (let i = 0; i < n; i++) W.stage.step(0.04, false); }; window.at = (x, z, yaw, y) => { W.player.put(x, z, yaw, y); W.chase.yaw = yaw; W.chase.cut(); window.steps(8); }; window.place = () => ({ state: W.player.state, x: W.player.x, y: W.player.y, z: W.player.z, speed: W.player.speed }); });
  };
  const place = () => guest.evaluate(() => window.place()), steps = (n) => guest.evaluate((k) => window.steps(k), n), at = (...a) => guest.evaluate((b) => window.at(...b), a), hold = async (keys, n) => { for (const k of keys) await guest.keyboard.down(k); await steps(n); const q = await place(); for (const k of keys) await guest.keyboard.up(k); return q; }, answer = (name) => guest.locator('.w-talk, .w-sheet').getByRole('button', { name }).first().click(), offered = () => guest.evaluate(() => window.W.ui.offered), saved = () => guest.evaluate(() => window.W.save());
  await world();
  await at(-60, -172, Math.PI / 2); const a0 = await place(), a1 = await hold(['w'], 50), a2 = await hold(['w', 'Shift'], 50); assert.ok(a1.speed > 1.5 && a1.speed < 2.4, `walks, ${a1.speed}`); assert.ok(a2.speed > 3.6, `runs, ${a2.speed}`); assert.ok(Math.hypot(a2.x - a0.x, a2.z - a0.z) > 8);
  await steps(20); const low = (await place()).y, top = (await hold(['Space'], 8)).y; assert.ok(top > low + 0.4, 'jumps'); await steps(40); assert.equal((await place()).state, 'ground', 'and lands');
  await at(-100, -188, 0); const wall = await hold(['w', 'Shift'], 200); assert.ok(wall.z > -207, `the fort stops the player at ${wall.z}`); assert.equal(await guest.evaluate(() => window.W.player.rescued ?? 0), 0, 'never fell through the ground');
  await guest.evaluate(() => { const n = window.W.people.get('captain'); window.at(n.x, n.z + 2.4, 0); }); await hold(['w'], 60); const gap = await guest.evaluate(() => { const n = window.W.people.get('captain'), q = window.W.player; return Math.hypot(n.x - q.x, n.z - q.z); }); assert.ok(gap > 0.45, `people are solid, ${gap}`);
  say('world: walk, run, jump, land; walls and people stop the player');
  await guest.evaluate(() => { const o = window.W.people.get('omar'); window.at(o.x + 1.5, o.z, Math.PI / 2); }); await guest.keyboard.press('e'); await guest.locator('.w-talk', { hasText: 'Omar' }).waitFor(); await answer('Go on'); await answer('Thank you'); assert.equal((await saved()).n['talk:omar'], 1);
  await guest.evaluate(() => { const c = window.W.sea.pieces.filter((x) => x.zone === 'beach')[0]; window.at(c.x, c.z + 0.9, 0); }); assert.equal(await offered(), 'Pick up'); await guest.keyboard.press('e'); await steps(30); assert.equal(await guest.evaluate(() => window.W.bag()), 1);
  await at(-190.6, -195.2, 0); assert.equal(await offered(), 'Put on the dive gear'); await guest.keyboard.press('e'); await at(-190, -120, Math.PI, -1); await steps(10); assert.equal((await place()).state, 'swim'); const deep = await hold(['c'], 90); assert.equal(deep.state, 'dive'); assert.ok(deep.y < -5, 'dives down');
  await guest.evaluate(() => { const c = window.W.sea.pieces.find((x) => x.zone === 'sea'); window.at(c.x, c.z + 1, 0, -1); }); await steps(10); await hold(['c'], 110); assert.equal(await offered(), 'Pick up'); await guest.keyboard.press('e'); assert.equal(await guest.evaluate(() => window.W.bag()), 2);
  await at(-70, -188.3, 0); assert.match(await offered(), /Empty the sack \(2\)/); await guest.keyboard.press('e'); await steps(30); assert.equal((await saved()).n.binned, 2);
  say('world: talk, pick up litter on the beach and under water, sort it in the bins');
  await guest.evaluate(() => { const x = window.W.seats.find((k) => k.group === 'circle' && !k.taken); window.at(x.x + 0.9, x.z + 0.4, 0); }); await guest.keyboard.press('x'); await steps(40); assert.equal((await place()).state, 'sit'); assert.equal((await saved()).n.circle, 1); await guest.keyboard.press('e'); await answer('Go on'); await answer('1917'); await answer(/Thank you/); assert.deepEqual((await saved()).sets.story, ['flag']); await guest.keyboard.press('x'); await steps(30); assert.equal((await place()).state, 'ground');
  await at(-76, -135.6, Math.PI); await guest.keyboard.press('e'); await steps(5);
  await guest.evaluate(() => { const G = window.W.angling.rod; let hold = false; const tap = (on) => { hold = on; window.W.act(on ? 'hold' : 'free'); if (!on) window.W.act('use'); }; for (let n = 0; n < 9000 && G.state !== 'card'; n++) { if (G.state === 'ready' || G.state === 'bite') { tap(true); if (G.state !== 'fight') tap(false); } else if (G.state === 'fight') { if (!hold && G.tension < 0.35) tap(true); else if (hold && G.tension > 0.7) { hold = false; window.W.act('free'); } } window.W.stage.step(0.04, false); } if (G.state !== 'card') throw new Error(`stuck in ${G.state}`); window.W.act('free'); });
  await guest.locator('.w-sheet h2').waitFor(); await guest.locator('.w-sheet button').first().click(); await guest.keyboard.press('x'); await steps(5); assert.equal((await place()).state, 'ground');
  say('world: sit with the fishermen, hear a story, fish with the rod to the end');
  await guest.evaluate(() => { const s = window.W.save(); s.boats = ['tourist']; }); await at(95.1, -121, Math.PI / 2); assert.equal(await offered(), 'Board: Tour boat'); await guest.keyboard.press('e'); await steps(40); assert.equal((await place()).state, 'boat'); await guest.keyboard.press('e'); const b0 = await place(), b1 = await hold(['w'], 200); assert.ok(Math.hypot(b1.x - b0.x, b1.z - b0.z) > 12, 'the boat drives'); await hold(['w', 'a'], 60); await guest.keyboard.press('x'); await steps(260); await hold(['Space'], 3); await steps(50); assert.equal((await place()).state, 'swim'); assert.match(await offered(), /Board: Tour boat/); await guest.keyboard.press('e'); await steps(60); assert.equal((await place()).state, 'boat');
  say('world: board a boat, drive, stop, jump in, climb back');
  assert.equal(await guest.locator('.w-panel').isVisible(), false); await guest.locator('.w-menu').click(); await guest.locator('.wmap .pin').first().waitFor(); assert.equal(await guest.locator('.wmap .pin').count(), 12); for (const [name, sel] of [['Tasks', '.w-stages > li'], ['Achievements', '.w-badges li'], ['Settings', '.w-options button'], ['Help', '.w-keys div'], ['Music', '.w-tracks li']]) { await guest.locator('.w-panel nav').getByRole('button', { name }).click(); await guest.locator(sel).first().waitFor(); }
  assert.equal(await guest.locator('.w-tracks li').count(), 4); await guest.locator('.w-player').getByRole('button', { name: 'Play' }).click(); await guest.waitForFunction(() => window.W.audio.player.el.currentTime > 0.3); await guest.locator('.w-player').getByRole('button', { name: 'Next' }).click(); await guest.waitForFunction(() => window.W.audio.player.at === 1 && window.W.audio.player.el.currentTime > 0.1); await guest.locator('.w-player').getByRole('button', { name: 'Stop' }).click(); assert.equal(await guest.evaluate(() => window.W.audio.player.el.paused), true); assert.equal(await guest.locator('iframe').count(), 0, 'no video player anywhere');
  await guest.mouse.click(380, 10); await guest.locator('.w-panel').waitFor({ state: 'hidden' });
  await guest.evaluate(() => window.W.store.flush()); await guest.waitForFunction(() => window.W.store.state === 'account'); await guest.evaluate(() => localStorage.removeItem('lte-world')); await world(); const again = await saved(); assert.equal(again.n.binned, 2); assert.deepEqual(again.sets.story, ['flag']);
  await guest.locator('.w-menu').click(); await guest.locator('.w-panel nav').getByRole('button', { name: 'Exit' }).click(); await guest.getByRole('button', { name: 'Leave the world' }).click(); await guest.locator('#live-pick').waitFor(); assert.equal(await guest.locator('.w').count(), 0);
  say('world: menu, map, music without any video, progress returns from the account, exit');

  // Lockout is visible to the person
  const out = await (await browser.newContext({ locale: 'en-GB' })).newPage();
  await out.goto(`${BASE}/en/login`);
  for (let i = 0; i < 4; i++) {
    await out.fill('[name=email]', guest.email); await out.fill('[name=password]', `Wrong-pass-${i}!`);
    await Promise.all([out.waitForResponse((r) => r.url().endsWith('/auth/login')), out.locator('main form [type=submit]').click()]);
    await out.waitForTimeout(150);
    if (await out.locator('main form [type=submit]').isDisabled()) break;
  }
  const text = await out.locator('main form').innerText();
  assert.match(text, /wait|minutes|again in/i);
  if (SHOTS) await out.screenshot({ path: `${SHOTS}/login-locked.jpg`, type: 'jpeg' });
  say('three wrong passwords show a waiting time');
  assert.deepEqual(problems, [], 'no console errors on any page');
  say('no console errors');
} catch (e) {
  if (SHOTS) for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: `${SHOTS}/fail-${i}.jpg`, type: 'jpeg' }).catch(() => {});
  console.error(e.message, problems); process.exitCode = 1;
} finally { await browser.close(); }
