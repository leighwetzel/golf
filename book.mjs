// Books one Oak Hills Park tee time for Rick Wetzel on foreUP.
// Steps mirror Rick's own booking (screen recording, Nov 12, 2026).
// MODE=dry-run stops at the Book Time box and taps Close (nothing is booked).
// MODE=book taps Book Time, fills names, taps Submit.
//
// This script never tries to get around reCAPTCHA. If the course's
// protection rejects it, it stops and says so.

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { toMinutes, fmt, parseTile, pickTile } from './lib.mjs';

const BOOKING_URL = 'https://foreupsoftware.com/index.php/booking/22739/11739#teetimes';
const PLAYER_ONE = 'Rick Wetzel';
const OTHER_PLAYER = 'Guest';
const OUT = 'artifacts';

const env = process.env;
const req = {
  date: (env.TEE_DATE || '').trim(), // YYYY-MM-DD
  time: (env.TEE_TIME || '').trim(), // Eastern, e.g. 08:00 or 8:00am
  players: Number(env.PLAYERS),
  carts: String(env.CARTS || '').toLowerCase() === 'yes',
  mode: env.MODE === 'book' ? 'book' : 'dry-run',
};

const log = [];
const note = (m) => { console.log(m); log.push(m); };
let step = 0;
const shot = (page, name) =>
  page
    .screenshot({ path: `${OUT}/${String(++step).padStart(2, '0')}-${name}.png`, fullPage: true })
    .catch(() => {});

async function finish(status, detail) {
  const summary = [
    `## ${status}`,
    '',
    `Request: ${req.date} at ${req.time}, ${req.players} player(s), carts ${req.carts ? 'yes' : 'no'}, mode ${req.mode}`,
    '',
    detail,
    '',
    '### Log',
    ...log.map((l) => `- ${l}`),
  ].join('\n');
  await fs.writeFile(`${OUT}/result.md`, summary);
  if (env.GITHUB_STEP_SUMMARY) await fs.appendFile(env.GITHUB_STEP_SUMMARY, summary + '\n');
  console.log('\n' + summary);
  if (env.HEADED === '1' && process.stdin.isTTY) {
    console.log('\nBrowser left open so you can look. Press Return to close it.');
    await new Promise((r) => process.stdin.once('data', r));
  }
  process.exit(status.startsWith('OK') ? 0 : 1);
}

// ---------- check inputs ----------
const dm = req.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
if (!dm) throw new Error('Date must look like 2027-04-18');
const wanted = toMinutes(req.time);
if (![1, 2, 3, 4].includes(req.players)) throw new Error('Players must be 1-4');
// On a Mac, the password can live in Keychain (service "golf-foreup") instead of an env variable.
if (!env.FOREUP_PASSWORD && process.platform === 'darwin') {
  try {
    env.FOREUP_PASSWORD = execFileSync('security', ['find-generic-password', '-s', 'golf-foreup', '-w'], { encoding: 'utf8' }).trim();
  } catch { /* not in Keychain */ }
}
if (!env.FOREUP_EMAIL && process.platform === 'darwin') {
  try {
    const info = execFileSync('security', ['find-generic-password', '-s', 'golf-foreup'], { encoding: 'utf8' });
    env.FOREUP_EMAIL = (info.match(/"acct"<blob>="([^"]+)"/) || [])[1] || '';
  } catch { /* not in Keychain */ }
}
if (!env.FOREUP_EMAIL || !env.FOREUP_PASSWORD) throw new Error('Missing FOREUP_EMAIL, or the password (env FOREUP_PASSWORD or Keychain item "golf-foreup")');
const [year, month, day] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];

await fs.mkdir(OUT, { recursive: true });

// Click the first element with exact text `value` that comes after the label `label`.
async function pickAfterLabel(scope, label, value) {
  const el = scope
    .locator(`xpath=.//*[normalize-space(text())="${label}"]/following::*[normalize-space(text())="${value}"][1]`)
    .first();
  await el.click({ timeout: 10_000 });
}

// For error reports: where we are and what can be clicked (never includes typed values).
async function describePage(page) {
  try {
    await fs.writeFile(`${OUT}/page.html`, await page.content());
    const info = await page.evaluate(() => {
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const clickables = [...document.querySelectorAll('button, a, [role="button"], input[type="submit"]')]
        .filter(vis)
        .map((el) => `${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).trim().split(/\s+/).slice(0, 3).join('.') : ''}: "${(el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`)
        .filter((t) => !t.endsWith(': ""'))
        .slice(0, 40);
      const text = document.body.innerText.replace(/\s+/g, ' ').slice(0, 600);
      return { url: location.href, title: document.title, clickables, text };
    });
    return [
      `- URL: ${info.url}`,
      `- Title: ${info.title}`,
      `- Page text (start): ${info.text}`,
      '',
      'Clickable items:',
      ...info.clickables.map((c) => `- \`${c}\``),
    ].join('\n');
  } catch (e) {
    return `(could not read the page: ${e.message.split('\n')[0]})`;
  }
}

