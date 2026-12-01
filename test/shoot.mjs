// NEON DODGE screenshot staging — ?shot= scenes, real renders, JPEG quality ladder.
// Run: node test/shoot.mjs (exit 0 = all 4 shots staged, shot, and under 256 KiB).
// Output: screenshots/1-cover.jpg, 2-wave3.jpg, 3-risk.jpg, 4-over.jpg (1280x720).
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
const SHOTS = path.join(ROOT, 'screenshots');
const PORT = 8331;
const SEED = 7;
const MAX_BYTES = 256 * 1024;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

const SHOT_LIST = [
  { name: '1-cover.jpg', query: '?shot=cover&seed=7' },
  { name: '2-wave3.jpg', query: '?shot=wave3&seed=7' },
  { name: '3-risk.jpg', query: '?shot=risk&seed=7' },
  { name: '4-over.jpg', query: '?shot=over&seed=7' },
];

fs.mkdirSync(SHOTS, { recursive: true });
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
console.log('server on', PORT);

const browser = await chromium.launch();
const pageErrors = [];
const consoleErrors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
page.on('pageerror', (err) => pageErrors.push(String(err)));

try {
  for (const shot of SHOT_LIST) {
    await page.goto(`http://localhost:${PORT}/game/index.html${shot.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    const out = path.join(SHOTS, shot.name);
    let quality = 90;
    let size = 0;
    for (;;) {
      await page.screenshot({ path: out, type: 'jpeg', quality });
      size = fs.statSync(out).size;
      if (size <= MAX_BYTES || quality <= 40) break;
      quality -= 6;
    }
    console.log(`   ${shot.name} ${(size / 1024).toFixed(1)} KiB (quality=${quality})`);
    check(`${shot.name}: <=256 KiB`, size <= MAX_BYTES, `${(size / 1024).toFixed(1)} KiB @q${quality}`);
  }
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
console.log('\nSHOOT PASSED.');
