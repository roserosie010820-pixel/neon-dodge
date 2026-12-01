// NEON DODGE live playtest — the game played for real in a headless browser.
// Run: node test/playtest.mjs (exit 0 = all pass).
// Starts the game with a click, steers with keys for 10 s, and checks the score moves,
// the ship moves, and no page or console errors occur.
import fs from 'node:fs';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/home/hatch/workspace/makefun/game-dev/node_modules/');
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = 8332;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

let failures = [];
function check(name, cond, extra) {
  if (cond) console.log('ok -', name, extra !== undefined ? `(${extra})` : '');
  else { failures.push(name); console.log('FAIL -', name, extra !== undefined ? `(${extra})` : ''); }
}

const server = createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = join(ROOT, urlPath === '/' ? 'game/index.html' : urlPath);
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }
  const stream = createReadStream(file);
  stream.on('open', () => {
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    stream.pipe(res);
  });
  stream.on('error', () => {
    res.writeHead(404);
    res.end('not found');
  });
});
await new Promise((resolve) => server.listen(PORT, resolve));

const browser = await chromium.launch();
const pageErrors = [];
const consoleErrors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
page.on('pageerror', (err) => pageErrors.push(String(err)));

try {
  await page.goto(`http://localhost:${PORT}/game/index.html?seed=7`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 10000 });
  const before = await page.evaluate(() => ({ screen: window.__game.screen, score: window.__game.world.state.score }));
  check('title screen on load', before.screen === 'title', before.screen);
  // Click to start, then steer with keys for 10 s.
  await page.mouse.click(640, 360);
  await page.waitForTimeout(500);
  const started = await page.evaluate(() => window.__game.screen);
  check('click starts the game', started === 'play', started);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(7000);
  const after = await page.evaluate(() => ({
    screen: window.__game.screen,
    score: window.__game.world.state.score,
    wave: window.__game.world.state.wave,
    lives: window.__game.world.state.lives,
    x: window.__game.world.state.ship.x,
    y: window.__game.world.state.ship.y,
  }));
  console.log('   after 10 s:', JSON.stringify(after));
  check('still playing after 10 s', after.screen === 'play', after.screen);
  check('score moved (orbs / wave bonus scored)', after.score > 0, `score=${after.score}`);
  check('ship moved from its start', Math.abs(after.x - 640) > 20 || Math.abs(after.y - 560) > 20, `x=${after.x.toFixed(0)} y=${after.y.toFixed(0)}`);
  // Restart path: force game over by parking the ship in hazards until it dies, then Space restarts.
  await page.evaluate(() => {
    const w = window.__game.world;
    w.state.lives = 1;
    w.state.ship.invulnerable = 0;
    const h = w.state.hazards.find((i) => !i.active);
    h.active = true; h.kind = 0; h.w = 32; h.h = 64;
    h.x = w.state.ship.x - 16; h.y = w.state.ship.y - 10; h.vx = 0; h.vy = 0; h.grazed = true;
  });
  await page.waitForTimeout(1500);
  const over = await page.evaluate(() => ({ screen: window.__game.screen, score: window.__game.world.state.score }));
  check('death reaches the game over screen', over.screen === 'over', JSON.stringify(over));
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  const restarted = await page.evaluate(() => ({
    screen: window.__game.screen,
    score: window.__game.world.state.score,
    wave: window.__game.world.state.wave,
    lives: window.__game.world.state.lives,
  }));
  check('Space restarts instantly into wave 1', restarted.screen === 'play' && restarted.score === 0 && restarted.wave === 1 && restarted.lives === 3, JSON.stringify(restarted));
} finally {
  check('no page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | ') || 'none');
  await browser.close();
  server.close();
}

if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nPLAYTEST PASSED.');