// HEADED=1 opens a visible browser window so you can watch it work.
const browser = await chromium.launch({ headless: env.HEADED !== '1', slowMo: env.HEADED === '1' ? 250 : 0 });
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.setDefaultTimeout(20_000);

try {
  // 1. Booking page -> Member
  note('Opening the Oak Hills booking page');
  await page.goto(BOOKING_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
  await shot(page, 'start');
  const member = page
    .locator('button:visible, a:visible, [role="button"]:visible')
    .filter({ hasText: /^\s*Member\s*$/i })
    .first();
  await member.waitFor({ state: 'visible', timeout: 30_000 });
  await member.click();

  // 2. Log in
  note('Logging in');
  const loginBox = page.locator('.modal:visible').first();
  await loginBox.getByPlaceholder('Email').fill(env.FOREUP_EMAIL);
  await loginBox.getByPlaceholder('Password').fill(env.FOREUP_PASSWORD);
  await loginBox.getByText('Log In', { exact: true }).click();
  try {
    await page.getByText('Booking as', { exact: false }).first().waitFor({ timeout: 20_000 });
  } catch {
    await shot(page, 'login-failed');
    await finish('FAILED: login', `Could not log in. The password may have changed, or the login screen looks different.\n\n### What the page showed\n\n${await describePage(page)}`);
  }
  note('Logged in');
  await shot(page, 'logged-in');

  // 3. Date, players, 18 holes. If the date isn't open yet (started a bit before 6:00 a.m. ET),
  //    reload every few seconds for up to 5 minutes until its tee times appear.
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const target = `${monthNames[month - 1]} ${year}`;
  const deadline = Date.now() + 5 * 60_000;
  let tileLoc, n = 0, attempt = 0;
  while (true) {
    attempt++;
    if (attempt === 1) note(`Picking ${req.date}`);
    for (let i = 0; i < 13; i++) {
      const shown = await page.getByText(/^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/).first().innerText();
      if (shown.trim() === target) break;
      await page.locator('.datepicker .next, th.next').first().click();
      await page.waitForTimeout(400);
    }
    const dayCell = page.locator('td.day:not(.old):not(.new)').filter({ hasText: new RegExp(`^\\s*${day}\\s*$`) }).first();
    if (!/disabled/.test((await dayCell.getAttribute('class')) || '')) {
      await dayCell.click();
      await page.waitForTimeout(1500);
      await pickAfterLabel(page, 'Players', String(req.players));
      await pickAfterLabel(page, 'Holes', '18');
      await page.waitForTimeout(2000);
      tileLoc = page.locator('.time-tile');
      if ((await tileLoc.count()) === 0) tileLoc = page.locator('.time');
      n = await tileLoc.count();
    }
    if (n > 0) break;
    if (Date.now() > deadline) {
      await shot(page, 'no-times');
      await finish('FAILED: no tee times found', `No tee times showed for that date after 5 minutes of trying (closed, not open yet, or the page layout changed).\n\n### What the page showed\n\n${await describePage(page)}`);
    }
    if (attempt === 1) note('Date not open yet; checking again every 3 seconds (up to 5 minutes)');
    await page.waitForTimeout(3000);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
    // After a reload the site may ask Member/Public again.
    const again = page.locator('button:visible, a:visible').filter({ hasText: /^\s*Member\s*$/i }).first();
    if (await again.isVisible().catch(() => false)) { await again.click(); await page.waitForTimeout(1500); }
  }
  if (attempt > 1) note(`Date opened after ${attempt} checks`);
  await shot(page, 'date-picked');

  // 4. Read the tee times and choose one
  const tiles = [];
  for (let i = 0; i < n; i++) {
    const t = parseTile(await tileLoc.nth(i).innerText().catch(() => ''));
    if (t) tiles.push({ ...t, index: i });
  }
  note(`Found ${tiles.length} tee times`);
  const choice = pickTile(tiles, wanted, req.players);
  if (!choice) {
    const near = tiles
      .filter((t) => t.holes === 18 && t.spots >= req.players)
      .sort((a, b) => Math.abs(a.minutes - wanted) - Math.abs(b.minutes - wanted))
      .slice(0, 3)
      .map((t) => fmt(t.minutes));
    await finish(
      'NOT BOOKED: nothing within 30 minutes',
      `Nothing open for ${req.players} within 30 minutes of ${fmt(wanted)}. Nearest open: ${near.join(', ') || 'none'}.`,
    );
  }
  note(`Chose ${fmt(choice.minutes)} (${choice.offset === 0 ? 'exact' : `${choice.offset > 0 ? '+' : ''}${choice.offset} min`})`);

  // 5. Tap it -> 5-minute hold, Book Time box
  await tileLoc.nth(choice.index).click();
  const box = page.locator('.modal:visible').filter({ hasText: 'Book Time' }).first();
  await box.waitFor();
  note('Slot held; Book Time box open');
  // The box marks its buttons with data-field / data-value (seen on the live page, Dec 6, 2026).
  const pick = async (field, value) => {
    const btn = box.locator(`[data-field="${field}"] [data-value="${value}"]`).first();
    if (!(await btn.isVisible().catch(() => false))) return false;
    if (!/\bactive\b/.test((await btn.getAttribute('class')) || '')) await btn.click();
    return true;
  };
  if (!(await pick('players', String(req.players)))) {
    throw new Error(`This time can't take ${req.players} player(s)`);
  }
  // Carts are hidden on some days (e.g. winter); then there's nothing to choose.
  if (!(await pick('carts', req.carts ? 'yes' : 'no'))) {
    note(`No cart option offered for this time${req.carts ? ' (you asked for a cart)' : ''}`);
  }
  await shot(page, 'book-time-box');

  if (req.mode !== 'book') {
    await box.getByText('Close', { exact: true }).click();
    note('Dry run: tapped Close; nothing booked');
    await finish('OK: dry run', `Would have booked ${fmt(choice.minutes)} on ${req.date}. Hold released.`);
  }

  // 6. Book Time (this is where reCAPTCHA is checked)
  // The page has hidden copies of this button; target the live one by its class.
  const bookBtn = page.locator('button.js-book-button:visible').first();
  try {
    await bookBtn.click({ timeout: 8_000 });
  } catch (e) {
    // A normal click didn't land (something on top of it, or still animating). Log why, then click it directly.
    note(`Normal click on Book Time didn't land: ${e.message.split('\n').slice(0, 4).join(' | ')}`);
    await bookBtn.click({ force: true, timeout: 8_000 });
  }
  note('Tapped Book Time');
  await page.waitForTimeout(4000);
  await shot(page, 'after-book-time');
  // If Google shows its picture puzzle, a person has to answer it. The script never tries to.
  const puzzle = page.locator('iframe[title*="challenge" i]');
  if (await puzzle.isVisible().catch(() => false)) {
    if (env.HEADED !== '1') {
      await finish('FAILED: reCAPTCHA puzzle', 'Google asked for a picture puzzle and nobody was at the screen. Nothing was booked; the hold will expire.');
    }
    note('Picture puzzle shown; waiting for a person to answer it (up to 4 minutes)');
    process.stdout.write('\x07\n>>> Solve the picture puzzle in the browser window to finish booking. <<<\n\x07');
    try {
      await puzzle.waitFor({ state: 'hidden', timeout: 240_000 });
    } catch {
      await finish('NOT BOOKED: puzzle not answered', 'The picture puzzle wasn\'t answered in time. Nothing was booked; the hold will expire.');
    }
    note('Puzzle answered');
    await page.waitForTimeout(3000);
    await shot(page, 'after-puzzle');
  }

  // 7. Names screen -> Submit
  const form = page.locator('.modal:visible').last();
  const inputs = form.locator('input[type="text"]:visible, input:not([type]):visible');
  const count = await inputs.count();
  note(`Names screen: ${count} name field(s)`);
  for (let i = 0; i < Math.min(count, req.players); i++) {
    const current = (await inputs.nth(i).inputValue()).trim();
    if (current) continue; // already filled (e.g. Rick's own name)
    await inputs.nth(i).fill(i === 0 ? PLAYER_ONE : OTHER_PLAYER);
  }
  await shot(page, 'names-filled');
  await form.getByRole('button', { name: /submit/i }).click();
  note('Tapped Submit');
  await page.waitForTimeout(4000);
  await shot(page, 'after-submit');

  const after = (await page.locator('body').innerText()).toLowerCase();
  if (/confirm|reserved|reservation|success|thank/.test(after)) {
    await finish('OK: booked', `Booked ${fmt(choice.minutes)} on ${req.date} for ${req.players}.`);
  }
  await finish('CHECK: unclear', 'Submit was tapped but no confirmation text was found. Check the screenshots and his email.');
} catch (err) {
  await shot(page, 'error');
  // If a Book Time box is open, close it so the held slot is released right away.
  if (req.mode !== 'book' || !log.includes('Tapped Book Time')) {
    await page.locator('.modal:visible').getByText('Close', { exact: true }).first().click({ timeout: 3000 }).catch(() => {});
  }
  note(`Error: ${err.message.split('\n').slice(0, 4).join(' | ')}`);
  const diag = await describePage(page);
  await finish('FAILED: script error', `A step did not go as expected.\n\n### What the page showed\n\n${diag}`);
} finally {
  await browser.close();
}
