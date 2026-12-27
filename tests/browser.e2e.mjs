// Walks the real site in a real browser: sign up, email link, book, demo payment, host and admin work.
// Needs the local stack and the site running on :8788 (npm run dev). Run with: npm run test:browser
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { emailOf, mailLink, PASSWORD, sql } from './helpers.mjs';

const BASE = 'http://localhost:8788', SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
sql('delete from private.rate_limits'); // earlier runs share this machine's address
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }) // software 3D, so the simulations run without a graphics card;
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
  if (await next.isEnabled()) await next.click();
  await guest.locator('.days button:enabled').nth(3).click();
  await guest.locator('.times button:enabled').first().click();
  await guest.locator('#book').getByRole('button', { name: 'Continue' }).click();
  await dialog(guest).getByRole('button', { name: 'Confirm and go to payment' }).click();
  assert.equal(await guest.locator('dialog[open] [name=reef_pledge]').isVisible(), true, 'pledge is required before a sea booking');
  say('sea booking is refused without the reef promise');
  await guest.check('[name=reef_pledge]');
  await dialog(guest).getByRole('button', { name: 'Confirm and go to payment' }).click();
  await dialog(guest).getByRole('button', { name: /^Pay .* \(demo\)$/ }).waitFor(); await guest.shot('guest-payment');
  await dialog(guest).getByRole('button', { name: /^Pay .* \(demo\)$/ }).click();
  await dialog(guest).getByRole('img', { name: 'Ticket code' }).waitFor(); await guest.waitForTimeout(300); await guest.shot('guest-ticket');
  const code = await dialog(guest).locator('.ticket-code b').innerText();
  assert.match(code, /^LTE-[A-Z0-9]{10}$/);
  const [ics] = await Promise.all([guest.waitForEvent('download'), dialog(guest).getByRole('button', { name: 'Add to calendar' }).click()]);
  assert.equal(ics.suggestedFilename(), `${code}.ics`);
  await dialog(guest).getByRole('link', { name: 'See my bookings' }).click();
  await guest.getByText('Paid (demo)', { exact: true }).waitFor();
  assert.equal(await guest.getByRole('button', { name: 'Pay now' }).count(), 0);
  await guest.getByRole('button', { name: 'Ticket', exact: true }).click(); await dialog(guest).getByText(code).waitFor(); await dialog(guest).getByRole('button', { name: 'Close' }).click();
  say('book, pay in demo mode, get a ticket and a calendar file'); await guest.shot('guest-bookings');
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
  await tab(host, 'My experiences');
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
  const play = async (name) => { await guest.goto(`${BASE}/en/live?frame&try=${name}`); await guest.waitForFunction(() => window.lteSim, null, { timeout: 40000 }); await guest.evaluate(() => { const w = window.lteWorld; w.stop(); w.start = () => {}; w.renderer.render = () => {}; }); };
  await play('fishing');
  const caught = await guest.evaluate(async () => {
    const until = (state, max = 600) => { for (let i = 0; i < max && window.lteSim.debug.state !== state; i++) window.lteWorld.step(0.05); if (window.lteSim.debug.state !== state) throw new Error(`stuck in ${window.lteSim.debug.state}, wanted ${state}`); };
    for (let n = 0; n < 3; n++) { until('aim'); window.lteSim.press(); for (let i = 0; i < 20; i++) window.lteWorld.step(0.05); window.lteSim.release(); until('bite'); window.lteSim.press(); window.lteSim.release(); window.lteSim.debug.reel(); window.lteSim.press(); until('card', 100); window.lteSim.release(); document.querySelector('.hud-sheet .btn-coral').click(); }
    return document.querySelector('.hud-count').textContent;
  });
  assert.equal(caught, '3 of 3');
  await guest.locator('.offer a.btn-coral').waitFor();
  assert.match(await guest.locator('.offer a.btn-coral').getAttribute('href'), /fishing-with-locals\?book=1#book$/);
  await play('dive');
  await guest.evaluate(() => { for (const k of ['butterfly', 'clown', 'goldie', 'puffer', 'turtle']) { window.lteSim.debug.aim(k); window.lteWorld.step(0.02); window.lteSim.press(); } });
  assert.equal(await guest.locator('.hud-count').innerText(), '5 of 5');
  await play('cruise');
  await guest.evaluate(() => { window.lteSim.debug.collect(); for (let i = 0; i < 20; i++) window.lteWorld.step(0.05); window.lteSim.press(); });
  await guest.locator('.offer').waitFor({ timeout: 15000 });
  say('play the fishing, diving and boat simulations, each ends with a booking offer');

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
