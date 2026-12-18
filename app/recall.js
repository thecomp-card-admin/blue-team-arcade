// Lean-back Recall: built for the Echo across the desk. No small targets.
// An acronym shows with a countdown; say the expansion out loud; it reveals (and is read aloud
// when the browser has a voice). Then tap ANYWHERE on the left half = missed, right half = got it.
// No tap = no grade, next card. "Radio" mode never asks for a tap: it just cycles and reads.
// v0.5: port cards ("Port 3389") are mixed in, and every reveal adds a one-line "what it is + why it
// matters for Security+" (packs/why.json, original text), shown and read aloud with voice on.
import * as E from './engine.js';

const THINK_MS = 6000, WAIT_MS = 9000, WHY_MS = 6000;
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
export function canSpeak() { try { return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function'; } catch (e) { return false; } }

function say(text) {
  if (!canSpeak()) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { /* no voice */ }
}
// Spell acronyms letter by letter so "SAML" is read "S A M L", not a word.
function spell(a) { return String(a).replace(/[^A-Za-z0-9]/g, '').split('').join(' '); }

export function mountRecall(root, opts) {
  opts = opts || {};
  let timer = null, alive = true, deck = [], i = 0, card = null, phase = 'think', got = 0, missed = 0;
  let radio = !!opts.radio, voice = canSpeak() && opts.voice !== false;

  function stop() { if (timer) { clearTimeout(timer); timer = null; } }
  function build() {
    const items = E.pool();
    const ports = E.portCards();
    const due = E.dueItems(items).concat(E.dueItems(ports));
    const fresh = E.shuffle(ports.filter(function (c) { return due.indexOf(c) < 0; })).slice(0, 8);
    const rest = E.makeDeck(items).filter(function (it) { return due.indexOf(it) < 0; });
    // Due cards first; then new acronyms with up to 8 port cards spread through them.
    const mixed = rest.slice();
    fresh.forEach(function (c, k) { mixed.splice(Math.min(mixed.length, 3 + k * 6), 0, c); });
    deck = E.shuffle(due.slice()).concat(mixed).slice(0, 60); i = 0;
  }

  function frame() {
    root.innerHTML =
      '<div class="rc' + (opts.echo ? ' rc-echo' : '') + '">' +
        '<div class="rc-bar"><span>Got <b data-k="got">0</b></span><span>Missed <b data-k="miss">0</b></span>' +
          '<span class="grow"></span>' +
          (canSpeak() ? '<button class="btn ghost rc-tool" data-act="voice" aria-pressed="' + voice + '">Voice ' + (voice ? 'on' : 'off') + '</button>' : '') +
          '<button class="btn ghost rc-tool" data-act="radio" aria-pressed="' + radio + '">' + (radio ? 'Radio: on' : 'Radio: off') + '</button>' +
          '<button class="btn ghost rc-tool" data-act="quit">✕</button></div>' +
        '<div class="rc-stage" data-k="stage">' +
          '<div class="rc-zone rc-left" data-zone="miss"><span>Missed</span></div><div class="rc-zone rc-right" data-zone="got"><span>Got it</span></div>' +
          '<div class="rc-card"><div class="rc-acr" data-k="acr"></div><div class="rc-x" data-k="x"></div><div class="rc-why" data-k="why"></div><div class="rc-hint small" data-k="hint"></div>' +
          '<div class="rc-timer"><i data-k="t"></i></div></div>' +
        '</div>' +
      '</div>';
    root.querySelector('[data-act=quit]').addEventListener('click', function (e) { e.stopPropagation(); quit(); });
    const rb = root.querySelector('[data-act=radio]');
    rb.addEventListener('click', function (e) { e.stopPropagation(); radio = !radio; rb.textContent = radio ? 'Radio: on' : 'Radio: off'; rb.setAttribute('aria-pressed', radio); hint(); });
    const vb = root.querySelector('[data-act=voice]');
    if (vb) vb.addEventListener('click', function (e) { e.stopPropagation(); voice = !voice; vb.textContent = 'Voice ' + (voice ? 'on' : 'off'); vb.setAttribute('aria-pressed', voice); if (!voice) try { speechSynthesis.cancel(); } catch (x) {} });
    root.querySelector('[data-k=stage]').addEventListener('click', function (e) {
      if (phase === 'think') { reveal(); return; }           // tap early = reveal now
      if (phase !== 'grade' || radio) return;
      const r = root.querySelector('[data-k=stage]').getBoundingClientRect();
      grade((e.clientX - r.left) > r.width / 2);
    });
    document.addEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (!alive) return;
    if (phase === 'think' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
    else if (phase === 'grade' && !radio && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) grade(e.key === 'ArrowRight');
  }
  function el(k) { return root.querySelector('[data-k=' + k + ']'); }
  function hint() {
    el('hint').textContent = phase === 'think' ? (card && card.kind === 'port' ? 'Name the service. Tap anywhere to reveal.' : 'Say it out loud. Tap anywhere to reveal.') :
      radio ? 'Radio mode: next card in a moment.' : 'Tap left half = missed · right half = got it';
  }
  function bar(ms) {
    const t = el('t'); t.style.transition = 'none'; t.style.width = '100%'; void t.offsetWidth;
    t.style.transition = 'width ' + ms + 'ms linear'; t.style.width = '0%';
  }

  function next() {
    stop(); if (!alive) return;
    if (i >= deck.length) build();
    if (!deck.length) { el('acr').textContent = 'No cards'; el('x').textContent = 'Change the set or domain on the Data tab.'; return; }
    card = deck[i++]; phase = 'think';
    root.querySelector('.rc').classList.remove('revealed');
    el('acr').textContent = card.a; el('x').textContent = ''; el('why').textContent = ''; hint();
    root.querySelector('.rc').classList.toggle('rc-port', card.kind === 'port');
    if (voice) say(card.kind === 'port' ? card.a + (card.t ? ', ' + card.t.replace('/', ' and ') : '') : spell(card.a));
    bar(THINK_MS);
    timer = setTimeout(reveal, THINK_MS);
  }
  function reveal() {
    stop(); if (!alive || !card) return;
    phase = 'grade';
    root.querySelector('.rc').classList.add('revealed');
    el('x').innerHTML = esc(card.x) + (card.t ? ' <span class="muted rc-obj">' + esc(card.t) + '</span>' : '') + ' <span class="muted rc-obj">' + card.obj.join(', ') + '</span>';
    const w = E.why(card.id);
    el('why').textContent = w;
    hint();
    if (voice) say(card.x + (w ? '. ' + w : ''));
    const wait = (radio ? 4500 : WAIT_MS) + (w ? WHY_MS : 0);
    bar(wait);
    timer = setTimeout(next, wait); // no tap = no grade
  }
  function grade(ok) {
    stop();
    E.grade(card.id, ok);
    if (ok) got++; else missed++;
    el('got').textContent = got; el('miss').textContent = missed;
    const z = root.querySelector('[data-zone=' + (ok ? 'got' : 'miss') + ']'); z.classList.add('flash');
    setTimeout(function () { z.classList.remove('flash'); }, 300);
    phase = 'wait';
    timer = setTimeout(next, 350);
  }
  function quit() { destroy(); if (opts.onMenu) opts.onMenu(); }
  function destroy() { alive = false; stop(); document.removeEventListener('keydown', onKey); try { if (canSpeak()) speechSynthesis.cancel(); } catch (e) {} }

  frame();
  el('acr').textContent = '…';
  Promise.all([E.loadWhy(), E.loadPortCards()]).then(function () { if (!alive) return; build(); next(); });
  return { destroy: destroy };
}
