// The live link between the phone and the Echo (kit/live.js + supabase/live.sql), against the local stand-in.
// Run: CHROME=/usr/bin/google-chrome node tests/live.js   (needs the same local Postgres as tests/sync.js)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const S = require('./supa-standin.js');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let bad = 0; const check = function (n, ok, d) { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d != null ? ' (' + d + ')' : '')); if (!ok) bad++; };
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
async function until(fn, ms, what) { const end = Date.now() + (ms || 8000); while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(60); } throw new Error('timeout: ' + what); }

(async function () {
  const sb = await S.start();
  const a = await sb.addUser('one@example.com'), b = await sb.addUser('two@example.com');

  // 1. The SQL itself.
  const T = 'arcade-remote:';
  check('SQL: own topic, join and send allowed', await sb.mayRead(a, T + a) && await sb.maySend(a, T + a));
  check("SQL: another account can't join or send", !(await sb.mayRead(b, T + a)) && !(await sb.maySend(b, T + a)));
  check('SQL: not signed in = nothing', !(await sb.mayRead('', T + a, 'anon')) && !(await sb.maySend('', T + a, 'anon')) && !(await sb.mayRead('', T)) && !(await sb.maySend('', T)));
  check('SQL: other topics and other message kinds stay closed', !(await sb.mayRead(a, 'room-1')) && !(await sb.maySend(a, 'room-1')) && !(await sb.mayRead(a, T + a + 'x')) && !(await sb.maySend(a, T + a, null, 'presence')));

  const srv = http.createServer(function (q, r) {
    const p0 = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (p0 === '/blue-team-arcade/config.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end("export const SUPABASE = { url: '" + sb.url + "', key: '" + sb.key + "' };"); }
    let p = path.join(ROOT, p0.replace('/blue-team-arcade/', '')); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(r);
  });
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  const url = 'http://127.0.0.1:' + srv.address().port + '/blue-team-arcade/';
  const br = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), errs = [];
  async function dev(vw, uid, email) {
    const ctx = await br.newContext({ viewport: vw }), pg = await ctx.newPage();
    pg.on('pageerror', function (e) { errs.push(String(e)); });
    const s = sb.issue(uid, email); s.url = sb.url;
    await ctx.addInitScript(function (x) { if (!localStorage.getItem('comp-acct')) localStorage.setItem('comp-acct', x); }, JSON.stringify(s));
    return { ctx: ctx, pg: pg };
  }
  module.exports.ctx = { sb: sb, br: br, url: url, dev: dev, check: check, until: until, sleep: sleep, errs: errs, a: a, b: b };

  // 2. The client in kit/live.js, driven through a bare page.
  const mk = function (d) {
    return d.pg.goto(url + 'manifest.webmanifest').then(function () { return d.pg.evaluate(async function () {
      const L = await import('/blue-team-arcade/kit/live.js'), A = await import('/blue-team-arcade/kit/account.js'), C = (await import('/blue-team-arcade/config.js')).SUPABASE;
      window.got = []; window.st = []; window.acct = A.createAccount(C);
      window.link = L.createLive({ acct: window.acct, url: C.url, key: C.key, name: 'arcade-remote', onMessage: function (e, p) { got.push([e, p]); }, onState: function (s, w) { st.push(s + (w ? ': ' + w : '')); } });
    }); });
  };
  const on = function (d, ms) { return until(function () { return d.pg.evaluate(function () { return link.state() === 'on'; }); }, ms || 6000, 'link on'); };
  const PH = { width: 390, height: 844 }, EC = { width: 1280, height: 800 };
  const p1 = await dev(PH, a, 'one@example.com'), e1 = await dev(EC, a, 'one@example.com'), x1 = await dev(PH, b, 'two@example.com');
  await mk(p1); await mk(e1); await mk(x1); await on(p1); await on(e1); await on(x1);
  await p1.pg.evaluate(function () { return link.send('tap', { n: 1 }); });
  await until(function () { return e1.pg.evaluate(function () { return got.length === 1; }); }, 3000, 'tap arrives');
  check('a tap on the phone reaches the Echo', true);
  await sleep(300);
  check('the sender does not hear itself; the other account hears nothing', (await p1.pg.evaluate(function () { return got.length; })) === 0 && (await x1.pg.evaluate(function () { return got.length; })) === 0);
  const joined = Array.from(sb.chans).map(function (c) { return c.topic; }).sort();
  check('each account sits on its own topic', joined.filter(function (t) { return t === T + a; }).length === 2 && joined.indexOf(T + b) >= 0);

  // The server drops every connection.
  sb.dropAll();
  await until(function () { return p1.pg.evaluate(function () { return link.state() !== 'on'; }); }, 2000, 'drop seen');
  check('a send while down is refused, not queued', (await p1.pg.evaluate(function () { return link.send('tap', { n: 2 }); })) === false);
  await on(p1); await on(e1);
  await p1.pg.evaluate(function () { return link.send('tap', { n: 3 }); });
  await until(function () { return e1.pg.evaluate(function () { return got.length === 2 && got[1][1].n === 3; }); }, 3000, 'after drop');
  check('both come back by themselves; only the new tap arrives', true);

  // Dead but not closed (phone slept): coming back to the front asks at once.
  sb.rt.mute = true;
  await p1.pg.evaluate(function () { document.dispatchEvent(new Event('visibilitychange')); });
  await until(function () { return p1.pg.evaluate(function () { return link.state() !== 'on'; }); }, 4000, 'dead link noticed');
  sb.rt.mute = false; await on(p1, 5000);
  check('a dead link is noticed on unlock and rejoined', (await p1.pg.evaluate(function () { return st.join('|'); })).indexOf('slept') > 0);
  await e1.ctx.setOffline(true);
  await until(function () { return e1.pg.evaluate(function () { return link.state() !== 'on'; }); }, 2000, 'offline noticed');
  await e1.ctx.setOffline(false); await on(e1, 6000);
  check('offline is noticed at once, back online rejoins', true);

  // Token runs out: renewed on the open connection, no drop. (Tokens of 63 s: the client renews 50 s before the end.)
  sb.setTtl(63);
  const t1 = await dev(PH, a, 'one@example.com'); sb.setTtl(3600);
  await mk(t1); await on(t1); const r0 = sb.rt.renewed || 0;
  await until(function () { return (sb.rt.renewed || 0) > r0; }, 17000, 'token renewed');
  await sleep(300);
  check('the token is renewed without dropping the link', (await t1.pg.evaluate(function () { return st.join('|'); })) === 'connecting|on', await t1.pg.evaluate(function () { return st.join('|'); }));

  await p1.pg.evaluate(function () { return acct.signOut(); }); await sleep(300);
  check('signing out closes the link', (await p1.pg.evaluate(function () { return link.state(); })) === 'signed-out' && Array.from(sb.chans).filter(function (c) { return c.topic === T + a; }).length === 2);
  for (const d of [p1, e1, x1, t1]) await d.ctx.close();

  if (fs.existsSync(path.join(__dirname, 'live-page.js'))) await require('./live-page.js')(module.exports.ctx);
  check('no page errors', !errs.length, errs.join(' | ') || null);
  await br.close(); srv.close(); await sb.stop();
  console.log(bad ? bad + ' check(s) failed' : 'all checks passed'); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
