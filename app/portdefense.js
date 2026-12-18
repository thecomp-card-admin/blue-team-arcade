// Port Defense: write an ordered allow/deny rule list for a server, then watch a wave of packets hit it.
// First matching rule wins; anything unmatched hits the implicit deny. Allowed bad traffic = breach,
// blocked good traffic = outage. Progress lives in store.pd (added at top level; older saves keep working).
import * as E from './engine.js';
import { fmt } from '../kit/fmt.js';
import { toast } from '../kit/backup.js';

const BASE = new URL('../', import.meta.url).href;
const MAX_RULES = 8;
let PORTS = null;

export function loadPorts() {
  if (PORTS) return Promise.resolve(PORTS);
  return fetch(BASE + 'packs/ports.json').then(function (r) { return r.json(); }).then(function (p) {
    p.byPort = {};
    p.items.forEach(function (it) {
      (Array.isArray(it.port) ? it.port : [it.port]).forEach(function (n) { (p.byPort[n] = p.byPort[n] || []).push(it); });
    });
    p.numbers = Object.keys(p.byPort).map(Number).sort(function (a, b) { return a - b; });
    PORTS = p; return p;
  });
}

function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function pd() { return E.store.get().pd || { waves: {}, ports: {}, drafts: {} }; }
function savePd(fn) { E.store.update(function (d) { d.pd = d.pd || { waves: {}, ports: {}, drafts: {} }; d.pd.drafts = d.pd.drafts || {}; fn(d.pd); }); }

// Rule: { a: 'allow'|'deny', t: 'any'|'TCP'|'UDP', p: 'any'|number, s: 'any'|'internet'|'lan' }
export function matches(r, k) {
  return (r.t === 'any' || r.t === k.transport) && (r.p === 'any' || Number(r.p) === k.port) && (r.s === 'any' || r.s === k.src);
}
export function decide(rules, k) {
  for (let i = 0; i < rules.length; i++) if (matches(rules[i], k)) return { i: i, allow: rules[i].a === 'allow' };
  return { i: -1, allow: false }; // implicit deny
}
export function score(wave, rules) {
  const res = wave.packets.map(function (k) { const d = decide(rules, k); return { k: k, d: d, ok: d.allow === k.allow }; });
  const miss = res.filter(function (r) { return !r.ok; }).length;
  const stars = miss === 0 ? 3 : miss === 1 ? 2 : miss === 2 ? 1 : 0;
  const pts = Math.max(0, res.filter(function (r) { return r.ok; }).length * 100 + stars * 100 - rules.length * 10);
  return { res: res, miss: miss, stars: stars, pts: pts,
    breaches: res.filter(function (r) { return !r.ok && r.d.allow; }).length,
    outages: res.filter(function (r) { return !r.ok && !r.d.allow; }).length };
}

function svc(port, transport) {
  const list = (PORTS.byPort[port] || []).filter(function (it) { return it.transport.indexOf(transport) >= 0; });
  return (list.length ? list : PORTS.byPort[port] || []).map(function (it) { return it.service; }).join(' / ') || 'unknown';
}
function srcLabel(s) { return s === 'lan' ? 'LAN' : s === 'internet' ? 'Internet' : 'Any'; }
function stars(n) { return '<span class="pd-stars" aria-label="' + n + ' of 3 stars">' + '★★★'.slice(0, n) + '<i>' + '★★★'.slice(n) + '</i></span>'; }

