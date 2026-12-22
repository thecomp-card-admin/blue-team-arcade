// Patch, the bandaged shield. Cheers when you block one, winces when one gets through.
const F = {
  win: '<ellipse cx="60" cy="82" rx="7" ry="10" fill="#fff"/><ellipse cx="90" cy="84" rx="7" ry="10" fill="#fff"/><circle cx="62" cy="83" r="4.5" fill="#1f1633"/><circle cx="92" cy="85" r="4.5" fill="#1f1633"/><path d="M58 102 Q75 124 92 102 Z" fill="#1f1633" stroke="#1f1633" stroke-width="4" stroke-linejoin="round"/><path d="M66 111 Q75 118 84 111 Q75 107 66 111 Z" fill="#fa7faa"/>',
  ready: '<ellipse cx="60" cy="82" rx="7" ry="10" fill="#fff"/><ellipse cx="90" cy="84" rx="7" ry="10" fill="#fff"/><circle cx="62" cy="83" r="4.5" fill="#1f1633"/><circle cx="92" cy="85" r="4.5" fill="#1f1633"/><path d="M62 106 Q75 115 88 106" fill="none" stroke="#1f1633" stroke-width="5" stroke-linecap="round"/>',
  hit: '<path d="M53 74 L66 83 L53 91 M97 74 L84 83 L97 91" fill="none" stroke="#1f1633" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M62 110 Q69 102 75 109 Q81 116 88 108" fill="none" stroke="#1f1633" stroke-width="5" stroke-linecap="round"/>'
};
const SH = 'M75 34 L118 48 V88 C118 118 98 134 75 144 C52 134 32 118 32 88 V48 Z';
export function patch(m) {
  const up = m === 'win', y = up ? [44, 40] : [104, 110], x = up ? [14, 136] : [12, 138];
  return '<svg class="patch" data-m="' + m + '" viewBox="-6 18 162 134" aria-hidden="true"><g stroke="#fff" stroke-width="13" stroke-linejoin="round" stroke-linecap="round" fill="#fff"><path d="' + SH + '"/><path d="M34 76 L' + x[0] + ' ' + y[0] + '" fill="none" stroke-width="26"/><path d="M116 76 L' + x[1] + ' ' + y[0] + '" fill="none" stroke-width="26"/></g>' +
    '<path d="M34 76 L' + x[0] + ' ' + y[0] + ' M116 76 L' + x[1] + ' ' + y[0] + '" fill="none" stroke="#1f1633" stroke-width="14" stroke-linecap="round"/><circle cx="' + (x[0] - 1) + '" cy="' + y[1] + '" r="11" fill="#fa7faa" stroke="#1f1633" stroke-width="4"/><circle cx="' + (x[1] + 1) + '" cy="' + y[1] + '" r="11" fill="#fa7faa" stroke="#1f1633" stroke-width="4"/>' +
    '<path d="' + SH + '" fill="#7a6ee0"/><path d="M75 34 L118 48 V88 C118 118 98 134 75 144 Z" fill="#6a5fc1"/><path d="' + SH + '" fill="none" stroke="#1f1633" stroke-width="5" stroke-linejoin="round"/>' +
    '<g transform="rotate(-24 96 58)"><rect x="78" y="50" width="38" height="16" rx="8" fill="#ffd9b8" stroke="#1f1633" stroke-width="3.5"/><rect x="91" y="50" width="12" height="16" fill="#f3b98a"/></g>' + F[m] + '</svg>';
}
const WINS = [['Blocked', 'it!'], ['Patched', 'up!'], ['Access', 'denied!'], ['Held', 'the line!']]; let n = -1;
export function winHero() { n = (n + 1) % WINS.length; return hero('win', '<mark>' + WINS[n][0] + '</mark> ' + WINS[n][1]); }
export function hero(m, title, sub) { return '<div class="hero">' + patch(m) + '<div><h1 class="ex-ok">' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div></div>'; }
