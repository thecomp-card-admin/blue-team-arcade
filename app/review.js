// Untimed review (Due today, objective drills, port match, questions, missed lists). Grades Leitner boxes.
// v0.6: handles acronyms, ports and SY0-801 questions in one session; every answer is explained.
import * as E from './engine.js';
import { hero } from './patch.js';
import { fmt } from '../kit/fmt.js';
import { explainHtml } from './explain.js';

function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

// items: array of pack items; title: header; onDone: callback
export function runReview(root, items, title, onDone) {
  const q = E.shuffle(items.slice());
  const requeued = {};
  const missed = [];
  let i = 0, right = 0, wrong = 0, cur = null, ch = null, answered = false;

  function show() {
    if (i >= q.length) return done();
    cur = q[i]; answered = false;
    window.scrollTo(0, 0);
    if (cur.kind === 'mcq') return showQuestion();
    ch = E.choices(cur);
    const o = E.objectives().byId[cur.obj[0]];
    const c = E.card(cur.id);
    root.innerHTML =
      '<div class="rv stack">' +
        '<div class="row between"><span class="muted small">' + esc(title) + ' · ' + (i + 1) + ' / ' + q.length + '</span>' +
          '<span class="row gap"><span class="muted small">box ' + (c ? Math.max(1, c.box) : 'new') + '</span><button class="btn ghost rv-end" data-act="quit">End</button></span></div>' +
        '<div class="rv-acr">' + esc(cur.a) + (cur.t ? ' <small>' + esc(cur.t) + '</small>' : '') + '</div>' +
        '<div class="av-tiles rv-tiles">' + ch.map(function (x, j) { return '<button class="tile" data-i="' + j + '"><span class="k">' + (j + 1) + '</span>' + esc(x.text) + '</button>'; }).join('') + '</div>' +
        '<div class="rv-after" hidden>' +
          '<p class="rv-verdict"></p>' +
          '<div class="ex">' + explainHtml(cur, { term: false }) + '</div>' +
          (cur.alt ? '<p class="small">' + esc(cur.alt) + '</p>' : '') +
          (cur.set === 'ext' ? '<p class="small muted">Extended item: not on the SY0-801 acronym list.</p>' : '') +
          '<div class="row gap"><button class="btn grow" data-act="next">Next</button><button class="btn ghost" data-act="flag">' + (E.store.get().flags[cur.id] ? 'Unflag' : 'Flag item') + '</button></div>' +
        '</div>' +
      '</div>';
    root.querySelector('.rv-tiles').addEventListener('click', function (e) { const b = e.target.closest('.tile'); if (b) pick(Number(b.dataset.i)); });
    root.querySelector('[data-act=next]').addEventListener('click', function () { i++; show(); });
    root.querySelector('[data-act=flag]').addEventListener('click', function (e) { e.target.textContent = E.flag(cur.id) ? 'Unflag' : 'Flag item'; });
    root.querySelector('[data-act=quit]').addEventListener('click', done);
  }

  // One SY0-801 question: after the answer, each option shows why it is right or wrong, plus the source.
  function showQuestion() {
    const c = E.card(cur.id), o = E.objectives().byId[cur.obj[0]];
    ch = E.shuffle([{ text: cur.right, right: true, why: cur.why }].concat(cur.wrong.map(function (w) { return { text: w.t, right: false, why: w.why }; })));
    root.innerHTML =
      '<div class="rv qz">' +
        '<div class="row between qz-top"><span class="muted small">' + esc(title) + ' · ' + (i + 1) + ' / ' + q.length + '</span>' +
          '<span class="row gap"><span class="muted small">box ' + (c ? Math.max(1, c.box) : 'new') + '</span><button class="btn ghost rv-end" data-act="quit">End</button></span></div>' +
        '<div class="qz-q"><p>' + esc(cur.q) + '</p>' +
          '<div class="qz-after" hidden><p class="rv-verdict"></p>' +
            '<p class="small muted"><b>' + o.id + '</b> ' + esc(o.title) + '</p>' +
            '<p class="small">Source: <a href="' + esc(cur.src.url) + '" target="_blank" rel="noopener noreferrer">' + esc(cur.src.name) + '</a></p>' +
            '<div class="row gap qz-nav"><button class="btn grow" data-act="next">Next</button><button class="btn ghost" data-act="flag">' + (E.store.get().flags[cur.id] ? 'Unflag' : 'Flag') + '</button></div></div></div>' +
        '<div class="qz-opts">' + ch.map(function (x, j) {
          return '<button class="tile" data-i="' + j + '"><span class="k">' + 'ABCD'[j] + '</span><b>' + esc(x.text) + '</b><span class="qz-why" hidden>' + esc(x.why) + '</span></button>';
        }).join('') + '</div>' +
      '</div>';
    root.querySelector('.qz-opts').addEventListener('click', function (e) { const b = e.target.closest('.tile'); if (b) pick(Number(b.dataset.i)); });
    root.querySelector('[data-act=next]').addEventListener('click', function () { i++; show(); });
    root.querySelector('[data-act=flag]').addEventListener('click', function (e) { e.target.textContent = E.flag(cur.id) ? 'Unflag' : 'Flag'; });
    root.querySelector('[data-act=quit]').addEventListener('click', done);
  }

  function pick(j) {
    if (answered) return;
    answered = true;
    const ok = ch[j].right;
    E.grade(cur.id, ok);
    if (ok) right++; else { wrong++; if (!requeued[cur.id]) { requeued[cur.id] = 1; q.push(cur); } }
    if (!ok) missed.push(cur);
    root.querySelectorAll('.rv-tiles .tile, .qz-opts .tile').forEach(function (b, k) {
      b.disabled = true;
      if (ch[k].right) b.classList.add('right'); else if (k === j) b.classList.add('wrong');
    });
    const v = root.querySelector('.rv-verdict');
    if (cur.kind === 'mcq') {
      v.innerHTML = ok ? '<b class="good">Right.</b>' : '<b class="bad">Not quite.</b> It comes back at the end of this session.';
      root.querySelectorAll('.qz-why').forEach(function (n) { n.hidden = false; });
      root.querySelector('.qz').classList.add('answered');
      root.querySelector('.qz-after').hidden = false;
      window.scrollTo(0, 0);
      root.querySelector('[data-act=next]').focus({ preventScroll: true });
      return;
    }
    v.innerHTML = ok ? '<b class="good">Right.</b> ' + esc(cur.a) + ' = ' + esc(cur.x) : '<b class="bad">Not quite.</b> ' + esc(cur.a) + ' = ' + esc(cur.x) + '. It comes back at the end of this session.';
    root.querySelector('.rv-after').hidden = false;
    root.querySelector('[data-act=next]').focus();
  }

  function onKey(e) {
    if (!root.isConnected || !root.querySelector('.rv')) return document.removeEventListener('keydown', onKey);
    if (!answered && e.key >= '1' && e.key <= '4') pick(Number(e.key) - 1);
    else if (!answered && cur.kind === 'mcq' && /^[a-d]$/i.test(e.key)) pick('abcd'.indexOf(e.key.toLowerCase()));
    else if (answered && !(e.target.closest && e.target.closest('a')) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); i++; show(); }
  }
  document.addEventListener('keydown', onKey);

  function done() {
    document.removeEventListener('keydown', onKey);
    const n = right + wrong;
    root.innerHTML = '<div class="stack">' + hero(!n ? 'ready' : right / n >= 0.7 ? 'win' : 'hit', n && right / n >= 0.7 ? '<mark>Session</mark> done!' : 'Session done', fmt.int(right) + ' right, ' + fmt.int(wrong) + ' wrong' + (n ? ' (' + fmt.pct(right / n) + ')' : '') + '.') +
      (missed.length ? '<div class="card"><h3>Missed (now in box 1)</h3><ul class="missed">' + missed.filter(function (m, k) { return missed.indexOf(m) === k; }).slice(0, 12).map(function (m) {
        return '<li><b>' + esc(m.kind === 'mcq' ? m.right : m.a) + '</b> <span class="muted small">' + esc(m.kind === 'mcq' ? '' : m.x) + ' ' + m.obj.join(', ') + '</span></li>'; }).join('') + '</ul></div>' : '') +
      '<button class="btn" data-act="back">Back</button></div>';
    root.querySelector('[data-act=back]').addEventListener('click', function () { onDone && onDone(); });
  }

  if (!q.length) {
    root.innerHTML = '<div class="stack"><h1>' + esc(title) + '</h1><p class="muted">Nothing to review here.</p><button class="btn" data-act="back">Back</button></div>';
    root.querySelector('[data-act=back]').addEventListener('click', function () { onDone && onDone(); });
    return;
  }
  show();
}
