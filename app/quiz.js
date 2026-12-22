// Question mode menu: original SY0-801 multiple choice, drawn in the exam's domain proportions.
import * as E from './engine.js';
import { runReview } from './review.js';
import { fmt } from '../kit/fmt.js';

export function mountQuiz(root, opts) {
  opts = opts || {};
  const back = opts.onMenu || function () { mountQuiz(root, opts); };
  const items = E.mcqPool(), P = E.mcqPack();
  const seen = items.filter(function (it) { return E.card(it.id); });
  const due = E.dueItems(items);
  const right = seen.reduce(function (s, it) { return s + E.card(it.id).right; }, 0);
  const wrong = seen.reduce(function (s, it) { return s + E.card(it.id).wrong; }, 0);
  const os = {};
  seen.forEach(function (it) { const c = E.card(it.id), o = os[it.obj[0]] || (os[it.obj[0]] = { id: it.obj[0], w: 0 }); o.w += c.wrong; });
  const weak = Object.keys(os).map(function (k) { return os[k]; }).filter(function (o) { return o.w; }).sort(function (a, b) { return b.w - a.w; })[0];
  function go(list, title) { runReview(root, list, title, back); }
  root.innerHTML = '<div class="qz-menu stack">' +
    '<h1>Questions</h1>' +
    '<p class="muted">Scenario questions in SY0-801 proportions. Every answer says why, and links its source. Misses go to box 1 and the Weak spots map.</p>' +
    '<div class="row gap wrap"><div class="card grow"><div class="muted small">Seen</div><div class="stat">' + seen.length + '/' + items.length + '</div></div>' +
      '<div class="card grow"><div class="muted small">Right</div><div class="stat">' + (right + wrong ? fmt.pct(right / (right + wrong)) : '\u2013') + '</div></div>' +
      '<div class="card grow"><div class="muted small">Due</div><div class="stat">' + due.length + '</div></div></div>' +
    '<button class="btn av-start" data-n="10">10 questions</button>' +
    '<div class="row gap wrap"><button class="btn ghost grow" data-n="25">25 questions</button><button class="btn ghost grow" data-n="999">All ' + items.length + '</button></div>' +
    '<div class="row gap wrap"><button class="btn ghost grow" data-act="qdue"' + (due.length ? '' : ' disabled') + '>Due (' + due.length + ')</button>' +
      (weak ? '<button class="btn ghost grow" data-act="qweak">Most missed: ' + weak.id + '</button>' : '') + '</div>' +
    (opts.echo ? '<button class="btn ghost" data-act="qback">Back</button>' : '<p class="small muted">' + P.counts.total + ' original questions, sources checked ' + P.checked + '. Not from any real exam.</p>') +
  '</div>';
  root.querySelectorAll('[data-n]').forEach(function (b) { b.addEventListener('click', function () { go(E.mcqDraw(Number(b.dataset.n)), 'Questions'); }); });
  root.querySelector('[data-act=qdue]').addEventListener('click', function () { go(due, 'Questions due'); });
  const w = root.querySelector('[data-act=qweak]'); if (w) w.addEventListener('click', function () { go(E.mcqPool({ obj: weak.id }), 'Drill ' + weak.id); });
  const b = root.querySelector('[data-act=qback]'); if (b) b.addEventListener('click', back);
  return { destroy: function () {} };
}
