/* Daftar 2.1 — the pictures of the sections, drawn for this app on a field of 48 by 48. They are the small icons grown up: the same line of
   1.75 pixels at any size, one ink to a picture, and three flat tints of that ink for what is near, what is behind and what lies in the shade.
   No gloss, no shadow, no second colour. The ink is the tone of the place the picture stands in: --c for the line, --k1 --k2 --k3 for the tints.
   "h" is the hatching of an engraver, seen only where the picture is large. */
(function () {
'use strict';
/* ---- the pen ---- */
const A = (n, d) => '<path class="f' + n + '" d="' + d + '"/>', B = (n, x, y, w, h, r) => '<rect class="f' + n + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '"/>', O = (n, x, y, r) => '<circle class="f' + n + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
const S = (d) => '<path d="' + d + '"/>', H = (d) => '<path class="h" d="' + d + '"/>';
/* What is printed solid: a bar, a dot, a small shape. */
const I = (x, y, w, h, r) => '<rect class="i" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r === undefined ? h / 2 : r) + '"/>', D = (x, y, r) => '<circle class="i" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
const at = (t, ...a) => '<g transform="' + t + '">' + a.join('') + '</g>';
/* A sheet from a roll: its foot is a row of teeth. */
const torn = (x, y, w, h, n, t) => { const s = w / n / 2; let d = 'M' + x + ' ' + y + 'h' + w + 'v' + h; for (let i = 0; i < n; i++) d += 'l' + -s + ' ' + -t + 'l' + -s + ' ' + t; return d + 'z'; };
const CLOUD = 'M14 39.5a10.2 10.2 0 0 1-1.5-20.3 14 14 0 0 1 26.7 2.6A9 9 0 0 1 37.6 39.5z', cloud = (glyph) => A(1, 'M20 14.4a9.6 9.6 0 0 1 17.6-3.2 8 8 0 0 1 5.6 10') + A(2, CLOUD) + glyph;
const dollar = 'M3.6 -3.2C3 -4.7 1.7 -5.4 0 -5.4c-2.2 0-3.7 1-3.7 2.7C-3.7.9 3.9-.8 3.9 3 3.9 4.7 2.3 5.7 0 5.7c-1.9 0-3.3-.8-3.9-2.3M0-7.6V7.9', lira = 'M3.2 -6v7.2a3.7 3.7 0 0 1-7.4 0';

const PIC = {
  /* The book, closed: its label, its pages at the foot, and the tabs of its index. */
  ledger: ['b', B(3, 4.5, 10, 6, 5, 1.2) + B(3, 4.5, 17.5, 6, 5, 1.2) + B(3, 4.5, 25, 6, 5, 1.2) + A(2, 'M35.5 4.5H13a4 4 0 0 0-4 4v34.5h26.5a4.5 4.5 0 0 0 4.5-4.5V9a4.5 4.5 0 0 0-4.5-4.5z') + A(1, 'M9 34h26.5a4.5 4.5 0 0 1 0 9H9z') + H('M9 37h28.5M9 40h28.5') + S('M34 4.5V34') + B(1, 14, 11, 14, 10, 1.6) + I(17, 14.1, 8, 1.6) + I(17, 17, 5, 1.6)],
  receipt: ['v', A(2, torn(10.5, 4.5, 27, 39, 5, 3.4)) + I(15.5, 10.5, 17, 3.4, 1) + S('M15.5 19.5h8M29.5 19.5h3M15.5 25h8M29.5 25h3') + S('M15.5 31.5h17') + H('M15.5 34.2h17')],
  chart: ['c', B(1, 7.5, 27, 8, 15, 1.6) + B(2, 20, 20, 8, 22, 1.6) + B(3, 32.5, 13, 8, 29, 1.6) + H('M10 30.5h3M10 33.5h3M10 36.5h3M22.5 23.5h3M22.5 26.5h3M22.5 29.5h3M22.5 32.5h3M22.5 35.5h3') + S('M4 42.5h40') + S('M7.5 18 16 11l6.5 3.5L33 5.5') + D(16, 11, 1.9) + D(22.5, 14.5, 1.9)],
  clock: ['b', O(2, 24, 24, 19) + O(1, 24, 24, 14) + S('M24 15.5V24l6 4') + D(24, 24, 1.6) + D(24, 12.7, .9) + D(35.3, 24, .9) + D(24, 35.3, .9) + D(12.7, 24, .9)],
  clip: ['a', B(2, 7.5, 8, 33, 35, 4.5) + B(1, 12.5, 14, 23, 24, 2) + A(3, 'M18.5 4.5h11a2.5 2.5 0 0 1 2.5 2.5v3.5a2.5 2.5 0 0 1-2.5 2.5h-11a2.5 2.5 0 0 1-2.5-2.5V7a2.5 2.5 0 0 1 2.5-2.5z') + S('M16.5 21l1.7 1.7 3-3.4M25.5 21h6M16.5 30.5l1.7 1.7 3-3.4M25.5 30.5h6')],
  cash: ['g', B(1, 9.5, 5, 29, 18, 2.4) + O(2, 24, 13, 4.2) + D(14.2, 9.6, .9) + D(33.8, 9.6, .9) + B(2, 4.5, 19, 39, 23.5, 4) + S('M4.5 26h39') + H('M8 22.5h32') + B(1, 17, 31, 14, 5.5, 2.7) + D(37.5, 33.7, 1.2)],
  goods: ['a', A(2, 'M7 13.5 24 21v21.5L8.7 35.7A2.9 2.9 0 0 1 7 33z') + A(1, 'M41 13.5 24 21v21.5l15.3-6.8A2.9 2.9 0 0 0 41 33z') + H('M27.5 23.3v13.5M31 21.8v13.5M34.5 20.3v13.5M38 18.7v13.5') + A(3, 'M22.8 5.7a2.9 2.9 0 0 1 2.4 0L41 12.6a1 1 0 0 1 0 1.8l-15.8 6.9a2.9 2.9 0 0 1-2.4 0L7 14.4a1 1 0 0 1 0-1.8z') + S('M15.5 8.9 32.5 16.4v7.2') + S('M11 26.5v4.8M14 27.8v4.8M17 29.1v4.8')],
  wallet: ['g', A(1, 'M9.5 14V9.5a4 4 0 0 1 4-4h19.5a4 4 0 0 1 4 4V14z') + S('M14.5 10h13') + B(2, 4.5, 13.5, 39, 28.5, 4.5) + H('M9 18h30M9 37.5h30') + A(1, 'M43.5 22.5H33.2a5.2 5.2 0 0 0 0 10.4h10.3z') + D(33.8, 27.7, 1.8)],
  debt: ['b', B(2, 8, 4.5, 27, 38.5, 3.6) + S('M14 12.5h15M14 19h15M14 25.5h7') + A(1, 'M37.7 19.7a3 3 0 0 1 4.2 4.2L28.6 37.2l-6 1.8 1.8-6z') + S('M35 22.4l4.2 4.2')],
  up: ['c', B(1, 4.5, 7.5, 39, 33, 4) + '<path class="f2 o" d="M11 31.5 19 24l6.5 5L37 16.5v18.5H11z"/>' + S('M11 35h26M11 31.5 19 24l6.5 5L36.5 17M29.5 16.5H37V24') + D(19, 24, 1.9) + D(25.5, 29, 1.9)],
  exchange: ['c', O(1, 31.5, 17, 12) + at('translate(33 16.5) scale(.95)', S(lira)) + O(2, 16.5, 30.5, 12.5) + at('translate(16.5 30.5) scale(.98)', S(dollar)) + S('M5.5 13.8a9.5 9.5 0 0 1 8.5-8M10.8 3.3l3.6 2.4-2.5 3.5M43 34.2a9.5 9.5 0 0 1-8.5 8M37.7 44.7l-3.6-2.4 2.5-3.5')],
  link: ['b', B(2, 4.5, 8, 30, 22, 3) + S('M2.5 35.5h22.5') + S('M10 14.5h9M10 20h14') + B(1, 27.5, 16, 16, 27, 3.4) + S('M33.5 38.5h4') + S('M32.5 26l2.4 2.4 4-4.4')],
  chat: ['g', B(1, 14, 5, 30, 23, 6) + A(2, 'M10 12.5h21a6 6 0 0 1 6 6V31a6 6 0 0 1-6 6H17l-8 6v-6.2A6 6 0 0 1 4 31V18.5a6 6 0 0 1 6-6z') + S('M11 21.5h19M20.5 28.5H30M11 28.3l2 2 3.7-4.1')],
  cloud: ['b', cloud(S('M18.3 29.4l4 4 7.4-8.2'))], cloudUp: ['v', cloud(S('M24 35V24.5M19.2 29l4.8-4.8 4.8 4.8'))], cloudOff: ['a', cloud(S('M20 25.4l8 8M28 25.4l-8 8'))],
  refresh: ['b', cloud(S('M17.7 28.4a6.6 6.6 0 0 1 11.5-2.9l1.1 1.5M30.7 22.6v4.6h-4.6M30.3 30.8a6.6 6.6 0 0 1-11.5 2.9l-1.1-1.5M17.3 36.6V32h4.6'))],
  lock: ['q', S('M15 20v-6a9 9 0 0 1 18 0v6') + B(2, 7.5, 19.5, 33, 23, 4.5) + H('M11.5 24h25M11.5 38.2h25') + B(1, 18, 24.5, 12, 13, 6) + D(24, 29.3, 1.9) + S('M24 30.5v3.3')],
  shield: ['g', A(2, 'M24 4.5c4.7 3.3 9.8 5 16 5.5v12.5c0 9.6-6 16.2-16 21-10-4.8-16-11.4-16-21V10c6.2-.5 11.3-2.2 16-5.5z') + A(1, 'M24 4.5c4.7 3.3 9.8 5 16 5.5v12.5c0 9.6-6 16.2-16 21z') + S('M16.5 24l5.2 5.2 9.8-10.8')],
  key: ['a', at('rotate(45 16.5 17.5)', A(3, 'M27 14.9h20a1.6 1.6 0 0 1 1.6 1.6v3.6h-3.2v4.6H41v-4.6h-2.4v3.2h-4.4v-3.2H27z')) + O(2, 16.5, 17.5, 12) + O(1, 13.6, 14.6, 4)]
};
window.DaftarMarks = PIC;
window.DaftarPen = { A, B, O, S, H, I, D, at, torn, dollar, lira, CLOUD };
})();
