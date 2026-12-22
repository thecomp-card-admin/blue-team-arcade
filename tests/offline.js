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
  await page.waitForTimeout(500); errors.length = 0; // the seeding page is a deliberate 404 (and its /favicon.ico)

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
  // Harder Avalanche: decoys load, wrong tiles are look-alikes, never the same acronym or expansion.
  const hard = await page.evaluate(async function () {
    const E = await import('./app/engine.js'); await E.loadPacks();
    const P = E.pack(); let bad = 0, sim = 0, n = 0;
    P.items.forEach(function (it) {
      const ch = E.choices(it);
      if (ch.length !== 4 || ch.filter(function (c) { return c.right; }).length !== 1) bad++;
      if (ch.some(function (c) { return !c.right && (c.text.toLowerCase() === it.x.toLowerCase() || (c.from || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === it.a.toUpperCase().replace(/[^A-Z0-9]/g, '')); })) bad++;
      ch.forEach(function (c) { if (!c.right) { n++; if (E.lookAlike(it, { a: c.from, x: c.text }) >= 3) sim++; } });
    });
    const d = await (await fetch('./packs/decoys.json')).json();
    const clash = d.items.filter(function (x) { return P.items.some(function (i) { return i.a.toUpperCase() === x.a.toUpperCase() || i.x.toLowerCase() === x.x.toLowerCase(); }); }).length;
    return { bad: bad, sim: sim / n, clash: clash, decoys: d.items.length };
  });
  check('Avalanche: every item has 1 right + 3 distinct wrong tiles', hard.bad === 0, String(hard.bad));
  check('Avalanche: decoys never share an acronym or expansion with the pack', hard.clash === 0 && hard.decoys > 200, hard.decoys + ' decoys, ' + hard.clash + ' clashes');
  check('Avalanche: most wrong tiles are look-alikes (score >= 3)', hard.sim > 0.8, (hard.sim * 100).toFixed(0) + '%');
  // Lean-back recall on the Echo: whole-screen halves grade the card.
  const rc = await ctx.newPage(); await rc.setViewportSize({ width: 1280, height: 800 });
  await rc.goto(url + 'echo/'); await rc.waitForSelector('[data-act=recall]'); await rc.click('[data-act=recall]');
  await rc.waitForSelector('.rc-stage');
  await rc.waitForFunction(function () { const a = document.querySelector('[data-k=acr]'); return a && a.textContent && a.textContent !== '…'; });
  await rc.mouse.click(640, 450); // reveal
  await rc.waitForSelector('.rc.revealed');
  const before2 = await rc.evaluate(function () { const d = JSON.parse(localStorage.getItem('blue-team-arcade:data')).data; return Object.keys(d.cards).length; });
  await rc.mouse.click(1100, 450); await rc.waitForTimeout(500);
  const after2 = await rc.evaluate(function () { const d = JSON.parse(localStorage.getItem('blue-team-arcade:data')).data; return { n: Object.keys(d.cards).length, keep: d.cards['keep-me'].box }; });
  check('Lean-back recall: right-half tap grades a card', after2.n === before2 + 1 || after2.n === before2, JSON.stringify([before2, after2]));
  check('Lean-back recall keeps old progress', after2.keep === 4);
  check('Lean-back recall fits 1280x800', await rc.evaluate(function () { return document.documentElement.scrollHeight <= innerHeight + 1; }));
  const gotN = await rc.textContent('[data-k=got]');
  check('Lean-back recall counted the tap', gotN === '1', gotN);
  // v0.5: "why" lines + port cards in Lean-back recall.
  const why = await page.evaluate(async function () {
    const w = await (await fetch('./packs/why.json')).json();
    const a = await (await fetch('./packs/acronyms.json')).json();
    const p = await (await fetch('./packs/ports.json')).json();
    const all = Object.values(w.acronyms).concat(Object.values(w.ports));
    return {
      acrMissing: a.items.filter(function (i) { return !w.acronyms[i.id]; }).length, acrExtra: Object.keys(w.acronyms).filter(function (k) { return !a.items.some(function (i) { return i.id === k; }); }).length,
      portMissing: p.items.filter(function (i) { return !w.ports[i.id]; }).length, nA: Object.keys(w.acronyms).length, nP: Object.keys(w.ports).length,
      long: all.filter(function (t) { return t.length > 160 || t.length < 30; }).length,
      banned: all.filter(function (t) { return /messer|dion|sybex|pocket ?prep|brain ?dump/i.test(t); }).length
    };
  });
  check('why lines: all 214 acronyms + 31 ports, none extra', why.acrMissing === 0 && why.portMissing === 0 && why.acrExtra === 0 && why.nA === 214 && why.nP === 31, JSON.stringify(why));
  check('why lines: one line each (30-160 chars), no third-party prep names', why.long === 0 && why.banned === 0, JSON.stringify(why));
  await rc.waitForFunction(function () { const a = document.querySelector('[data-k=acr]'); return a && a.textContent && a.textContent !== '…'; });
  await rc.mouse.click(640, 450); await rc.waitForSelector('.rc.revealed');
  const rcWhy = await rc.textContent('[data-k=why]');
  check('recall reveal shows the why line', rcWhy.length > 20, rcWhy.slice(0, 60));
  const portFit = await rc.evaluate(async function () {
    const E = await import('../app/engine.js');
    const cards = await E.loadPortCards(); await E.loadWhy();
    const w = await (await fetch('../packs/why.json')).json();
    const longest = Object.values(w.acronyms).concat(Object.values(w.ports)).sort(function (a, b) { return b.length - a.length; })[0];
    document.querySelector('.rc').classList.add('rc-port');
    document.querySelector('[data-k=acr]').textContent = 'Ports 1812/1813';
    document.querySelector('[data-k=x]').innerHTML = 'RADIUS (auth / accounting) <span class="muted rc-obj">UDP</span> <span class="muted rc-obj">4.5</span>';
    document.querySelector('[data-k=why]').textContent = longest;
    const card = document.querySelector('.rc-card'), stage = document.querySelector('.rc-stage');
    return { n: cards.length, ids: cards.every(function (c) { return /^port:/.test(c.id); }), fits: card.scrollHeight <= stage.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1, rdp: E.why('port:rdp').length > 20 };
  });
  check('31 port cards, ids prefixed port: (no clash with acronym ids)', portFit.n === 31 && portFit.ids && portFit.rdp, JSON.stringify(portFit));
  check('Echo recall fits 1280x800 with the longest why line on a port card', portFit.fits);
  const pg = await rc.evaluate(async function () {
    const E = await import('../app/engine.js');
    E.grade('port:rdp', true);
    const d = JSON.parse(localStorage.getItem('blue-team-arcade:data')).data;
    return { box: d.cards['port:rdp'] && d.cards['port:rdp'].box, keep: d.cards['keep-me'].box, best: d.best };
  });
  check('grading a port card saves it; old progress untouched', pg.box === 2 && pg.keep === 4 && pg.best === 777, JSON.stringify(pg));
  await rc.close();
  // v0.5: swipe between tabs, never inside a game.
  const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const tp = await tctx.newPage();
  tp.on('pageerror', function (e) { errors.push(String(e)); });
  const swipe = function (sel, dx, dy) {
    return tp.evaluate(function (a) {
      const el = document.querySelector(a.sel); const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 120);
      function ev(type, cx, cy) { const t = new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); }
      ev('touchstart', x, y); ev('touchmove', x + a.dx / 2, y + a.dy / 2); ev('touchend', x + a.dx, y + a.dy);
    }, { sel: sel, dx: dx, dy: dy }).then(function () { return tp.waitForTimeout(120); }).then(function () { return tp.evaluate(function () { return location.hash; }); });
  };
  await tp.goto(url + '?demo=1#/deadlines'); await tp.waitForSelector('#view .card');
  check('swipe left on Deadlines -> Data', (await swipe('#view', -120, 0)) === '#/data');
  check('swipe right -> back to Deadlines', (await swipe('#view', 120, 0)) === '#/deadlines');
  await tp.goto(url + '?demo=1#/play'); await tp.waitForSelector('[data-act=start]');
  await tp.click('[data-act=start]'); await tp.waitForSelector('.av-field');
  check('swipe on the Avalanche field is ignored', (await swipe('.av-field', -120, 0)) === '#/play');
  await tp.goto(url + '?demo=1#/review'); await tp.waitForSelector('#view');
  const rcBtn = await tp.$('[data-act=recall]');
  if (rcBtn) { await rcBtn.click(); await tp.waitForSelector('.rc-stage'); check('swipe on the Recall stage is ignored', (await swipe('.rc-stage', -120, 0)) === '#/review'); }
  else check('Recall button on Due today', false);
  await tctx.close();

  // Port Defense.
  const pdLogic = await page.evaluate(async function () {
    const m = await import('./app/portdefense.js'); const P = await m.loadPorts();
    const out = { waves: P.waves.length, solvable: 0, order: false };
    P.waves.forEach(function (w) {
      const rules = w.packets.filter(function (k) { return k.allow; }).map(function (k) { return { a: 'allow', t: k.transport, p: k.port, s: k.src }; });
      if (m.score(w, rules).stars === 3) out.solvable++;
    });
    const w8 = P.waves.find(function (w) { return w.id === 'w8'; });
    const good = [{ a: 'deny', t: 'TCP', p: 23, s: 'any' }, { a: 'deny', t: 'UDP', p: 69, s: 'any' }, { a: 'allow', t: 'any', p: 'any', s: 'lan' }, { a: 'allow', t: 'TCP', p: 443, s: 'internet' }];
    const bad = [good[2], good[0], good[1], good[3]];
    out.order = m.score(w8, good).stars === 3 && m.score(w8, bad).breaches === 2;
    return out;
  });
  check('Port Defense: every wave has a 3-star answer', pdLogic.solvable === pdLogic.waves && pdLogic.waves === 10, pdLogic.solvable + '/' + pdLogic.waves);
  check('Port Defense: rule order changes the result (wave 8)', pdLogic.order);
  await page.goto(url + '#/port-defense'); await page.waitForSelector('.pd-go');
  await page.click('.pd-wave[data-wave=w1]'); await page.waitForSelector('[data-act=add]'); await page.click('[data-act=add]'); await page.waitForSelector('.pd-rule select[data-f=p]');
  await page.selectOption('.pd-rule select[data-f=a]', 'allow');
  await page.selectOption('.pd-rule select[data-f=p]', '443');
  await page.click('[data-act=run]'); await page.waitForSelector('[data-act=skip]'); await page.click('[data-act=skip]');
  await page.waitForSelector('.pd-report');
  const pdSaved = await page.evaluate(function () { const d = JSON.parse(localStorage.getItem('blue-team-arcade:data')).data; return { s: d.pd.waves.w1.stars, keep: d.cards['keep-me'].box, best: d.best }; });
  check('Port Defense: wave 1 cleared with 3 stars and saved', pdSaved.s === 3, JSON.stringify(pdSaved));
  check('Port Defense save keeps old progress', pdSaved.keep === 4 && pdSaved.best === 777);
  const echo3 = await ctx.newPage(); await echo3.setViewportSize({ width: 1280, height: 800 });
  await echo3.goto(url + 'echo/'); await echo3.waitForSelector('[data-act=pd]'); await echo3.click('[data-act=pd]');
  await echo3.waitForSelector('.pd-go'); await echo3.click('.pd-go'); await echo3.waitForSelector('[data-act=add]');
  for (let i = 0; i < 8; i++) await echo3.click('[data-act=add]').catch(function () {});
  await echo3.waitForSelector('.pd-rule');
  const pdFit = await echo3.evaluate(function () { return document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
  check('/echo/ Port Defense rule editor fits 1280x800', pdFit);
  await echo3.close();

  // v0.6: question mode + explain cards.
  const mq = await page.evaluate(async function () {
    const E = await import('./app/engine.js'); await E.loadPacks(); await E.loadWhy();
    const P = E.mcqPack(), O = E.objectives(), its = P.items, out = { n: its.length };
    out.shape = its.filter(function (i) { return i.wrong.length !== 3 || !i.why || i.wrong.some(function (w) { return !w.t || !w.why; }) || new Set([i.right].concat(i.wrong.map(function (w) { return w.t; }))).size !== 4; }).length;
    out.src = its.filter(function (i) { return !/^https:\/\/(csrc\.nist\.gov|pages\.nist\.gov|www\.nist\.gov|www\.cisa\.gov|www\.rfc-editor\.org|[a-z0-9]+\.owasp\.org)\//.test(i.src.url); }).length;
    out.objs = Object.keys(O.byId).filter(function (o) { return !its.some(function (i) { return i.obj[0] === o; }); }).length;
    out.off = Math.max.apply(null, O.domains.map(function (d) { return Math.abs(100 * its.filter(function (i) { return i.domain === d.id; }).length / its.length - d.weight); }));
    out.scen = its.filter(function (i) { return i.sc; }).length / its.length;
    out.banned = its.filter(function (i) { return /messer|dion|sybex|pocket ?prep|brain ?dump/i.test(JSON.stringify(i)); }).length;
    const d = E.mcqDraw(25), by = {}; d.forEach(function (i) { by[i.domain] = (by[i.domain] || 0) + 1; });
    out.draw = [d.length, new Set(d).size, by];
    const all = E.pack().items.concat(await E.loadPortCards());
    out.noWhat = all.filter(function (i) { const x = E.explain(i); return x.what.length < 12 || x.why.length < 20 || !x.domain; }).map(function (i) { return i.id; });
    out.portTiles = (await E.loadPortCards()).filter(function (i) { const c = E.choices(i); return c.length !== 4 || new Set(c.map(function (x) { return x.text; })).size !== 4 || c.filter(function (x) { return x.right; }).length !== 1; }).length;
    return out;
  });
  check('questions: 4 options, reasons for all, unique', mq.shape === 0 && mq.n >= 100, mq.n + ' questions');
  check('questions: every source is NIST, CISA, RFC Editor or OWASP', mq.src === 0);
  check('questions: all 27 objectives covered, each domain within 1.5 points of its exam weight', mq.objs === 0 && mq.off <= 1.5, 'max off ' + mq.off.toFixed(1));
  check('questions: mostly scenarios, no third-party prep names', mq.scen > 0.8 && mq.banned === 0);
  check('questions: a 25 draw follows the weights', mq.draw[0] === 25 && mq.draw[1] === 25 && mq.draw[2]['4'] >= 6 && mq.draw[2]['5'] >= 3, JSON.stringify(mq.draw[2]));
  check('explain: every acronym and port has a what, a why and a domain', mq.noWhat.length === 0, mq.noWhat.join(','));
  check('port match: 4 distinct tiles, 1 right', mq.portTiles === 0);
  await page.goto(url + '#/questions'); await page.waitForSelector('[data-n="10"]'); await page.click('[data-n="10"]'); await page.waitForSelector('.qz-opts .tile');
  const ans = async function (want) {
    const j = await page.evaluate(async function (w) { const E = await import('./app/engine.js'); const q = document.querySelector('.qz-q p').textContent; const it = E.mcqPack().items.find(function (i) { return i.q === q; });
      const t = [].slice.call(document.querySelectorAll('.qz-opts .tile b')).map(function (b) { return b.textContent; }); window.__q = it.id;
      return w ? t.indexOf(it.right) : t.findIndex(function (x) { return x !== it.right; }); }, want);
    await page.click('.qz-opts .tile[data-i="' + j + '"]'); await page.waitForSelector('.qz.answered');
    return page.evaluate(function () { const d = JSON.parse(localStorage.getItem('blue-team-arcade:data')).data; return { id: window.__q, c: d.cards[window.__q], whys: [].filter.call(document.querySelectorAll('.qz-why'), function (n) { return !n.hidden && n.textContent; }).length, link: document.querySelector('.qz-after a').href, keep: d.cards['keep-me'].box }; });
  };
  const wr = await ans(false); check('wrong answer: box 1, all 4 reasons + source shown', wr.c.box === 1 && wr.c.wrong === 1 && wr.whys === 4 && /^https/.test(wr.link) && wr.keep === 4, wr.id);
  await page.click('[data-act=next]'); const ri = await ans(true); check('right answer: box 2', ri.c.box === 2 && ri.c.right === 1, ri.id);
  const heat = await page.evaluate(async function (id) { const E = await import('./app/engine.js'); const it = E.itemById(id); return E.objectiveStats()[it.obj[0]]; }, wr.id);
  check('a missed question counts on the heatmap', heat.wrong >= 1 && heat.seen >= 1 && heat.due >= 1, heat.id);
  await page.goto(url + '#/review'); await page.waitForSelector('[data-act=ports]'); await page.click('[data-act=ports]'); await page.waitForSelector('.rv-tiles .tile'); await page.click('.rv-tiles .tile');
  check('port match in review shows the explanation', /Why it matters/.test(await page.textContent('.rv-after')));
  // Avalanche waits on the explanation until a tap; every card fits a phone and the Echo.
  for (const vp of [[390, 844, ''], [375, 667, ''], [1280, 800, 'echo/']]) {
    const pg = await ctx.newPage(); await pg.setViewportSize({ width: vp[0], height: vp[1] });
    await pg.goto(url + vp[2]); const st = vp[2] ? '[data-act=play]' : '[data-act=start]'; await pg.waitForSelector(st); await pg.click(st); await pg.waitForSelector('.tile');
    const imp = vp[2] ? '../app/' : './app/';
    const j = await pg.evaluate(async function (b) { const E = await import(b + 'engine.js'); const a = document.querySelector('.av-block').textContent; const its = E.pack().items.filter(function (i) { return i.a === a; });
      return [].findIndex.call(document.querySelectorAll('.tile'), function (t) { return its.some(function (i) { return t.textContent.slice(1) === i.x; }); }); }, imp);
    await pg.click('.tile[data-i="' + j + '"]'); await pg.waitForSelector('.ex-over'); await pg.waitForTimeout(3500);
    const held = await pg.evaluate(function () { return !!document.querySelector('.ex-over'); });
    const bad = await pg.evaluate(async function (b) { const E = await import(b + 'engine.js'), X = await import(b + 'explain.js'); const ex = document.querySelector('.ex-over .ex'), ov = document.querySelector('.ex-over'), keep = ex.innerHTML, out = [];
      E.pack().items.concat(await E.loadPortCards()).forEach(function (i) { ex.innerHTML = X.explainHtml(i); const er = ex.getBoundingClientRect(), gr = ov.querySelector('.ex-go').getBoundingClientRect(); if (er.top < 8 || er.bottom > gr.top - 4 || ov.scrollHeight > ov.clientHeight + 1 || ov.scrollWidth > ov.clientWidth + 1) out.push(i.id); });
      ex.innerHTML = keep; return out; }, imp);
    if (process.env.SHOTS) await pg.screenshot({ path: process.env.SHOTS + '/explain_' + vp[0] + 'x' + vp[1] + '.png' });
    await pg.click('.ex-over'); await pg.waitForTimeout(200);
    const resumed = await pg.evaluate(function () { return !document.querySelector('.ex-over') && document.querySelectorAll('.tile').length === 4; });
    check('explain card at ' + vp[0] + 'x' + vp[1] + ': waits for a tap, resumes, all 245 fit', held && resumed && bad.length === 0, bad.join(','));
    await pg.close();
  }
  const eq = await ctx.newPage(); await eq.setViewportSize({ width: 1280, height: 800 }); await eq.goto(url + 'echo/'); await eq.waitForSelector('[data-act=quiz]');
  check('/echo/ home with 5 buttons fits', await eq.evaluate(function () { return document.documentElement.scrollHeight <= innerHeight + 1; }));
  await eq.click('[data-act=quiz]'); await eq.waitForSelector('[data-n="999"]'); await eq.click('[data-n="999"]');
  const over = [];
  for (let k = 0; k < mq.n; k++) {
    await eq.waitForSelector('.qz:not(.answered) .tile');
    await eq.evaluate(async function () { const E = await import('../app/engine.js'); const q = document.querySelector('.qz-q p').textContent; const it = E.mcqPack().items.find(function (i) { return i.q === q; }); [].find.call(document.querySelectorAll('.qz-opts .tile'), function (t) { return t.querySelector('b').textContent === it.right; }).click(); });
    const o = await eq.evaluate(function () { const r = document.querySelector('.rv'); return r.scrollHeight > r.clientHeight + 1 || document.documentElement.scrollHeight > innerHeight + 1 || [].some.call(document.querySelectorAll('.qz .tile'), function (t) { return t.scrollHeight > t.clientHeight + 2; }) ? document.querySelector('.qz-q p').textContent.slice(0, 40) : ''; });
    if (o) over.push(o);
    if (process.env.SHOTS && k === 3) await eq.screenshot({ path: process.env.SHOTS + '/echo_question.png' });
    await eq.click('[data-act=next]');
  }
  check('all answered questions fit 1280x800 with every reason shown', over.length === 0, over.length + ' over: ' + over.slice(0, 5).join(' / '));
  await eq.close();
  if (process.env.SHOTS) { await page.goto(url + '#/questions'); await page.waitForSelector('[data-n="10"]'); await page.screenshot({ path: process.env.SHOTS + '/q_menu.png' }); await page.click('[data-n="10"]'); await page.waitForSelector('.qz .tile'); await page.click('.qz .tile'); await page.waitForSelector('.qz.answered'); await page.screenshot({ path: process.env.SHOTS + '/q_phone.png', fullPage: true }); }

  check('no console errors', errors.length === 0, errors.join(' | '));
  await browser.close(); srv.close();
  console.log(failures ? failures + ' check(s) failed' : 'all checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
