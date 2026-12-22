// Game 1: Acronym Avalanche.
// One acronym falls at a time; tap its expansion from 4 tiles before it lands.
// Wrong tap: -1 life. Wrong tap or landing: block joins the stack, card -> Leitner box 1.
// Game over at 0 lives or when the stack tops out. Speed ramps every 6 correct.
import { hero } from './patch.js';
import * as E from './engine.js';
import { fmt } from '../kit/fmt.js';
import { showExplain } from './explain.js';

const MAX_ROWS = 5;
const PER_LEVEL = 5;
// Harder ramp (VP 2026-12-18): 8 s at level 1, -0.8 s per level, floor 3 s.
function fallMs(level) { return Math.max(3000, 8000 - (level - 1) * 800); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

export function mountAvalanche(root, opts) {
  opts = opts || {};
  let raf = 0, g = null, alive = true, closeEx = null;

  function menu() {
    cancelAnimationFrame(raf); g = null;
    const d = E.store.get();
    const items = E.pool();
    const due = E.dueItems(items).length;
    const runs = d.runs.slice(0, opts.echo ? 3 : 8);
    root.innerHTML =
      '<div class="av-menu stack">' +
        hero('ready', 'Acronym <mark>Avalanche</mark>', 'Tap the right expansion before the block lands. 3 lives.') +
        '<div class="row gap wrap">' +
          '<div class="card grow"><div class="muted small">Hi-score</div><div class="stat">' + fmt.int(d.best) + '</div></div>' +
          '<div class="card grow"><div class="muted small">In play</div><div class="stat">' + fmt.int(items.length) + '</div></div>' +
          '<div class="card grow"><div class="muted small">Due now</div><div class="stat">' + fmt.int(due) + '</div></div>' +
        '</div>' +
        '<button class="btn av-start" data-act="start">Press start</button>' +
        (runs.length ? '<div class="card"><h3>High scores</h3><table class="runs"><tr><th>When</th><th>Score</th><th>Lvl</th><th>Right</th><th>Miss</th></tr>' +
          runs.map(function (r) { return '<tr><td>' + fmt.date(r.at) + '</td><td>' + fmt.int(r.score) + '</td><td>' + r.level + '</td><td>' + r.correct + '</td><td>' + r.missed + '</td></tr>'; }).join('') +
          '</table></div>' : '') +
      '</div>';
    root.querySelector('[data-act=start]').addEventListener('click', start);
  }

  function start() {
    const items = E.pool();
    if (items.length < 4) { alert('Need at least 4 acronyms in play. Change the filter on the Data tab.'); return; }
    g = { level: 1, score: 0, lives: 3, rows: [], correct: 0, missed: [], deck: E.makeDeck(items), i: 0, paused: false, lock: false, recent: [] };
    root.innerHTML =
      '<div class="av' + (opts.echo ? ' av-echo' : '') + '">' +
        '<div class="av-hud"><span>Score <b data-k="score">0</b></span><span>Lvl <b data-k="level">1</b></span>' +
          '<span class="lives" data-k="lives" aria-label="lives">♥♥♥</span>' +
          '<button class="btn ghost av-pause" data-act="pause" aria-label="pause">II</button>' +
          (opts.onMenu ? '<button class="btn ghost av-pause" data-act="quit" aria-label="quit">✕</button>' : '') + '</div>' +
        '<div class="av-field" aria-live="polite"><div class="av-block" data-k="block"></div><div class="av-stack" data-k="stack"></div><div class="av-msg" data-k="msg"></div></div>' +
        '<div class="av-tiles" data-k="tiles"></div>' +
      '</div>';
    g.el = {};
    root.querySelectorAll('[data-k]').forEach(function (n) { g.el[n.dataset.k] = n; });
    g.el.tiles.addEventListener('click', function (e) { const b = e.target.closest('.tile'); if (b) answer(Number(b.dataset.i)); });
    root.querySelector('[data-act=pause]').addEventListener('click', togglePause);
    const qb = root.querySelector('[data-act=quit]');
    if (qb) qb.addEventListener('click', function () { cancelAnimationFrame(raf); if (closeEx) { closeEx(); closeEx = null; } g = null; opts.onMenu(); });
    spawn();
  }

  function next() {
    if (g.i >= g.deck.length) { g.deck = E.makeDeck(E.pool()); g.i = 0; }
    let it = g.deck[g.i++];
    // avoid showing the same acronym twice within 8 draws
    let guard = 0;
    while (g.recent.indexOf(it.id) >= 0 && guard++ < 20) { if (g.i >= g.deck.length) { g.deck = E.makeDeck(E.pool()); g.i = 0; } it = g.deck[g.i++]; }
    g.recent.push(it.id); if (g.recent.length > 8) g.recent.shift();
    return it;
  }

  function spawn() {
    if (!g) return;
    g.item = next();
    g.ch = E.choices(g.item);
    g.lock = false;
    g.dur = fallMs(g.level);
    g.t0 = performance.now(); g.pausedAt = 0;
    g.el.block.textContent = g.item.a;
    g.el.block.className = 'av-block';
    g.el.msg.textContent = '';
    g.el.tiles.innerHTML = g.ch.map(function (c, i) {
      return '<button class="tile" data-i="' + i + '"><span class="k">' + (i + 1) + '</span>' + esc(c.text) + '</button>';
    }).join('');
    hud();
    loop();
  }

  function geometry() {
    const fh = g.el.block.parentNode.clientHeight;
    const bh = g.el.block.offsetHeight;
    return { floor: Math.max(0, fh - g.rows.length * bh - bh) };
  }

  function loop() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function step(now) {
      if (!g || g.lock || g.paused) return;
      const p = Math.min(1, (now - g.t0) / g.dur);
      g.p = p;
      g.el.block.style.transform = 'translate(-50%,' + Math.round(geometry().floor * p) + 'px)';
      if (p >= 1) return miss(true);
      raf = requestAnimationFrame(step);
    });
  }

  function hud() {
    g.el.score.textContent = fmt.int(g.score);
    g.el.level.textContent = g.level;
    g.el.lives.textContent = '♥'.repeat(g.lives) + '♡'.repeat(Math.max(0, 3 - g.lives));
  }

  function answer(i) {
    if (!g || g.lock || g.paused) return;
    const c = g.ch[i]; if (!c) return;
    if (c.right) {
      g.lock = true;
      const p = g.p || 0;
      g.score += 10 * g.level + Math.round(10 * g.level * (1 - p));
      g.correct++;
      g.level = 1 + Math.floor(g.correct / PER_LEVEL);
      E.grade(g.item.id, true);
      tileState(i, 'right');
      g.el.block.className = 'av-block pop';
      hud();
      // v0.6 (VP 2026-12-21): the game waits on an explanation until a tap. The next block starts fresh.
      const run = g, item = g.item;
      setTimeout(function () {
        if (!alive || g !== run) return;
        closeEx = showExplain(root.querySelector('.av'), item, function () { closeEx = null; if (alive && g === run) spawn(); });
      }, 320);
    } else {
      g.lives--;
      tileState(i, 'wrong');
      miss(false);
    }
  }

  function tileState(i, cls) {
    const b = g.el.tiles.querySelector('[data-i="' + i + '"]'); if (b) b.classList.add(cls);
  }

  function miss(timeout) {
    g.lock = true;
    cancelAnimationFrame(raf);
    E.grade(g.item.id, false);
    g.missed.push(g.item.id);
    g.ch.forEach(function (c, j) { if (c.right) tileState(j, 'right'); });
    g.el.msg.innerHTML = (timeout ? 'Landed. ' : 'Miss. ') + '<b>' + esc(g.item.a) + '</b> = ' + esc(g.item.x) + ' <span class="muted">(' + g.item.obj.join(', ') + ')</span>';
    g.rows.push(g.item.a);
    g.el.stack.innerHTML = g.rows.map(function (a) { return '<div class="av-row">' + esc(a) + '</div>'; }).reverse().join('');
    g.el.block.style.transform = 'translate(-50%,-200%)';
    hud();
    if (g.lives <= 0 || g.rows.length >= MAX_ROWS) return setTimeout(over, 1500);
    setTimeout(spawn, 1500);
  }

  function togglePause() {
    if (!g || g.lock) return;
    if (!g.paused) { g.paused = true; g.pausedAt = performance.now(); g.el.msg.textContent = 'Paused. Tap II to resume.'; }
    else { g.paused = false; g.t0 += performance.now() - g.pausedAt; g.el.msg.textContent = ''; loop(); }
  }

  function over() {
    if (!g) return;
    const run = { at: new Date().toISOString(), score: g.score, level: g.level, correct: g.correct, missed: g.missed.length, mode: opts.echo ? 'echo' : 'phone' };
    const missed = g.missed.slice();
    const best = E.store.get().best;
    E.recordRun(run);
    g = null;
    const P = E.pack();
    root.innerHTML =
      '<div class="av-menu stack">' +
        (run.score > best ? hero('win', '<mark>New best</mark> score!', 'Patch is telling everyone.') : hero(missed.length ? 'hit' : 'ready', 'Game over', 'Misses are waiting in review box 1.')) +
        '<div class="row gap wrap">' +
          '<div class="card grow"><div class="muted small">Score' + (run.score > best ? ' · new best' : '') + '</div><div class="stat">' + fmt.int(run.score) + '</div></div>' +
          '<div class="card grow"><div class="muted small">Level</div><div class="stat">' + run.level + '</div></div>' +
          '<div class="card grow"><div class="muted small">Right</div><div class="stat">' + run.correct + '</div></div>' +
        '</div>' +
        (missed.length ? '<div class="card"><h3>Missed (now in box 1)</h3><ul class="missed">' +
          missed.map(function (id) { const it = P.byId[id]; return '<li><b>' + esc(it.a) + '</b> ' + esc(it.x) + ' <span class="muted small">' + it.obj.join(', ') + '</span></li>'; }).join('') + '</ul></div>' : '') +
        '<div class="row gap wrap"><button class="btn grow" data-act="again">Continue? Play again</button>' +
        (opts.onReview && missed.length ? '<button class="btn ghost grow" data-act="review">Review misses</button>' : '') +
        '<button class="btn ghost grow" data-act="menu">Menu</button></div>' +
      '</div>';
    root.querySelector('[data-act=again]').addEventListener('click', start);
    root.querySelector('[data-act=menu]').addEventListener('click', function () { if (opts.onMenu) opts.onMenu(); else menu(); });
    const rv = root.querySelector('[data-act=review]');
    if (rv) rv.addEventListener('click', function () { opts.onReview(missed); });
  }

  function onKey(e) {
    if (!g) return;
    if (e.key >= '1' && e.key <= '4') answer(Number(e.key) - 1);
    if (e.key === ' ' || e.key === 'p') { e.preventDefault(); togglePause(); }
  }
  function onHide() { if (document.hidden && g && !g.paused && !g.lock) togglePause(); }
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);

  if (opts.autostart) start(); else menu();
  return {
    destroy: function () {
      alive = false; cancelAnimationFrame(raf); if (closeEx) { closeEx(); closeEx = null; } g = null;
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
    },
    menu: menu
  };
}