export function mountPortDefense(root, opts) {
  opts = opts || {};
  let timer = null, alive = true;
  const echo = !!opts.echo;

  function stop() { if (timer) { clearTimeout(timer); timer = null; } }

  function menu() {
    stop();
    const P = pd();
    const total = PORTS.waves.reduce(function (s, w) { return s + ((P.waves[w.id] || {}).best || 0); }, 0);
    const next = PORTS.waves.find(function (w) { return ((P.waves[w.id] || {}).stars || 0) < 3; }) || PORTS.waves[0];
    const weak = Object.keys(P.ports || {}).map(function (n) { return { n: Number(n), s: P.ports[n] }; })
      .filter(function (x) { return x.s.bad > 0; }).sort(function (a, b) { return (b.s.bad - b.s.ok) - (a.s.bad - a.s.ok); }).slice(0, 6);
    root.innerHTML =
      '<div class="pd pd-menu stack' + (echo ? ' pd-echo' : '') + '">' +
        (echo ? '' : '<h1>Port Defense</h1><p class="muted">Write the firewall rules for each server, then watch the packets hit. First match wins; no match = implicit deny. Let bad traffic in = breach. Block good traffic = outage.</p>') +
        '<div class="row gap wrap"><div class="card grow"><div class="muted small">Score</div><div class="stat">' + fmt.int(total) + '</div></div>' +
          '<div class="card grow"><div class="muted small">Cleared</div><div class="stat">' + PORTS.waves.filter(function (w) { return ((P.waves[w.id] || {}).stars || 0) > 0; }).length + '/' + PORTS.waves.length + '</div></div></div>' +
        '<button class="btn pd-go" data-wave="' + next.id + '">Defend: ' + esc(next.title) + '</button>' +
        '<div class="pd-waves">' + PORTS.waves.map(function (w, i) {
          const s = P.waves[w.id] || {};
          return '<button class="card pd-wave" data-wave="' + w.id + '"><span class="muted small">Wave ' + (i + 1) + '</span><b>' + esc(w.title) + '</b>' + stars(s.stars || 0) + '</button>';
        }).join('') + '</div>' +
        (weak.length ? '<div class="card"><h3>Ports you got burned on</h3><p class="small">' + weak.map(function (x) { return '<b>' + x.n + '</b> ' + esc(svc(x.n, 'TCP')); }).join(' · ') + '</p></div>' : '') +
        (opts.onMenu ? '<button class="btn ghost" data-act="back">Back</button>' : '') +
      '</div>';
    root.querySelectorAll('[data-wave]').forEach(function (b) { b.addEventListener('click', function () { build(b.dataset.wave); }); });
    const back = root.querySelector('[data-act=back]'); if (back) back.addEventListener('click', function () { opts.onMenu(); });
  }

  function portOptions(sel) {
    return '<option value="any"' + (sel === 'any' ? ' selected' : '') + '>any</option>' +
      PORTS.numbers.map(function (n) { return '<option value="' + n + '"' + (String(sel) === String(n) ? ' selected' : '') + '>' + n + '</option>'; }).join('');
  }
  function opt(list, sel) { return list.map(function (v) { return '<option value="' + v[0] + '"' + (sel === v[0] ? ' selected' : '') + '>' + v[1] + '</option>'; }).join(''); }

  function build(id) {
    stop();
    const wave = PORTS.waves.find(function (w) { return w.id === id; });
    const idx = PORTS.waves.indexOf(wave);
    let rules = (pd().drafts[id] || []).map(function (r) { return Object.assign({}, r); });
    function save() { savePd(function (p) { p.drafts[id] = rules; }); }
    function draw() {
      root.innerHTML =
        '<div class="pd pd-build' + (echo ? ' pd-echo' : '') + '">' +
          '<div class="card pd-brief"><div class="muted small">Wave ' + (idx + 1) + ' of ' + PORTS.waves.length + '</div><h2>' + esc(wave.title) + '</h2><p>' + esc(wave.brief) + '</p></div>' +
          '<div class="card pd-rules"><div class="row between"><h3>Rules <span class="muted small">top to bottom, first match wins</span></h3></div>' +
            (rules.length ? '' : '<p class="muted small">No rules yet: every packet hits the implicit deny. Add a rule.</p>') +
            '<ol class="pd-list">' + rules.map(function (r, i) {
              return '<li class="pd-rule" data-i="' + i + '">' +
                '<select data-f="a" aria-label="Action" class="pd-a" data-v="' + r.a + '">' + opt([['allow', 'ALLOW'], ['deny', 'DENY']], r.a) + '</select>' +
                '<select data-f="t" aria-label="Transport">' + opt([['any', 'any'], ['TCP', 'TCP'], ['UDP', 'UDP']], r.t) + '</select>' +
                '<select data-f="p" aria-label="Port">' + portOptions(r.p) + '</select>' +
                '<select data-f="s" aria-label="Source">' + opt([['any', 'from any'], ['internet', 'from Internet'], ['lan', 'from LAN']], r.s) + '</select>' +
                '<span class="pd-ops"><button class="btn ghost pd-op" data-op="up" aria-label="Move up"' + (i ? '' : ' disabled') + '>↑</button>' +
                '<button class="btn ghost pd-op" data-op="del" aria-label="Delete rule">✕</button></span></li>';
            }).join('') + '<li class="pd-rule pd-implicit"><span>DENY</span><span>any</span><span>any</span><span>from any</span><span class="muted small">implicit</span></li></ol>' +
            '<div class="row gap wrap"><button class="btn ghost" data-act="add"' + (rules.length >= MAX_RULES ? ' disabled' : '') + '>+ Rule</button>' +
            '<button class="btn" data-act="run">Run wave (' + wave.packets.length + ' packets)</button>' +
            '<button class="btn ghost" data-act="menu">Waves</button></div></div>' +
        '</div>';
      root.querySelectorAll('.pd-rule select').forEach(function (s) {
        s.addEventListener('change', function () {
          const i = Number(s.closest('[data-i]').dataset.i), f = s.dataset.f;
          rules[i][f] = f === 'p' && s.value !== 'any' ? Number(s.value) : s.value;
          if (f === 'a') s.dataset.v = s.value;
          save();
        });
      });
      root.querySelectorAll('[data-op]').forEach(function (b) {
        b.addEventListener('click', function () {
          const i = Number(b.closest('[data-i]').dataset.i);
          if (b.dataset.op === 'del') rules.splice(i, 1);
          else if (i > 0) { const t = rules[i - 1]; rules[i - 1] = rules[i]; rules[i] = t; }
          save(); draw();
        });
      });
      root.querySelector('[data-act=add]').addEventListener('click', function () { rules.push({ a: 'deny', t: 'TCP', p: 'any', s: 'any' }); save(); draw(); });
      root.querySelector('[data-act=run]').addEventListener('click', function () { run(wave, rules); });
      root.querySelector('[data-act=menu]').addEventListener('click', menu);
    }
    draw();
  }

  function run(wave, rules) {
    stop();
    const sc = score(wave, rules);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.innerHTML =
      '<div class="pd pd-run' + (echo ? ' pd-echo' : '') + '">' +
        '<div class="pd-hud"><span>' + esc(wave.title) + '</span><span>Breaches <b data-k="br">0</b></span><span>Outages <b data-k="out">0</b></span><button class="btn ghost pd-skip" data-act="skip">Skip ›</button></div>' +
        '<div class="pd-lane" aria-live="polite">' +
          '<div class="pd-zone">Internet / LAN</div><div class="pd-wall" title="firewall"></div><div class="pd-server">Server</div>' +
          '<div class="pd-pkt" data-k="pkt"></div>' +
        '</div>' +
        '<ol class="pd-mini">' + rules.map(function (r, i) {
          return '<li data-r="' + i + '"><b class="' + (r.a === 'allow' ? 'good' : 'bad') + '">' + r.a.toUpperCase() + '</b> ' + r.t + ' ' + r.p + ' ' + srcLabel(r.s) + '</li>';
        }).join('') + '<li data-r="-1"><b class="bad">DENY</b> any any Any <span class="muted">(implicit)</span></li></ol>' +
        '<div class="pd-log small" data-k="log"></div>' +
      '</div>';
    const el = { pkt: root.querySelector('[data-k=pkt]'), br: root.querySelector('[data-k=br]'), out: root.querySelector('[data-k=out]'), log: root.querySelector('[data-k=log]') };
    let n = 0, br = 0, out = 0;
    root.querySelector('[data-act=skip]').addEventListener('click', function () { finish(wave, rules, sc); });
    function step() {
      if (!alive) return;
      if (n >= sc.res.length) { timer = setTimeout(function () { finish(wave, rules, sc); }, reduce ? 0 : 500); return; }
      const r = sc.res[n];
      root.querySelectorAll('.pd-mini li').forEach(function (li) { li.classList.remove('hit'); });
      el.pkt.className = 'pd-pkt';
      el.pkt.textContent = r.k.port + '/' + r.k.transport + ' · ' + srcLabel(r.k.src);
      void el.pkt.offsetWidth;
      el.pkt.classList.add('go');
      timer = setTimeout(function () {
        const li = root.querySelector('.pd-mini li[data-r="' + r.d.i + '"]'); if (li) li.classList.add('hit');
        el.pkt.classList.add(r.d.allow ? 'pass' : 'drop');
        if (!r.ok) { if (r.d.allow) br++; else out++; el.br.textContent = br; el.out.textContent = out; }
        el.log.insertAdjacentHTML('afterbegin', '<div class="' + (r.ok ? 'good' : 'bad') + '">' + (r.ok ? '✓ ' : r.d.allow ? '✗ BREACH ' : '✗ OUTAGE ') +
          esc(el.pkt.textContent) + ' → ' + (r.d.allow ? 'allowed' : 'blocked') + '</div>');
        n++; timer = setTimeout(step, reduce ? 150 : 650);
      }, reduce ? 100 : 700);
    }
    step();
  }

  function finish(wave, rules, sc) {
    stop();
    const P0 = pd(), prev = P0.waves[wave.id] || {};
    savePd(function (p) {
      const w = p.waves[wave.id] || { stars: 0, best: 0, tries: 0 };
      w.tries++; w.stars = Math.max(w.stars, sc.stars); w.best = Math.max(w.best, sc.pts); w.last = new Date().toISOString();
      p.waves[wave.id] = w;
      sc.res.forEach(function (r) { const s = p.ports[r.k.port] || (p.ports[r.k.port] = { ok: 0, bad: 0 }); if (r.ok) s.ok++; else s.bad++; });
    });
    const idx = PORTS.waves.indexOf(wave), next = PORTS.waves[idx + 1];
    root.innerHTML =
      '<div class="pd pd-done stack' + (echo ? ' pd-echo' : '') + '">' +
        '<div class="row gap wrap">' +
          '<div class="card grow"><div class="muted small">' + esc(wave.title) + (sc.pts > (prev.best || 0) ? ' · new best' : '') + '</div><div class="stat">' + fmt.int(sc.pts) + '</div>' + stars(sc.stars) + '</div>' +
          '<div class="card grow"><div class="muted small">Breaches / Outages</div><div class="stat"><span class="bad">' + sc.breaches + '</span> / <span class="warn">' + sc.outages + '</span></div><div class="muted small">' + rules.length + ' rule' + (rules.length === 1 ? '' : 's') + ' (fewer = more points)</div></div>' +
        '</div>' +
        '<div class="card"><h3>Packet report</h3><ul class="pd-report">' + sc.res.map(function (r) {
          const name = svc(r.k.port, r.k.transport);
          return '<li class="' + (r.ok ? '' : 'miss') + '"><b>' + r.k.port + '/' + r.k.transport + '</b> ' + esc(name) + ' from ' + srcLabel(r.k.src) +
            ' <span class="muted">should be ' + (r.k.allow ? 'allowed' : 'blocked') + ', was ' + (r.d.allow ? 'allowed' : 'blocked') +
            ' by ' + (r.d.i < 0 ? 'the implicit deny' : 'rule ' + (r.d.i + 1)) + '</span></li>';
        }).join('') + '</ul></div>' +
        '<div class="row gap wrap"><button class="btn grow" data-act="retry">' + (sc.miss ? 'Fix rules' : 'Replay') + '</button>' +
          (next ? '<button class="btn ' + (sc.miss ? 'ghost ' : '') + 'grow" data-act="next">Next: ' + esc(next.title) + '</button>' : '') +
          '<button class="btn ghost grow" data-act="menu">Waves</button></div>' +
      '</div>';
    root.querySelector('[data-act=retry]').addEventListener('click', function () { build(wave.id); });
    const nx = root.querySelector('[data-act=next]'); if (nx) nx.addEventListener('click', function () { build(next.id); });
    root.querySelector('[data-act=menu]').addEventListener('click', menu);
    if (sc.stars === 3) toast('Wave cleared: no breaches, no outages');
  }

  root.innerHTML = '<p class="muted">Loading ports…</p>';
  loadPorts().then(function () { if (alive) menu(); }).catch(function (e) { root.innerHTML = '<p class="bad">Could not load the ports pack: ' + esc(e.message) + '</p>'; });
  return { destroy: function () { alive = false; stop(); } };
}
