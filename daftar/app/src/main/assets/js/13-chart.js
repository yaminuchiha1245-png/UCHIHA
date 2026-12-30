/* Daftar 2.1 — the one chart of the book: what was written on people and what was taken in, side by side, slot by slot.
   A tap or a finger drawn across it picks a slot, and its records are listed under it. */
(function () {
'use strict';
const D = window.Daftar, U = D.util;
const C = (D.chart = {});
const n1 = (x) => Math.round(x * 10) / 10;
/* The scale ends on a round number, so its two lines can be read. */
const round = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((x) => m <= x + 1e-9) * p; };
/* rows come from D.periods.fill with a short "label"; the first slot stands on the right, where reading starts. */
C.bars = (rows, o) => {
  const val = o.val || ((r) => [r.b, r.p]), top = round(Math.max(1, ...rows.map((r) => Math.max(...val(r))))), said = [.5, 1].map((k) => '$' + U.fmt(top * k)), side = 10 + 7 * Math.max(...said.map((t) => t.length));
  const some = rows.some((r) => val(r).some((v) => v > 0)), w = o.w, h = o.h, foot = 22, slot = (w - side) / rows.length, gap = slot > 16 ? 2 : 1, bw = Math.max(2, Math.min(o.max || 14, (slot - gap - (slot > 16 ? 6 : 2.5)) / 2)), base = h - foot, room = base - 16, now = Date.now(), n = rows.length;
  const bar = (x, v, cls) => { if (!(v > 0)) return ''; const y = base - Math.max(3, v / top * room), r = Math.min(4, bw / 2, base - y); return '<path class="' + cls + '" fill="url(#u-' + (cls === 'cb' ? 'b2' : 'g2') + ')" d="M' + n1(x) + ' ' + base + 'V' + n1(y + r) + 'q0-' + r + ' ' + r + '-' + r + 'h' + n1(bw - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + base + 'z"/>'; };
  /* With many narrow days only every fifth is named, so the names never touch. */
  const named = (i) => n <= 12 || slot > 30 || i === 0 || (i + 1) % 5 === 0 || (i === n - 1 && n % 5 > 2);
  let grid = '', bars = '', names = ''; [.5, 1].forEach((k, i) => { const y = n1(base - room * k + .5); grid += '<path class="grid" d="M0 ' + y + 'H' + n1(w) + '"/>' + (some ? '<text class="tick" x="0" y="' + n1(y - 5) + '">' + said[i] + '</text>' : ''); });
  if (!some) grid += '<text class="nodata" x="' + n1(w / 2) + '" y="' + n1(base - room * .25 + 5) + '">لا حركات في هذه الفترة</text>';
  rows.forEach((r, i) => {
    const x = w - (i + 1) * slot, mid = x + slot / 2, on = o.sel === i;
    bars += '<g data-k="b' + i + '" style="--i:' + i + '" class="' + (o.sel >= 0 && !on ? 'off' : '') + '">' + (on ? '<rect class="pick" x="' + n1(x + .5) + '" y="0" width="' + n1(slot - 1) + '" height="' + base + '" rx="6"/>' : '') + bar(mid + gap / 2, val(r)[0], 'cb') + bar(mid - gap / 2 - bw, val(r)[1], 'cp') + (o.tip ? '<rect class="hot" data-tip="' + i + '" x="' + n1(x) + '" y="0" width="' + n1(slot) + '" height="' + base + '"/>' : '') + '</g>';
    if (named(i) || on) names += '<text data-k="t' + i + '" x="' + n1(Math.min(w - 5, Math.max(5, mid))) + '" y="' + (h - 5) + '" class="' + (on ? 'on' : r.from > now ? 'late' : r.to > now ? 'here' : '') + (on && !named(i) ? ' lone' : '') + '">' + r.label + '</text>';
  });
  return '<svg class="chart" data-scrub="' + o.name + '" data-n="' + n + '" data-part="' + (1 - side / w).toFixed(4) + '" data-grow="' + o.name + rows[0].from + '-' + n + '" viewBox="0 0 ' + n1(w) + ' ' + h + '" width="' + n1(w) + '" height="' + h + '" role="img" aria-label="' + U.esc(o.alt || '') + '">' + grid + '<path class="axis" d="M0 ' + (base + .5) + 'H' + n1(w) + '"/>' + bars + names + '</svg>';
};
C.room = (less) => D.parts.room() - less;
/* The columns rise once when a period is drawn for the first time; the same period drawn again stays still. */
const grown = new WeakMap(); C.grow = (root) => { for (const x of root.querySelectorAll('.chart')) { if (grown.get(x) === x.dataset.grow) continue; grown.set(x, x.dataset.grow); x.classList.add('new'); setTimeout(() => x.classList.remove('new'), 900); } };
const reads = {}; C.on = (name, f) => { reads[name] = f; };
/* A tap picks the slot under it. A finger drawn sideways moves from slot to slot; drawn up or down it scrolls the page and picks nothing. */
let el = null, last = -1, x0 = 0, y0 = 0, way = 0;
const read = (svg, x) => { const r = svg.getBoundingClientRect(), i = Math.floor(Math.min(.9999, Math.max(0, (r.right - x) / (r.width * Number(svg.dataset.part)))) * Number(svg.dataset.n)); if (i === last) return; last = i; D.native?.haptic('tick'); reads[svg.dataset.scrub](i); };
document.addEventListener('click', (e) => { const x = e.target.closest?.('[data-scrub]'); if (!x) return; last = -2; read(x, e.clientX); });
document.addEventListener('touchstart', (e) => { el = e.touches.length === 1 ? e.target.closest?.('[data-scrub]') : null; if (!el) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; way = 0; last = -2; }, { passive: true });
document.addEventListener('touchmove', (e) => { if (!el || way < 0) return; const t = e.touches[0]; if (!way) way = Math.abs(t.clientX - x0) > Math.abs(t.clientY - y0) ? 1 : -1; if (way < 0) return; if (e.cancelable) e.preventDefault(); read(el, t.clientX); }, { passive: false });
for (const n of ['touchend', 'touchcancel']) document.addEventListener(n, () => { el = null; }, { passive: true });
})();
