// Blue Team Arcade engine: packs, Leitner boxes, due review, weak-spot stats.
import { createStore } from '../kit/store.js';
import { fmt } from '../kit/fmt.js';
import { SUPABASE } from '../config.js';
import { createAccount } from '../kit/account.js';
import { createSync } from '../kit/sync.js';

export const APP_VER = '0.6.0';
const DEFAULT_SETTINGS = { examDate: '2026-12-31', set: 'all', domain: 'all' };
function defaults() {
  return { cards: {}, runs: [], best: 0, flags: {}, days: {}, settings: Object.assign({}, DEFAULT_SETTINGS), pd: { waves: {}, ports: {}, drafts: {} } };
}

const BASE = new URL('../', import.meta.url).href;

// Box -> days until the card is due again after a correct answer.
export const BOX_DAYS = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 };

export const store = createStore({
  app: 'blue-team-arcade',
  schema: 1,
  // cards: itemId -> { box, due, right, wrong, last } (port recall cards: 'port:<id>')
  // runs: Acronym Avalanche history (newest first, max 50); best; flags: itemId -> ISO date
  // days: YYYY-MM-DD -> { n, ok }; settings; pd: Port Defense { waves, ports, drafts }
  defaults: defaults(),
  migrate: {},
  demoSeedUrl: BASE + 'demo/seed.json'
});

let PACK = null, OBJ = null, DECOYS = [], MCQ = null;
export function loadPacks() {
  if (PACK) return Promise.resolve({ pack: PACK, obj: OBJ });
  return Promise.all([
    fetch(BASE + 'packs/acronyms.json').then(function (r) { return r.json(); }),
    fetch(BASE + 'packs/objectives.json').then(function (r) { return r.json(); }),
    fetch(BASE + 'packs/decoys.json').then(function (r) { return r.json(); }).catch(function () { return { items: [] }; }),
    // v0.6: SY0-801 questions. Card ids are 'mcq:<question id>', so they never clash with acronyms or ports.
    fetch(BASE + 'packs/mcq.json').then(function (r) { return r.json(); }).catch(function () { return { items: [] }; }),
    loadPortCards(), loadWhy()
  ]).then(function (res) {
    PACK = res[0]; OBJ = res[1]; DECOYS = res[2].items || [];
    MCQ = res[3];
    MCQ.items.forEach(function (it) { it.qid = it.id; it.id = 'mcq:' + it.id; it.kind = 'mcq'; it.obj = [it.obj]; it.domain = it.obj[0].split('.')[0]; });
    OBJ.byId = {};
    OBJ.domains.forEach(function (d) { d.objectives.forEach(function (o) { o.domain = d.id; OBJ.byId[o.id] = o; }); });
    PACK.byId = {};
    PACK.items.forEach(function (it) { PACK.byId[it.id] = it; it.domain = it.obj[0].split('.')[0]; });
    return { pack: PACK, obj: OBJ };
  });
}
export function pack() { return PACK; }

