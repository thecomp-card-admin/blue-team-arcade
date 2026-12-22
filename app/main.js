// Blue Team Arcade shell: hash routes, tabs, views.
import * as E from './engine.js';
import { mountAvalanche } from './avalanche.js';
import { runReview } from './review.js';
import { mountPortDefense } from './portdefense.js';
import { mountRecall } from './recall.js';
import { mountQuiz } from './quiz.js';
import { fmt } from '../kit/fmt.js';
import { mountBackup, demoBanner } from '../kit/backup.js';
import { registerSW, wireInstall, wireOnline } from '../kit/pwa.js';
import { wireSwipe } from '../kit/swipe.js';
import { mountAccount, mountSyncChip } from '../kit/account-ui.js';

const view = document.getElementById('view');
let current = null;
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

const ROUTES = {
  play: viewPlay, questions: mountQuiz, review: viewReview, map: viewMap, deadlines: viewDeadlines, data: viewData, 'port-defense': viewPortDefense
};

function route() {
  const name = (location.hash.replace(/^#\/?/, '') || 'play').split('?')[0];
  const fn = ROUTES[name] || viewPlay;
  if (current && current.destroy) current.destroy();
  current = null;
  document.querySelectorAll('.tabs a').forEach(function (a) {
    if (a.getAttribute('href') === '#/' + name) { a.setAttribute('aria-current', 'page'); a.parentElement.scrollLeft = a.offsetLeft - (a.parentElement.clientWidth - a.offsetWidth) / 2; } else a.removeAttribute('aria-current');
  });
  view.innerHTML = '';
  current = fn(view) || null;
  window.scrollTo(0, 0);
}

function viewPlay(root) {
  return mountAvalanche(root, { onReview: function (ids) { review(ids.map(function (id) { return E.pack().byId[id]; }), 'Missed this run'); } });
}

function review(items, title) {
  runReview(view, items, title, route);
}

function viewReview(root) {
  const items = E.pool();
  const due = E.allDue();
  const ports = E.portCards();
  const flags = Object.keys(E.store.get().flags).map(function (id) { return E.itemById(id); }).filter(Boolean);
  const os = E.objectiveStats();
  const weakest = Object.keys(os).map(function (k) { return os[k]; }).filter(function (s) { return s.n >= 2; })
    .sort(function (a, b) { return a.mastery - b.mastery; })[0];
  const unseen = items.filter(function (it) { return !E.card(it.id); });
  root.innerHTML =
    '<div class="stack">' +
      '<h1>Due today</h1>' +
      '<div class="card"><div class="stat">' + fmt.int(due.length) + '</div><div class="muted small">cards due (Leitner boxes 1-5: due same day, 1, 3, 7, 14 days)</div></div>' +
      '<button class="btn" data-act="due"' + (due.length ? '' : ' disabled') + '>Review due (' + due.length + ')</button>' +
      '<button class="btn ghost" data-act="recall">Lean-back recall (hands-free, reads aloud)</button>' +
      '<button class="btn ghost" data-act="new"' + (unseen.length ? '' : ' disabled') + '>Learn 10 new (' + unseen.length + ' unseen)</button>' +
      '<button class="btn ghost" data-act="ports"' + (ports.length ? '' : ' disabled') + '>Match 10 ports</button>' +
      (weakest ? '<button class="btn ghost" data-act="weak">Drill weakest: ' + weakest.id + ' (' + fmt.pct(weakest.mastery) + ')</button>' : '') +
      '<button class="btn ghost" data-act="flags"' + (flags.length ? '' : ' disabled') + '>Review flagged (' + flags.length + ')</button>' +
      (due.length ? '<div class="card"><h3>Due</h3><p class="small mono">' + due.slice(0, 40).map(function (it) { return esc(it.kind === 'mcq' ? 'Q' + it.obj[0] : it.a); }).join(' · ') + (due.length > 40 ? ' …' : '') + '</p></div>' : '') +
    '</div>';
  root.querySelector('[data-act=due]').addEventListener('click', function () { review(due, 'Due today'); });
  root.querySelector('[data-act=recall]').addEventListener('click', function () { view.innerHTML = ''; current = mountRecall(view, { onMenu: route }); });
  root.querySelector('[data-act=new]').addEventListener('click', function () { review(E.shuffle(unseen.slice()).slice(0, 10), 'New cards'); });
  root.querySelector('[data-act=ports]').addEventListener('click', function () { review(E.makeDeck(ports).slice(0, 10), 'Match ports'); });
  const w = root.querySelector('[data-act=weak]');
  if (w) w.addEventListener('click', function () { review(E.pool({ obj: weakest.id }).concat(E.mcqPool({ obj: weakest.id })), 'Drill ' + weakest.id); });
  root.querySelector('[data-act=flags]').addEventListener('click', function () { review(flags, 'Flagged'); });
}

function heat(m) {
  if (m == null) return 'background:var(--surface-2);color:var(--muted)';
  // red (0) -> amber (.5) -> green (1), muted saturation for a dark theme
  const h = Math.round(m * 140);
  return 'background:hsl(' + h + ',45%,' + (22 + m * 8) + '%)';
}

function viewMap(root) {
  const os = E.objectiveStats();
  const O = E.objectives();
  root.innerHTML = '<div class="stack"><h1>Weak spots</h1>' +
    '<p class="muted small">Mastery per SY0-801 objective = average Leitner box of its acronyms and questions (unseen = 0). Tap a cell to drill both. Grey = not started.</p>' +
    O.domains.map(function (d) {
      return '<div class="card"><h3>' + d.id + '.0 ' + esc(d.name) + ' <span class="muted small">' + d.weight + '%</span></h3><div class="heat">' +
        d.objectives.map(function (o) {
          const s = os[o.id];
          return '<button class="cell" data-obj="' + o.id + '" style="' + heat(s.seen ? s.mastery : null) + '"' + (s.n ? '' : ' disabled') + ' title="' + esc(o.title) + '">' +
            '<b>' + o.id + '</b><span>' + (!s.n ? '—' : s.seen ? fmt.pct(s.mastery) : 'new') + '</span><small>' + s.seen + '/' + s.n + (s.due ? ' · ' + s.due + ' due' : '') + '</small></button>';
        }).join('') + '</div></div>';
    }).join('') + '</div>';
  root.firstElementChild.addEventListener('click', function (e) {
    const c = e.target.closest('.cell[data-obj]'); if (!c || c.disabled) return;
    const id = c.dataset.obj;
    review(E.pool({ obj: id }).concat(E.mcqPool({ obj: id })), 'Drill ' + id);
  });
}

function viewDeadlines(root) {
  const s = E.store.get().settings;
  const t = E.today();
  const left = fmt.daysBetween(t, s.examDate);
  const ds = E.domainReadiness();
  const overall = E.overallReadiness();
  const items = E.pool().concat(E.mcqPool());
  const unseen = items.filter(function (it) { return !E.card(it.id); }).length;
  const due = E.allDue().length;
  const studyDays = Math.max(1, left - 1);
  root.innerHTML =
    '<div class="stack">' +
      '<h1>Deadlines</h1>' +
      '<div class="card row between wrap gap"><div><div class="muted small">Exam (SY0-801)</div><div class="stat">' + (left >= 0 ? fmt.plural(left, 'day') : 'passed') + '</div></div>' +
        '<label class="small">Exam date <input type="date" id="exam" value="' + s.examDate + '"></label></div>' +
      '<div class="card"><div class="row between"><b>Overall readiness</b><span class="stat">' + fmt.pct(overall) + '</span></div>' +
        '<p class="muted small">Weighted by domain share of the exam. Based on acronyms and questions in this app, not a pass prediction.</p></div>' +
      '<div class="card stack">' + ds.map(function (d) {
        return '<div><div class="row between small"><span>' + d.id + '.0 ' + esc(d.name) + ' <span class="muted">(' + d.weight + '%)</span></span><b>' + fmt.pct(d.readiness) + '</b></div>' +
          '<div class="bar"><i style="width:' + Math.round(d.readiness * 100) + '%"></i></div>' +
          (d.emptyObjectives ? '<div class="muted small">' + d.emptyObjectives + ' objective(s) have no items yet</div>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="card"><h3>Pace</h3><p>' + fmt.int(due) + ' due today · ' + fmt.int(unseen) + ' unseen.</p>' +
        (left > 0 ? '<p>To see every card before exam day: <b>' + fmt.int(Math.ceil(unseen / studyDays)) + ' new per day</b> plus the due pile.</p>' : '') + '</div>' +
    '</div>';
  root.querySelector('#exam').addEventListener('change', function (e) {
    const v = e.target.value; if (!v) return;
    E.store.update(function (d) { d.settings.examDate = v; });
    route();
  });
}

function viewData(root) {
  const s = E.store.get().settings;
  const P = E.pack();
  const O = E.objectives();
  const flags = E.store.get().flags;
  root.innerHTML =
    '<div class="stack">' +
      '<h1>Data & settings</h1>' +
      '<div class="card stack"><h3>What to play</h3>' +
        '<label class="small">Acronym set <select id="set"><option value="all">801 list + extended (' + P.counts.total + ')</option><option value="801">801 list only (' + P.counts['801'] + ')</option></select></label>' +
        '<label class="small">Domain <select id="dom"><option value="all">All domains</option>' + O.domains.map(function (d) { return '<option value="' + d.id + '">' + d.id + '.0 ' + esc(d.name) + '</option>'; }).join('') + '</select></label>' +
      '</div>' +
      '<div class="card stack"><h3>Player profile</h3><div id="account"></div></div>' +
      '<div class="card"><h3>Backup</h3><p class="muted small">Progress lives in this browser and, signed in, in your player profile (phone, Echo and computers stay in step). Export a backup any time.</p><div id="backup"></div></div>' +
      '<div class="card"><h3>Pack</h3><p class="small">Acronyms v' + P.version + ' · ' + P.counts['801'] + ' from the SY0-801 list + ' + P.counts.ext + ' extended. Questions v' + E.mcqPack().version + ' · ' + (E.mcqPack().counts || {}).total + ' original, each with a public source.</p><p class="small muted">' + esc(P.status) + '</p>' +
        '<p class="small">Flagged items: ' + Object.keys(flags).length + (Object.keys(flags).length ? ' (' + Object.keys(flags).map(function (id) { const it = E.itemById(id); return esc(it && it.a ? it.a : id); }).join(', ') + '). They are included in the backup file.' : '') + '</p></div>' +
      '<div class="card"><h3>App</h3><p class="small">Works offline once loaded. <button class="btn ghost" id="install2" hidden>Install app</button></p>' +
        '<p class="small"><a href="echo/">Echo Show layout (/echo)</a> · <a href="?demo=1">Demo data</a> · <a href="./">Real data</a> · <a href="#/port-defense">Port Defense</a></p></div>' +
    '</div>';
  root.querySelector('#set').value = s.set;
  root.querySelector('#dom').value = s.domain;
  root.querySelector('#set').addEventListener('change', function (e) { E.store.update(function (d) { d.settings.set = e.target.value; }); });
  root.querySelector('#dom').addEventListener('change', function (e) { E.store.update(function (d) { d.settings.domain = e.target.value; }); });
  mountBackup(root.querySelector('#backup'), E.store, { onImport: route });
  mountAccount(root.querySelector('#account'), E.acct, E.sync, { store: E.store, hasData: E.hasUserData, demo: E.store.demo,
    words: { pitch: 'Sign in to keep your scores and study progress the same on your phone, the Echo and your computers. One sign-in covers every Comp app in this browser.' } });
  wireInstall(root.querySelector('#install2'));
}

function viewPortDefense(root) {
  return mountPortDefense(root, {});
}

demoBanner(E.store);
wireInstall(document.getElementById('install'));
wireOnline(document.getElementById('net'));
registerSW('sw.js');
// Swipe between tabs, but never inside a running game (Avalanche field, Recall stage, Port Defense run).
wireSwipe({ ignore: '.av, .rc, .pd-run, .pd-lane, .rv, [data-game]' });
mountSyncChip(document.getElementById('syncChip'), E.acct, E.sync);
Promise.all([E.loadPacks(), E.store.ready]).then(function () {
  window.addEventListener('hashchange', route);
  route();
  // A pull changed progress: refresh only the read-only views (never a running game).
  E.sync.on(function (st) {
    if (st.state !== 'ok' || !st.changed) return;
    const name = (location.hash.replace(/^#\/?/, '') || 'play').split('?')[0];
    if (['map', 'deadlines', 'data'].indexOf(name) >= 0 && !document.querySelector('#view input:focus, #view select:focus')) route();
  });
  E.sync.start();
}).catch(function (e) {
  view.innerHTML = '<p class="bad">Could not load question packs: ' + esc(e.message) + '. Open once while online.</p>';
});
