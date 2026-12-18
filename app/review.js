// Untimed 4-tile review (Due today, objective drills, missed lists). Grades Leitner boxes.
import * as E from './engine.js';
import { fmt } from '../kit/fmt.js';

function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

// items: array of pack items; title: header; onDone: callback
export function runReview(root, items, title, onDone) {
  const q = E.shuffle(items.slice());
  const requeued = {};
  let i = 0, right = 0, wrong = 0, cur = null, ch = null, answered = false;

  function show() {
    if (i >= q.length) return done();
    cur = q[i]; ch = E.choices(cur); answered = false;
    const o = E.objectives().byId[cur.obj[0]];
    const c = E.card(cur.id);
    root.innerHTML =
      '<div class="rv stack">' +
        '<div class="row between"><span class="muted small">' + esc(title) + ' · ' + (i + 1) + ' / ' + q.length + '</span>' +
          '<span class="row gap"><span class="muted small">box ' + (c ? Math.max(1, c.box) : 'new') + '</span><button class="btn ghost rv-end" data-act="quit">End</button></span></div>' +
        '<div class="rv-acr">' + esc(cur.a) + '</div>' +
        '<div class="av-tiles rv-tiles">' + ch.map(function (x, j) { return '<button class="tile" data-i="' + j + '"><span class="k">' + (j + 1) + '</span>' + esc(x.text) + '</button>'; }).join('') + '</div>' +
        '<div class="rv-after" hidden>' +
          '<p class="rv-verdict"></p>' +
          '<p class="small muted">' + cur.obj.map(function (id) { const ob = E.objectives().byId[id]; return '<b>' + id + '</b> ' + esc(ob.title); }).join('<br>') + '</p>' +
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

  function pick(j) {
    if (answered) return;
    answered = true;
    const ok = ch[j].right;
    E.grade(cur.id, ok);
    if (ok) right++; else { wrong++; if (!requeued[cur.id]) { requeued[cur.id] = 1; q.push(cur); } }
    root.querySelectorAll('.rv-tiles .tile').forEach(function (b, k) {
      b.disabled = true;
      if (ch[k].right) b.classList.add('right'); else if (k === j) b.classList.add('wrong');
    });
    const v = root.querySelector('.rv-verdict');
    v.innerHTML = ok ? '<b class="good">Right.</b> ' + esc(cur.a) + ' = ' + esc(cur.x) : '<b class="bad">Not quite.</b> ' + esc(cur.a) + ' = ' + esc(cur.x) + '. It comes back at the end of this session.';
    root.querySelector('.rv-after').hidden = false;
    root.querySelector('[data-act=next]').focus();
  }

  function onKey(e) {
    if (!root.isConnected || !root.querySelector('.rv')) return document.removeEventListener('keydown', onKey);
    if (!answered && e.key >= '1' && e.key <= '4') pick(Number(e.key) - 1);
    else if (answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); i++; show(); }
  }
  document.addEventListener('keydown', onKey);

  function done() {
    document.removeEventListener('keydown', onKey);
    const n = right + wrong;
    root.innerHTML = '<div class="stack"><h1>Session done</h1><p>' + fmt.int(right) + ' right, ' + fmt.int(wrong) + ' wrong' + (n ? ' (' + fmt.pct(right / n) + ')' : '') + '.</p>' +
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