// v0.5: one-line "what it is + why it matters" per acronym and port (packs/why.json, original text)
// and port cards for Lean-back recall. Port card ids are 'port:<port item id>' so they never collide
// with acronym ids (both packs have e.g. 'ssh'); progress for acronyms is untouched.
let WHY = null, PORTCARDS = null;
export function loadWhy() {
  if (WHY) return Promise.resolve(WHY);
  return fetch(BASE + 'packs/why.json').then(function (r) { return r.json(); })
    .then(function (w) { WHY = w; return w; })
    .catch(function () { WHY = { acronyms: {}, ports: {} }; return WHY; });
}
export function why(id) {
  if (!WHY) return '';
  if (String(id).indexOf('port:') === 0) return WHY.ports[id.slice(5)] || '';
  return WHY.acronyms[id] || '';
}
export function portLabel(p) { return Array.isArray(p.port) ? p.port.join('/') : String(p.port); }
export function loadPortCards() {
  if (PORTCARDS) return Promise.resolve(PORTCARDS);
  return fetch(BASE + 'packs/ports.json').then(function (r) { return r.json(); }).then(function (p) {
    PORTCARDS = p.items.map(function (it) {
      return { id: 'port:' + it.id, kind: 'port', a: (Array.isArray(it.port) ? 'Ports ' : 'Port ') + portLabel(it), t: it.transport, x: it.service, obj: it.obj, domain: it.obj[0].split('.')[0] };
    });
    return PORTCARDS;
  }).catch(function () { PORTCARDS = []; return PORTCARDS; });
}
export function portCards() {
  const s = store.get().settings;
  return (PORTCARDS || []).filter(function (c) { return s.domain === 'all' || c.domain === s.domain; });
}
export function mcqPack() { return MCQ; }
// Questions allowed by the domain filter; optional objective filter.
export function mcqPool(opts) {
  opts = opts || {};
  const s = store.get().settings;
  return MCQ.items.filter(function (it) {
    if (opts.obj) return it.obj[0] === opts.obj;
    return s.domain === 'all' || it.domain === s.domain;
  });
}
// Any card by id: acronym, 'port:<id>' or 'mcq:<id>'.
export function itemById(id) {
  if (String(id).indexOf('mcq:') === 0) return MCQ.items.find(function (i) { return i.id === id; }) || null;
  if (String(id).indexOf('port:') === 0) return (PORTCARDS || []).find(function (i) { return i.id === id; }) || null;
  return PACK.byId[id] || null;
}
// Everything due today, of every kind.
export function allDue() { return dueItems(pool()).concat(dueItems(mcqPool()), dueItems(portCards())); }
// n questions in exam proportions: each domain gets its share, due first, then unseen, then low boxes.
export function mcqDraw(n) {
  const all = mcqPool();
  const doms = OBJ.domains.map(function (d) { return { w: d.weight, items: makeDeck(all.filter(function (i) { return i.domain === d.id; })) }; })
    .filter(function (d) { return d.items.length; });
  const tw = doms.reduce(function (a, d) { return a + d.w; }, 0);
  n = Math.min(n, all.length);
  doms.forEach(function (d) { d.want = n * d.w / tw; d.k = Math.min(d.items.length, Math.floor(d.want)); });
  let left = n - doms.reduce(function (a, d) { return a + d.k; }, 0);
  while (left > 0) {
    const open = doms.filter(function (d) { return d.k < d.items.length; }).sort(function (a, b) { return (b.want - b.k) - (a.want - a.k); });
    if (!open.length) break;
    open[0].k++; left--;
  }
  return shuffle(doms.reduce(function (a, d) { return a.concat(d.items.slice(0, d.k)); }, []));
}
// Explain card after a match: full term, what it is, why it matters, domain. The why lines are
// "What it is. Why it matters." so the first sentence is the "what".
export function explain(item) {
  const line = why(item.id);
  const m = /^(.+?[.!?])\s+(?=[A-Z0-9])([\s\S]*)$/.exec(line);
  const o = OBJ.byId[item.obj[0]];
  const d = OBJ.domains.find(function (x) { return x.id === o.domain; });
  return { a: item.a, x: item.x + (item.t ? ' (' + item.t + ')' : ''), what: m ? m[1] : line, why: m ? m[2] : '', obj: o.id, title: o.title, domain: d.id + '.0 ' + d.name };
}
export function objectives() { return OBJ; }
export function today() { return fmt.day(); }

// Items allowed by the current settings (set filter + domain filter), optional objective filter.
export function pool(opts) {
  opts = opts || {};
  const s = store.get().settings;
  return PACK.items.filter(function (it) {
    if (s.set === '801' && it.set !== '801') return false;
    if (opts.obj) return it.obj.indexOf(opts.obj) >= 0;
    if (s.domain !== 'all' && it.domain !== s.domain) return false;
    return true;
  });
}

export function card(id) { return store.get().cards[id] || null; }

export function isDue(id, day) {
  const c = card(id);
  return !!c && c.due <= (day || today());
}

export function dueItems(items) {
  const t = today();
  return (items || pool()).filter(function (it) { return isDue(it.id, t); });
}

// Grade an answer. Correct: up one box (max 5). Wrong/miss: back to box 1, due today.
export function grade(id, correct) {
  const t = today();
  store.update(function (d) {
    const c = d.cards[id] || { box: 0, due: t, right: 0, wrong: 0, last: null };
    if (correct) { c.box = c.box === 0 ? 2 : Math.min(5, c.box + 1); c.right++; } // first-time correct starts in box 2
    else { c.box = 1; c.wrong++; }
    c.due = correct ? fmt.addDays(t, BOX_DAYS[c.box]) : t;
    c.last = new Date().toISOString();
    d.cards[id] = c;
    const day = d.days[t] || (d.days[t] = { n: 0, ok: 0 });
    day.n++; if (correct) day.ok++;
  });
}

