// Blue Team Arcade accounts + sync, end to end against the local Supabase stand-in
// (tests/supa-standin.js: real Postgres 16 running supabase/slate.sql). Each browser context = one device.
// If ../tax-office exists it is served on the same origin to prove one sign-in covers both apps.
// Run: CHROME=/usr/bin/google-chrome node tests/sync.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const S = require('./supa-standin.js');

const ROOT = path.resolve(__dirname, '..');
const TAX = path.resolve(ROOT, '..', 'tax-office');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let failures = 0;
function check(name, ok, detail) { console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' (' + detail + ')' : '')); if (!ok) failures++; }
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
async function until(fn, ms, what) { const end = Date.now() + (ms || 8000); while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(150); } throw new Error('timeout: ' + what); }
function serve(cfgJs) {
  const mounts = { '/blue-team-arcade/': ROOT };
  if (fs.existsSync(path.join(TAX, 'app.js'))) mounts['/tax-office/'] = TAX;
  const srv = http.createServer(function (req, res) {
    const p0 = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const base = Object.keys(mounts).find(function (b) { return p0.startsWith(b); });
    if (!base) { res.writeHead(404); return res.end(); }
    if (p0 === base + 'config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(cfgJs); }
    let p = path.join(mounts[base], p0.slice(base.length));
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise(function (r) { srv.listen(0, '127.0.0.1', function () { r({ srv: srv, tax: !!mounts['/tax-office/'] }); }); });
}

(async function () {
  const sb = await S.start();
  await sb.addUser('vp@example.com');
  const sv = await serve("export const SUPABASE = { url: '" + sb.url + "', key: '" + sb.key + "' };");
  const origin = 'http://127.0.0.1:' + sv.srv.address().port, url = origin + '/blue-team-arcade/';
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  async function device(vw) {
    const ctx = await browser.newContext({ viewport: vw || { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', function (e) { errors.push(String(e)); });
    page.on('dialog', function (d) { d.accept(); });
    return { ctx: ctx, page: page };
  }
  const data = function (pg) { return pg.evaluate(function () { const e = JSON.parse(localStorage.getItem('blue-team-arcade:data') || 'null'); return e && e.data; }); };
  const syncNow = async function (pg) { await pg.goto(url + '#/data'); await pg.waitForSelector('#account [data-a=now]'); await pg.click('#account [data-a=now]'); };
  async function signIn(pg, email, at) {
    await pg.goto(at || (url + '#/data')); await pg.waitForSelector('#account [data-k=email]');
    await pg.fill('#account [data-k=email]', email); await pg.click('#account form button[type=submit]');
    await pg.waitForSelector('#account [data-k=code]');
    await pg.fill('#account [data-k=code]', sb.code(email)); await pg.click('#account form[data-f=code] button[type=submit]');
    await pg.waitForSelector('#account [data-a=out]');
  }
  const grade = function (pg, id, ok) { return pg.evaluate(async function (a) { const E = await import(location.origin + '/blue-team-arcade/app/engine.js'); E.grade(a.id, a.ok); }, { id: id, ok: ok }); };

  // Device 1 has v0.4 progress from before accounts.
  const d1 = await device();
  await d1.page.goto(url + 'manifest.webmanifest');
  await d1.page.evaluate(function () {
    localStorage.setItem('blue-team-arcade:data', JSON.stringify({ app: 'blue-team-arcade', schema: 1, data: {
      cards: { aes: { box: 4, due: '2026-12-25', right: 3, wrong: 0, last: '2026-12-15T10:00:00.000Z' }, 'port:rdp': { box: 2, due: '2026-12-19', right: 1, wrong: 0, last: '2026-12-16T10:00:00.000Z' } },
      runs: [{ at: '2026-12-15T11:00:00.000Z', score: 777, level: 5, correct: 30, missed: 2, mode: 'phone' }], best: 777, flags: { saml: '2026-12-15' },
      days: { '2026-12-15': { n: 4, ok: 3 } }, settings: { examDate: '2026-12-30', set: '801', domain: 'all' },
      pd: { waves: { w1: { tries: 2, stars: 3, best: 1300, last: '2026-12-16T12:00:00.000Z' } }, ports: { 22: { ok: 3, bad: 0 } }, drafts: { w2: [{ a: 'allow', t: 'TCP', p: '443', s: 'any' }] } } } }));
  });
  await signIn(d1.page, 'vp@example.com');
  await until(async function () { return (await sb.rows("where app='blue-team-arcade'")).length >= 10; }, 8000, 'upload');
  const st = (await sb.rows("where app='blue-team-arcade'")).map(function (r) { return r.store; }).sort().join(',');
  check('first sign-in uploads cards, best, run, flag, day, settings, Port Defense', st === 'card,card,day,flag,pdd,pdp,pdw,run,set,stat', st);
  const best = (await sb.rows("where app='blue-team-arcade' and store='stat'"))[0];
  check('hi-score record uses the score as its stamp', Number(best.u) === 777 && best.data.v === 777, best.u);

  // Device 2 (Echo) fresh: downloads everything.
  const d2 = await device({ width: 1280, height: 800 });
  await signIn(d2.page, 'vp@example.com');
  await until(async function () { const d = await data(d2.page); return d && d.best === 777 && d.cards.aes && d.cards.aes.box === 4 && d.pd.drafts.w2 && d.pd.drafts.w2.length === 1; }, 8000, 'download');
  check('fresh device downloads progress (box 4 card, hi-score 777, rule draft)', true);
  const dd = await data(d2.page);
  check('settings + flags + runs + port card arrive', dd.settings.set === '801' && dd.flags.saml === '2026-12-15' && dd.runs.length === 1 && dd.cards['port:rdp'].box === 2);
  await d2.page.goto(url + 'echo/'); await d2.page.waitForSelector('.echo-home');
  check('Echo home shows the synced hi-score', /777/.test(await d2.page.textContent('.echo-home')));

  // Newest review wins: device 1 grades offline first, device 2 grades later; device 1 comes back.
  await d1.page.goto(url + '#/data'); await d1.page.waitForSelector('#account [data-a=out]');
  await d1.ctx.setOffline(true);
  await grade(d1.page, 'aes', false);                     // older: box 1
  await sleep(1200);
  await grade(d2.page, 'aes', true);                      // newer: box 5
  await until(async function () { const r = await sb.rows("where app='blue-team-arcade' and id='aes'"); return r[0].data.box === 5; }, 6000, 'd2 push');
  await d1.ctx.setOffline(false);
  await d1.page.evaluate(function () { window.dispatchEvent(new Event('online')); });
  await until(async function () { const d = await data(d1.page); return d.cards.aes.box === 5; }, 8000, 'newest last wins');
  const srvAes = (await sb.rows("where app='blue-team-arcade' and id='aes'"))[0].data.box;
  check('same card on two devices: the newer review (box 5) wins everywhere', srvAes === 5, String(srvAes));

  // Hi-score: a lower run never overwrites; a higher one wins.
  await d2.page.evaluate(async function () { const E = await import(location.origin + '/blue-team-arcade/app/engine.js'); E.recordRun({ at: new Date().toISOString(), score: 500, level: 3, correct: 10, missed: 3, mode: 'echo' }); });
  await sleep(1500);
  await syncNow(d1.page);
  await until(async function () { const d = await data(d1.page); return d.runs.length === 2; }, 6000, 'run arrives');
  check('lower score: run history syncs, hi-score stays 777', (await data(d1.page)).best === 777 && (await data(d2.page)).best === 777);
  await d1.page.evaluate(async function () { const E = await import(location.origin + '/blue-team-arcade/app/engine.js'); E.recordRun({ at: new Date().toISOString(), score: 900, level: 6, correct: 40, missed: 1, mode: 'phone' }); });
  await sleep(1500);
  await d2.page.reload(); await d2.page.waitForSelector('.echo-home');
  await until(async function () { const d = await data(d2.page); return d.best === 900; }, 8000, 'best 900');
  check('higher score (900) reaches the Echo', true);

  // A device with an offline, newer review signs in later: its newer card wins, older ones don't.
  const d3 = await device();
  await d3.page.goto(url + 'manifest.webmanifest');
  await d3.page.evaluate(function () {
    localStorage.setItem('blue-team-arcade:data', JSON.stringify({ app: 'blue-team-arcade', schema: 1, data: {
      cards: { aes: { box: 2, due: '2026-12-20', right: 9, wrong: 9, last: '2030-01-01T00:00:00.000Z' }, 'port:rdp': { box: 1, due: '2026-12-01', right: 0, wrong: 1, last: '2026-12-01T00:00:00.000Z' } },
      runs: [], best: 10, flags: {}, days: {}, settings: { examDate: '2026-12-31', set: 'all', domain: 'all' }, pd: { waves: {}, ports: {}, drafts: {} } } }));
  });
  await signIn(d3.page, 'vp@example.com');
  await until(async function () { const r = await sb.rows("where app='blue-team-arcade' and id='aes'"); return r[0].data.right === 9; }, 8000, 'd3 newer card');
  const d3d = await data(d3.page);
  check('first sign-in: this device\'s newer review wins (aes)', true);
  check('first sign-in: the account\'s newer review wins (port:rdp) and hi-score 900 kept', d3d.cards['port:rdp'].box === 2 && d3d.best === 900, JSON.stringify(d3d.cards['port:rdp']) + ' best ' + d3d.best);

  // One sign-in covers every Comp app in the browser (same origin).
  if (sv.tax) {
    await d2.page.goto(origin + '/tax-office/#settings'); await d2.page.waitForSelector('#account');
    await d2.page.waitForSelector('#account [data-a=out]', { timeout: 5000 }).catch(function () {});
    check('Tax Office on the same origin is already signed in (no second sign-in)', !!(await d2.page.$('#account [data-a=out]')));
  } else console.log('SKIP shared-session check (../tax-office not found)');

  // Swipe never fires inside a game; demo never syncs.
  await d1.ctx.close(); await d2.ctx.close(); await d3.ctx.close(); await sleep(800);
  const before = sb.log.length;
  const d4 = await device();
  await d4.page.goto(url + '?demo=1#/data'); await d4.page.waitForSelector('#account'); await sleep(1200);
  check('demo mode: no server calls', sb.log.length === before, String(sb.log.length - before));

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); sv.srv.close(); await sb.stop();
  console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
