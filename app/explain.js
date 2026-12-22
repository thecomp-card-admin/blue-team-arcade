// Explain card: full term, what it is, why it matters for Security+, domain. Used after a correct match
// (Avalanche pauses on it until a tap) and in every untimed review.
import * as E from './engine.js';
import { winHero } from './patch.js';

function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

export function explainHtml(item, opts) {
  const x = E.explain(item);
  return (opts && opts.term === false ? '' : '<div class="ex-a">' + esc(x.a) + '</div><div class="ex-x">' + esc(x.x) + '</div>') +
    '<dl class="ex-dl"><dt>What it is</dt><dd>' + esc(x.what) + '</dd>' +
    (x.why ? '<dt>Why it matters</dt><dd>' + esc(x.why) + '</dd>' : '') +
    '<dt>Domain</dt><dd>' + esc(x.domain) + ' <span class="muted">(' + x.obj + ')</span></dd></dl>';
}

// Full-size overlay on `host`. Any tap, Enter or Space continues; the first 450 ms are ignored so the
// tap that answered (or a double tap) can't close it unread.
export function showExplain(host, item, onDone) {
  const el = document.createElement('div');
  el.className = 'ex-over';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Explanation'); el.tabIndex = -1;
  el.innerHTML = winHero() + '<div class="ex">' + explainHtml(item) + '</div><div class="ex-go">Tap anywhere to continue</div>';
  const t0 = performance.now();
  let open = true;
  function close(run) {
    if (!open) return; open = false;
    document.removeEventListener('keydown', onKey, true); el.remove();
    if (run) onDone();
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat && performance.now() - t0 > 450) close(true);
  }
  el.addEventListener('click', function (e) { e.stopPropagation(); if (performance.now() - t0 > 450) close(true); });
  document.addEventListener('keydown', onKey, true);
  host.appendChild(el); el.focus({ preventScroll: true });
  return function () { close(false); };
}