export function flag(id) {
  store.update(function (d) {
    if (d.flags[id]) delete d.flags[id]; else d.flags[id] = new Date().toISOString();
  });
  return !!store.get().flags[id];
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
export { shuffle };

// Four tiles: the right expansion + 3 real expansions of OTHER acronyms (pack items or decoys.json,
// all real IT/security terms). Hard by design (VP 2026-12-18): wrong tiles are picked for look-alike
// acronyms (anagram, one letter off, same opening letters) and shared words in the expansion,
// so the answer can't be found by spotting the only expansion whose initials fit.
const STOP = { and: 1, the: 1, for: 1, of: 1, over: 1, with: 1, as: 1, a: 1, to: 1, on: 1, in: 1 };
function letters(a) { return String(a).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function words(x) { return String(x).toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2 && !STOP[w]; }); }
function edit(a, b) {
  const m = a.length, n = b.length, d = [];
  for (let i = 0; i <= m; i++) { d[i] = [i]; }
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
export function lookAlike(item, o) {
  const A = letters(item.a), B = letters(o.a);
  let s = 0;
  if (A.split('').sort().join('') === B.split('').sort().join('')) s += 6;
  const ed = edit(A, B);
  if (ed === 1) s += 5; else if (ed === 2) s += 2;
  if (A.slice(0, 2) === B.slice(0, 2)) s += 2.5; else if (A[0] === B[0]) s += 1.5;
  if (A.length === B.length) s += 1;
  const shared = A.split('').filter(function (c, i) { return B.indexOf(c) >= 0 && A.indexOf(c) === i; }).length;
  s += shared / Math.max(A.length, 1) * 2;
  const wi = words(item.x), wo = words(o.x);
  s += Math.min(5, wo.filter(function (w) { return wi.indexOf(w) >= 0; }).length * 2.5);
  if (o.obj && item.obj && o.obj.some(function (x) { return item.obj.indexOf(x) >= 0; })) s += 1.5;
  return s;
}
export function choices(item) {
  if (item.kind === 'port') {
    // Wrong tiles: other services, nearest port numbers first (the easy ones to mix up).
    const num = function (c) { return parseInt(String(c.a).replace(/^\D+/, ''), 10); };
    const near = PORTCARDS.filter(function (c) { return c.id !== item.id && c.x !== item.x && c.a !== item.a; })
      .sort(function (a, b) { return Math.abs(num(a) - num(item)) * (0.6 + Math.random()) - Math.abs(num(b) - num(item)) * (0.6 + Math.random()); }).slice(0, 3);
    return shuffle([{ text: item.x, right: true }].concat(near.map(function (c) { return { text: c.x, right: false, from: c.a }; })));
  }
  const right = item.x.toLowerCase();
  const cands = PACK.items.concat(DECOYS).filter(function (o) {
    return o.id !== item.id && letters(o.a) !== letters(item.a) && o.x.toLowerCase() !== right;
  }).map(function (o) { return { o: o, s: lookAlike(item, o) + Math.random() * 1.2 }; })
    .sort(function (a, b) { return b.s - a.s; });
  const picks = [], used = {};
  for (let i = 0; i < cands.length && picks.length < 3; i++) {
    const o = cands[i].o, k = o.x.toLowerCase(); if (used[k]) continue; used[k] = 1; picks.push(o);
  }
  return shuffle([{ text: item.x, right: true }].concat(picks.map(function (o) { return { text: o.x, right: false, from: o.a }; })));
}

// Draw order for a session: due first, then unseen, then low boxes; no repeats within `gap`.
export function makeDeck(items) {
  const t = today();
  const due = [], fresh = [], rest = [];
  items.forEach(function (it) {
    const c = card(it.id);
    if (!c) fresh.push(it); else if (c.due <= t) due.push(it); else rest.push(it);
  });
  rest.sort(function (a, b) { return card(a.id).box - card(b.id).box + (Math.random() - 0.5); });
  return shuffle(due).concat(shuffle(fresh), rest);
}

// Mastery 0..1 for one item: unseen 0, box1 0, box5 1.
function mastery(id) { const c = card(id); return c ? (Math.max(1, c.box) - 1) / 4 : 0; }

export function objectiveStats() {
  const out = {};
  Object.keys(OBJ.byId).forEach(function (k) { out[k] = { id: k, n: 0, seen: 0, m: 0, right: 0, wrong: 0, due: 0 }; });
  const t = today();
  const s = store.get().settings;
  PACK.items.concat(MCQ.items).forEach(function (it) {
    if (s.set === '801' && it.kind !== 'mcq' && it.set !== '801') return;
    const c = card(it.id);
    it.obj.forEach(function (o) {
      const st = out[o]; st.n++;
      if (c) { st.seen++; st.right += c.right; st.wrong += c.wrong; if (c.due <= t) st.due++; }
      st.m += mastery(it.id);
    });
  });
  Object.keys(out).forEach(function (k) {
    const st = out[k];
    st.mastery = st.n ? st.m / st.n : null;
    st.acc = (st.right + st.wrong) ? st.right / (st.right + st.wrong) : null;
  });
  return out;
}

// Readiness per domain = item-weighted mastery of its objectives that have items.
export function domainReadiness() {
  const os = objectiveStats();
  return OBJ.domains.map(function (d) {
    let n = 0, m = 0, empty = 0;
    d.objectives.forEach(function (o) { const st = os[o.id]; if (!st.n) { empty++; return; } n += st.n; m += st.m; });
    return { id: d.id, name: d.name, weight: d.weight, readiness: n ? m / n : 0, items: n, emptyObjectives: empty };
  });
}

export function overallReadiness() {
  const ds = domainReadiness();
  const w = ds.reduce(function (s, d) { return s + d.weight; }, 0);
  return ds.reduce(function (s, d) { return s + d.readiness * d.weight; }, 0) / w;
}

export function recordRun(run) {
  store.update(function (d) {
    d.runs.unshift(run); d.runs = d.runs.slice(0, 50);
    if (run.score > d.best) d.best = run.score;
  });
}

// ---- Accounts + sync (v0.5) ----------------------------------------------------------------------
// Records: card/<id> (u = last review time: the newest review wins), stat/best (u = the score:
// the higher one wins), set/main, flag/<id>, run/<at>, day/<YYYY-MM-DD>, pdw/<wave>
// (u = last play), pdp/<port>, pdd/<wave>. Demo mode never syncs.
function ms(iso) { const t = Date.parse(iso || ''); return isFinite(t) ? t : null; }
export function toRecords(d) {
  const out = [{ store: 'set', id: 'main', data: d.settings }, { store: 'stat', id: 'best', data: { v: Number(d.best) || 0 }, u: Number(d.best) || 0 }];
  Object.keys(d.cards || {}).forEach(function (id) { const c = d.cards[id]; out.push({ store: 'card', id: id, data: c, u: ms(c && c.last) }); });
  Object.keys(d.flags || {}).forEach(function (id) { out.push({ store: 'flag', id: id, data: { at: d.flags[id] } }); });
  (d.runs || []).forEach(function (r) { if (r && r.at) out.push({ store: 'run', id: r.at, data: r }); });
  Object.keys(d.days || {}).forEach(function (id) { out.push({ store: 'day', id: id, data: d.days[id] }); });
  const pd = d.pd || {};
  Object.keys(pd.waves || {}).forEach(function (id) { const w = pd.waves[id]; out.push({ store: 'pdw', id: id, data: w, u: ms(w && w.last) }); });
  Object.keys(pd.ports || {}).forEach(function (id) { out.push({ store: 'pdp', id: id, data: pd.ports[id] }); });
  Object.keys(pd.drafts || {}).forEach(function (id) { out.push({ store: 'pdd', id: id, data: { rules: pd.drafts[id] } }); });
  return out;
}
export function applyRecord(d, st, id, v) {
  const put = function (obj, val) { if (val == null) delete obj[id]; else obj[id] = val; };
  d.pd = d.pd || { waves: {}, ports: {}, drafts: {} };
  if (st === 'set') { if (v) d.settings = Object.assign({}, DEFAULT_SETTINGS, v); }
  else if (st === 'stat' && id === 'best') { if (v) d.best = Number(v.v) || 0; }
  else if (st === 'card') put(d.cards = d.cards || {}, v);
  else if (st === 'flag') put(d.flags = d.flags || {}, v ? v.at : null);
  else if (st === 'day') put(d.days = d.days || {}, v);
  else if (st === 'pdw') put(d.pd.waves = d.pd.waves || {}, v);
  else if (st === 'pdp') put(d.pd.ports = d.pd.ports || {}, v);
  else if (st === 'pdd') put(d.pd.drafts = d.pd.drafts || {}, v ? v.rules : null);
  else if (st === 'run') {
    d.runs = (d.runs || []).filter(function (r) { return r.at !== id; });
    if (v) d.runs.push(v);
    d.runs.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    d.runs = d.runs.slice(0, 50);
  }
}
export const acct = createAccount(SUPABASE);
export const sync = createSync({ acct: acct, store: store, app: 'blue-team-arcade', appVer: APP_VER, toRecords: toRecords, apply: applyRecord, empty: defaults });
export function hasUserData() { const d = store.get(); return Object.keys(d.cards).length > 0 || d.runs.length > 0; }
