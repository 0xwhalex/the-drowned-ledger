// shots.mjs — screenshots + headless play pass for The Drowned Ledger.
// Serves game/ on localhost, stages the ?shot= states, captures
// 1280x720 JPEGs, then plays a real duel with mouse and keyboard:
// pick a card, play it into a lane, end the turn, open the voyage
// map and feats — reporting console/page/network errors.
// Run: node shottool/shots.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { statSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/makefun/best-racing-game-20261202-2000/shottool/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js');
const CHROME = '/home/hatch/.cache/puppeteer/chrome/linux-158.0.8127.91/chrome-linux64/chrome';
const PORT = 8164;
const ROOT = new URL('../game/', import.meta.url).pathname;
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  try {
    const body = await readFile(path.join(ROOT, rel));
    res.writeHead(200, { 'content-type': TYPES[path.extname(rel)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(PORT, r));
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [], requests = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(`http://localhost:${PORT}`)) requests.push(r.url()); });

const SHOTS = [
  ['1-table.jpg', '?shot=cover'],
  ['2-title.jpg', '?shot=title'],
  ['3-win.jpg', '?shot=win'],
  ['4-loss.jpg', '?shot=loss'],
];
for (const [name, query] of SHOTS) {
  await page.goto(`http://localhost:${PORT}/${query}`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 700));
  await page.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 80 });
  console.log(name, statSync(path.join(OUT, name)).size, 'bytes');
}

// Real-input play pass on a seeded duel.
await page.goto(`http://localhost:${PORT}/?seed=4242`, { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 500));
const snap = () => page.evaluate(() => window.DrownedLedger.snapshot());
console.log('start:', await snap());
console.log('counts:', await page.evaluate(() => window.DrownedLedger.counts));

// Click the first affordable hand card, then lane 1, for real.
const playSpot = await page.evaluate(() => {
  const s = window.DrownedLedger.state;
  const idx = s.hand.findIndex((c) => c.cost <= s.ink);
  const cardEl = document.querySelectorAll('#hand .hand-card')[idx];
  const laneEl = document.querySelectorAll('.lane')[0];
  const cr = cardEl.getBoundingClientRect();
  const lr = laneEl.getBoundingClientRect();
  return {
    card: { x: cr.left + cr.width / 2, y: cr.top + cr.height / 2 },
    lane: { x: lr.left + lr.width / 2, y: lr.top + lr.height / 2 },
    handBefore: s.hand.length,
  };
});
await page.mouse.click(playSpot.card.x, playSpot.card.y);
await new Promise((r) => setTimeout(r, 250));
await page.mouse.click(playSpot.lane.x, playSpot.lane.y);
await new Promise((r) => setTimeout(r, 400));
const afterPlay = await snap();
console.log('after card -> lane 1:', afterPlay);
if (afterPlay.hand >= playSpot.handBefore && afterPlay.water[0] === 0) {
  throw new Error('card play did not change the table');
}

// Keyboard: pick an affordable card by number, move lane, Enter, E.
const keyNum = await page.evaluate(() => {
  const s = window.DrownedLedger.state;
  s.ink = 9; // ensure the keyboard play is a real play
  return String(s.hand.findIndex((c) => c.cost <= s.ink) + 1);
});
await page.keyboard.press(keyNum);
await page.keyboard.press('ArrowRight');
await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 300));
console.log('after keyboard play:', await snap());
await page.keyboard.press('e');
await new Promise((r) => setTimeout(r, 500));
const afterTurn = await snap();
console.log('after end turn (clash):', afterTurn);
if (afterTurn.turn < 2 && afterTurn.phase === 'play') throw new Error('turn did not advance');

// Overlays: voyage map (48 ports), feats (36), help.
await page.keyboard.press('v');
await new Promise((r) => setTimeout(r, 300));
console.log('voyage:', await page.$eval('#panel-title', (el) => el.textContent),
  'port nodes:', await page.$$eval('.port-node', (els) => els.length));
if (await page.$$eval('.port-node', (els) => els.length) !== 48) throw new Error('voyage chart must draw 48 ports');
await page.keyboard.press('Escape');
await page.keyboard.press('f');
await new Promise((r) => setTimeout(r, 300));
console.log('feats:', await page.$eval('#panel-title', (el) => el.textContent),
  'feat cells:', await page.$$eval('.feat-cell', (els) => els.length));
await page.keyboard.press('Escape');
await page.keyboard.press('h');
await new Promise((r) => setTimeout(r, 300));
console.log('help:', await page.$eval('#panel-title', (el) => el.textContent));
await page.keyboard.press('Escape');

// End screens say the word and show the route: VICTORY with the
// next harbour named, DEFEAT with the lost leg marked.
for (const [query, word, mark] of [['?shot=win', 'VICTORY', 'next harbour'], ['?shot=loss', 'DEFEAT', 'just-lost']]) {
  await page.goto(`http://localhost:${PORT}/${query}`, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 400));
  const text = await page.$eval('#panel-body', (el) => el.innerHTML);
  const stops = await page.$$eval('.route-stop', (els) => els.length);
  console.log(query, word, text.includes(word), 'route stops:', stops);
  if (!text.includes(word) || !text.includes(mark) || stops !== 12) {
    throw new Error(`${query} must show ${word} and the 12-leg route strip`);
  }
}

console.log('console/page errors:', errors.length, errors);
console.log('external requests:', requests.length, requests);
await browser.close();
server.close();
if (errors.length || requests.length) process.exit(1);
console.log('play pass OK');
