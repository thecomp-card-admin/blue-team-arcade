// Comp Kit offline + smoke test (Playwright, Chromium). Copy into every app; add app checks at the marked spot.
// Run: npm i -D playwright && npx playwright install chromium && node tests/offline.js
// Env: CHROME=/path/to/chrome (use an existing browser), BASE=/<repo>/ (default: /<package name>/), SHOTS=dir (screenshots).
// Serves the repo under BASE like GitHub Pages does.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const BASE = process.env.BASE || '/' + PKG.name + '/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };

function serve() {
  const srv = http.createServer(function (req, res) {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!p.startsWith(BASE)) { res.writeHead(404); return res.end(); }
    p = path.join(ROOT, p.slice(BASE.length));
    if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise(function (r) { srv.listen(0, '127.0.0.1', function () { r(srv); }); });
}

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' (' + detail + ')' : ''));
  if (!ok) failures++;
}

(async function () {
  const srv = await serve();
  const url = 'http://127.0.0.1:' + srv.address().port + BASE;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const errors = [];
  ctx.on('page', function (p) {
    p.on('console', function (m) { if (m.type() === 'error') errors.push(m.text() + (process.env.DEBUG ? ' @' + JSON.stringify(m.location()) : '')); });
    p.on('pageerror', function (e) { errors.push(String(e)); });
    p.on('requestfailed', function (r) { if (process.env.DEBUG) console.log('requestfailed', r.url()); });
  });
  const page = await ctx.newPage();

  // 0. Saved progress from an older version must survive the upgrade.
  const SAVED = JSON.stringify({ app: 'blue-team-arcade', schema: 1, updatedAt: '2026-12-18T12:00:00.000Z', data: {
    cards: { 'keep-me': { box: 4, due: '2099-01-01', right: 9, wrong: 1, last: '2026-12-18' } }, runs: [{ at: '2026-12-18T12:00:00.000Z', score: 777, level: 3, correct: 12, wrong: 2, missed: [] }],
    best: 777, flags: {}, days: {}, settings: { examDate: '2026-12-31', set: 'all', domain: 'all' } } });
  await page.goto(url + 'tests-blank'); // 404 page on the same origin, to seed storage before the app loads
  await page.evaluate(function (v) { localStorage.setItem('blue-team-arcade:data', v); }, SAVED);
  errors.length = 0; // the seeding page is a deliberate 404

  // 1. Install + precache.
  await page.goto(url);
  await page.waitForFunction(function () { return navigator.serviceWorker && navigator.serviceWorker.controller; }, null, { timeout: 15000 }).catch(function () {});
  await page.reload();
  await page.waitForFunction(function () { return !!navigator.serviceWorker.controller; }, null, { timeout: 15000 });
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const version = /VERSION = '([^']+)'/.exec(sw)[1];
  const assets = eval(/const ASSETS = (\[[\s\S]*?\]);/.exec(sw)[1]);
  const missing = assets.filter(function (a) { const f = a === './' ? 'index.html' : a.endsWith('/') ? a + 'index.html' : a; return !fs.existsSync(path.join(ROOT, f)); });
  check('every ASSETS entry exists on disk', missing.length === 0, missing.join(', '));
  const cached = await page.evaluate(async function (v) { const c = await caches.open(v); return (await c.keys()).length; }, version);
  check('SW precache count matches ASSETS', cached === assets.length, 'cache ' + cached + ' / assets ' + assets.length);
  const themed = await page.evaluate(function () { return [].some.call(document.styleSheets, function (s) { return /theme\.css$/.test(s.href || ''); }); });
  check('theme.css is linked', themed);

  // 2. Offline reload of / and /echo/.
  await ctx.setOffline(true);
  await page.reload(); await page.waitForLoadState('load');
  check('offline reload: / renders', (await page.evaluate(function () { return document.body.innerText.trim().length; })) > 0);
  const echo = await ctx.newPage();
  await echo.setViewportSize({ width: 1280, height: 800 });
  await echo.goto(url + 'echo/'); await echo.waitForLoadState('load'); await echo.waitForTimeout(400);
  check('offline /echo/ renders', (await echo.evaluate(function () { return document.body.innerText.trim().length; })) > 0);
  const fits = await echo.evaluate(function () { return document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
  check('/echo/ fits 1280x800 without scrolling', fits);
  await ctx.setOffline(false);

  // 3. Demo mode shows the banner and never touches real data.
  const before = await page.evaluate(function () { return JSON.stringify(Object.assign({}, localStorage)); });
  await page.goto(url + '?demo=1'); await page.waitForSelector('.demo-banner');
  const after = await page.evaluate(function () { return JSON.stringify(Object.assign({}, localStorage)); });
  check('demo mode never touches localStorage', before === after);

  // 4. App checks.
  await page.goto(url + '#/play'); await page.waitForSelector('[data-act=start]');
  const kept = await page.evaluate(function () { const d = JSON.parse(localStorage.getItem('blue-team-arcade:data')).data; return d.cards['keep-me'] && d.cards['keep-me'].box === 4 && d.best === 777; });
  check('saved progress survives the upgrade (box 4 card, best 777)', !!kept);
  check('menu shows saved best', /777/.test(await page.textContent('#view')));
  await page.click('[data-act=start]'); await page.waitForSelector('.tile');
  check('Acronym Avalanche deals 4 tiles', (await page.$$('.tile')).length === 4);
  await page.goto(url + '#/map'); await page.waitForSelector('.cell');
  check('heatmap renders 27 objectives', (await page.$$('.cell')).length === 27);
  const foot = await page.textContent('.footer');
  check('unofficial footer present', /Unofficial/.test(foot) && /not affiliated with CompTIA/.test(foot));
  const logo = await page.evaluate(function () { return document.documentElement.innerHTML.toLowerCase().indexOf('comptia-logo') < 0 && ![].some.call(document.images, function (i) { return /comptia/i.test(i.src); }); });
  check('no CompTIA logo image', logo);
  const echo2 = await ctx.newPage(); await echo2.setViewportSize({ width: 1280, height: 800 });
  await echo2.goto(url + 'echo/'); await echo2.waitForSelector('[data-act=play]');
  await echo2.click('[data-act=play]'); await echo2.waitForSelector('.tile');
  const efit = await echo2.evaluate(function () { return document.documentElement.scrollHeight <= innerHeight + 1; });
  check('/echo/ game fits 1280x800', efit);
  await echo2.close();

  check('no console errors', errors.length === 0, errors.join(' | '));
  await browser.close(); srv.close();
  console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
