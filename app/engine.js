// Blue Team Arcade engine: packs, Leitner boxes, due review, weak-spot stats.
import { createStore } from '../kit/store.js';
import { fmt } from '../kit/fmt.js';

const BASE = new URL('../', import.meta.url).href;

// Box -> days until the card is due again after a correct answer.
export const BOX_DAYS = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 };

export const store = createStore({
  app: 'blue-team-arcade',
  schema: 1,
  defaults: {
    cards: {},            // itemId -> { box, due, right, wrong, last }
    runs: [],             // Acronym Avalanche history (newest first, max 50)
    best: 0,
    flags: {},            // itemId -> ISO date flagged as wrong/unclear
    days: {},             // YYYY-MM-DD -> { n, ok }
    settings: { examDate: '2026-12-31', set: 'all', domain: 'all' },
    pd: { waves: {}, ports: {}, drafts: {} }   // Port Defense (added v0.2; top-level default, no migration needed)
  },
  migrate: {},
  demoSeedUrl: BASE + 'demo/seed.json'
});

let PACK = null, OBJ = null;
export function loadPacks() {
  if (PACK) return Promise.resolve({ pack: PACK, obj: OBJ });
  return Promise.all([
    fetch(BASE + 'packs/acronyms.json').then(function (r) { return r.json(); }),
    fetch(BASE + 'packs/objectives.json').then(function (r) { return r.json(); })
  ]).then(function (res) {
    PACK = res[0]; OBJ = res[1];
    OBJ.byId = {};
    OBJ.domains.forEach(function (d) { d.objectives.forEach(function (o) { o.domain = d.id; OBJ.byId[o.id] = o; }); });
    PACK.byId = {};
    PACK.items.forEach(function (it) { PACK.byId[it.id] = it; it.domain = it.obj[0].split('.')[0]; });
    return { pack: PACK, obj: OBJ };
  });
}
export function pack() { return PACK; }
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

// Four tiles: the right expansion + 3 real expansions of other acronyms.
// Prefers look-alikes: same objective, same domain, same first letter.
export function choices(item) {
  const scored = PACK.items.filter(function (o) { return o.id !== item.id && o.x.toLowerCase() !== item.x.toLowerCase(); })
    .map(function (o) {
      let s = Math.random() * 2.5;
      if (o.obj.some(function (x) { return item.obj.indexOf(x) >= 0; })) s += 3;
      else if (o.domain === item.domain) s += 1;
      if (o.a[0].toUpperCase() === item.a[0].toUpperCase()) s += 1.5;
      if (Math.abs(o.x.length - item.x.length) < 12) s += 0.5;
      return { o: o, s: s };
    })
    .sort(function (a, b) { return b.s - a.s });
  const picks = [], used = {};
  for (let i = 0; i < scored.length && picks.length < 3; i++) {
    const o = scored[i].o; if (used[o.x]) continue; used[o.x] = 1; picks.push(o);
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
  PACK.items.forEach(function (it) {
    if (s.set === '801' && it.set !== '801') return;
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
