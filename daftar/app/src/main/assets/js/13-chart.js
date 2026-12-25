/* Daftar 2.0 — the one chart of the book: purchases and payments side by side, slot by slot.
   A tap or a finger drawn across it picks a slot, and its records are listed under it. */
(function () {
'use strict';
const D = window.Daftar, U = D.util;
const C = (D.chart = {});
const n1 = (x) => Math.round(x * 10) / 10;
/* rows come from D.periods.fill with a short "label"; the first slot stands on the right, where reading starts. */
C.bars = (rows, o) => {
  const w = o.w, h = o.h, foot = 22, slot = w / rows.length, gap = slot > 16 ? 2 : 1, bw = Math.max(2, Math.min(o.max || 14, (slot - gap - (slot > 16 ? 6 : 2.5)) / 2)), top = Math.max(1, ...rows.map((r) => Math.max(r.b, r.p))), base = h - foot, room = base - 10, now = Date.now(), n = rows.length;
  const bar = (x, v, cls) => { if (!(v > 0)) return ''; const y = base - Math.max(3, v / top * room), r = Math.min(4, bw / 2, base - y); return '<path class="' + cls + '" d="M' + n1(x) + ' ' + base + 'V' + n1(y + r) + 'q0-' + r + ' ' + r + '-' + r + 'h' + n1(bw - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + base + 'z"/>'; };
  /* With many days only every fifth is named, so the names never touch. */
  const named = (i) => n <= 12 || i === 0 || (i + 1) % 5 === 0 || (i === n - 1 && n % 5 > 2);
  let grid = '', bars = '', names = ''; for (const k of [.5, 1]) grid += '<path class="grid" d="M0 ' + n1(base - room * k + .5) + 'H' + n1(w) + '"/>';
  rows.forEach((r, i) => {
    const x = w - (i + 1) * slot, mid = x + slot / 2, on = o.sel === i;
    bars += '<g data-k="b' + i + '" class="' + (o.sel >= 0 && !on ? 'off' : '') + '">' + (on ? '<rect class="pick" x="' + n1(x + .5) + '" y="0" width="' + n1(slot - 1) + '" height="' + base + '" rx="6"/>' : '') + bar(mid + gap / 2, r.b, 'cb') + bar(mid - gap / 2 - bw, r.p, 'cp') + '</g>';
    if (named(i) || on) names += '<text data-k="t' + i + '" x="' + n1(Math.min(w - 5, Math.max(5, mid))) + '" y="' + (h - 5) + '" class="' + (on ? 'on' : r.from > now ? 'late' : '') + (on && !named(i) ? ' lone' : '') + '">' + r.label + '</text>';
  });
  return '<svg class="chart" data-scrub="' + o.name + '" data-n="' + n + '" viewBox="0 0 ' + n1(w) + ' ' + h + '" width="' + n1(w) + '" height="' + h + '" role="img" aria-label="' + U.esc(o.alt || '') + '">' + grid + '<path class="axis" d="M0 ' + (base + .5) + 'H' + n1(w) + '"/>' + bars + names + '</svg>';
};
C.room = (less) => Math.min(window.innerWidth, 560) - less;
const reads = {}; C.on = (name, f) => { reads[name] = f; };
let el = null, last = -1;
const read = (e) => { const r = el.getBoundingClientRect(), i = Math.floor(Math.min(.9999, Math.max(0, (r.right - e.clientX) / r.width)) * Number(el.dataset.n)); if (i === last) return; last = i; D.native?.haptic('tick'); reads[el.dataset.scrub](i); };
document.addEventListener('pointerdown', (e) => { const x = e.target.closest?.('[data-scrub]'); if (!x) return; el = x; last = -2; read(e); });
document.addEventListener('pointermove', (e) => { if (el) read(e); }, { passive: true });
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => { el = null; }, { passive: true });
})();
