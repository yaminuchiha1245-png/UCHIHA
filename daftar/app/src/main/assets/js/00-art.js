/* Daftar 2.1 — the large drawings, on a field of 160 by 120, with the pen, the line and the three tints of the pictures. Each stands on the
   ruled page of the ledger, with its margin line on the right. They speak where there is nothing to list yet: [ink, drawing]. */
(function () {
'use strict';
const { A, B, O, S, H, I, D, at, torn, dollar, CLOUD } = window.DaftarPen;
const page = '<path class="pl" d="M12 22H148M12 41H148M12 60H148M12 79H148M12 98H148"/><path class="pm" d="M138 12V108"/>';
const carton = (x, y, k, label) => at('translate(' + x + ' ' + y + ') scale(' + k + ')', A(2, 'M0 9.6 24 20.4V47L2 37.2A3.4 3.4 0 0 1 0 34z') + A(1, 'M48 9.6 24 20.4V47l22-9.8a3.4 3.4 0 0 0 2-3.2z') + H('M29 21.8v18.6M34 19.6v18.6M39 17.4v18.6M44 15.2v18.4') + A(3, 'M22.4.9a4 4 0 0 1 3.2 0l21.6 9a.8.8 0 0 1 0 1.4L25.6 20.8a4 4 0 0 1-3.2 0L.8 11.3a.8.8 0 0 1 0-1.4z') + S('M11.5 5.5 35.5 15.7v8.6') + (label ? S('M4.5 23v7M8 24.6v7M11.5 26.2v7M15 27.8v7') : ''));
const coins = (x, y, n) => Array.from({ length: n }, (_v, i) => { const b = y - i * 6; return '<path class="f' + (i === n - 1 ? 3 : 2) + '" d="M' + (x - 12) + ' ' + (b - 5) + 'v5c0 2.5 5.4 4.5 12 4.5s12-2 12-4.5v-5"/>'; }).join('') + '<ellipse class="f3" cx="' + x + '" cy="' + (y - (n - 1) * 6 - 5) + '" rx="12" ry="4.5"/>' + '<ellipse class="h" cx="' + x + '" cy="' + (y - (n - 1) * 6 - 5) + '" rx="7" ry="2.3"/>';
const bill = (x, y, a) => at('translate(' + x + ' ' + y + ') rotate(' + a + ')', B(2, -22, -12.5, 44, 25, 3) + '<rect class="h" x="-18" y="-8.5" width="36" height="17" rx="1.5"/>' + O(1, 0, 0, 7) + at('scale(.62)', S(dollar)));
const pen = (x, y, a) => at('translate(' + x + ' ' + y + ') rotate(' + a + ')', A(3, 'M-4.5-46a4.5 4.5 0 0 1 9 0V-4L0 8-4.5-4z') + S('M-4.5-38h9M-4.5-4h9') + H('M0-34V-8'));

window.DaftarArt = {
  /* A book with nothing in it yet. */
  book: ['b', page + [38, 51, 64, 77].map((y) => B(3, 10, y, 11, 8, 1.6)).join('') + A(1, 'M80 102C62 93 42 92 20 96a3 3 0 0 1-3.5-3V33a4 4 0 0 1 3.2-4C42 25 64 26 80 35c16-9 38-10 60.3-6a4 4 0 0 1 3.2 4v60a3 3 0 0 1-3.5 3c-22-4-42-3-60 6z') + A(2, 'M80 95.5C64 86.5 44 85.5 23 89V28.5C44 24.5 64 25.5 80 34z') + A(2, 'M80 95.5c16-9 36-10 57-6.5V28.5C116 24.5 96 25.5 80 34z') +
    H([0, 9, 18, 27, 36, 45].map((d) => 'M29 ' + (39 + d) + 'c15-2.2 31-1.2 45 3.6M86 ' + (42.6 + d) + 'c14-4.8 30-5.8 45-3.6').join('')) + '<path class="pm" d="M67 31V89.5M125 28.5v58.5"/>' + pen(100, 72, 38)],
  /* Nothing answers the search: a lens over an index card. */
  find: ['q', page + B(2, 22, 22, 88, 68, 5) + A(1, 'M22 38V27a5 5 0 0 1 5-5h78a5 5 0 0 1 5 5v11z') + I(30, 28, 26, 4) + H('M30 50h52M30 60h44M30 70h38M30 80h46') + at('rotate(45 92 66)', B(3, 117, 61, 27, 10, 4)) + O(1, 92, 66, 24) + '<circle class="h" cx="92" cy="66" r="19.5"/>' + I(81, 60, 22, 4) + I(81, 69, 13, 4)],
  /* The hand reader is ready. */
  till: ['q', page + carton(18, 46, 1.2, false) + S('M25.5 78v10M30 80v10M34.5 82v10M39 84v10') + '<path class="i ray" d="M97 47 24 76l18 16z"/>' + H('M97 47 24 76M97 47 42 92') + at('rotate(-12 116 46)', A(2, 'M112 52h17l5 41a5 5 0 0 1-5 5.5h-12a5 5 0 0 1-5-4.6z') + H('M117.5 62h9M118 69h9.5M118.5 76h10M119 83h10.5') + A(1, 'M112 63h-5a4 4 0 0 1-4-4v-6h9z') + B(2, 96, 27, 44, 26, 7) + B(3, 96, 31, 7, 18, 2) + S('M110 35h20') + D(131, 44.5, 1.8)) + S('M125 97.5c1 7 7 8 13 5.5')],
  /* A shelf that waits for goods. */
  shelf: ['a', page + B(1, 14, 12, 6, 94, 2) + B(1, 140, 12, 6, 94, 2) + carton(30, 14.5, .84, true) + A(2, 'M86 24h6v7c0 1.8 4 3.2 4 7.5V52a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 82 52V38.5c0-4.3 4-5.7 4-7.5z') + S('M82 41h14M82 48h14') + A(2, 'M106 33v19.5c0 1.3 4 2.2 9 2.2s9-.9 9-2.2V33') + '<ellipse class="f3" cx="115" cy="33" rx="9" ry="2.6"/>' + S('M106 40.5c0 1.3 4 2.2 9 2.2s9-.9 9-2.2') + B(2, 10, 55, 140, 7, 1.6) + '<path class="ds" d="M32 100V78h30v22M74 100V72h18v28M104 100V82h26v18"/>' + B(2, 10, 100, 140, 7, 1.6)],
  /* A drawer, open, with nothing written in it today. */
  drawer: ['g', page + B(1, 18, 20, 124, 34, 5) + bill(58, 37, -4) + bill(101, 35, 3) + A(1, 'M24 50h112l10 30H14z') + S('M52 50l-5 30M80 50v30M108 50l5 30') + coins(33, 74, 2) + coins(127, 74, 1) + B(2, 10, 78, 140, 28, 4) + H('M18 84h124M18 100h124') + B(1, 62, 87, 36, 9, 4.5) + D(132, 92, 1.8)],
  /* The printer is still, its paper blank. */
  slips: ['v', page + B(2, 20, 18, 104, 26, 6) + I(30, 26, 26, 4) + D(113, 28, 2) + S('M34 38h76') + A(1, torn(42, 38, 60, 64, 8, 4.4)) + I(50, 50, 44, 6, 1.5) + S('M50 66h16M80 66h14M50 74h16M84 74h10') + S('M50 84h44') + H('M50 88h44') + at('translate(126 66) rotate(9)', A(2, torn(-12, 0, 26, 34, 4, 3.6)) + I(-7, 6, 16, 4, 1) + H('M-7 16H9M-7 22H3'))],
  /* Nothing is put aside. */
  later: ['b', page + at('rotate(7 110 60)', B(1, 88, 24, 44, 64, 4) + S('M88 35h44') + H('M106 46h18M106 55h18M110 64h14M110 73h14')) + O(2, 66, 62, 41) + O(1, 66, 62, 33) + Array.from({ length: 12 }, (_v, i) => at('rotate(' + i * 30 + ' 66 62)', i % 3 ? D(66, 34, 1) : S('M66 32.5v5'))).join('') + S('M66 62V42.5M66 62l13.5 9') + O(3, 66, 62, 3.4)],
  /* Everything on the list is bought. */
  done: ['a', page + carton(96, 58, .98, true) + B(2, 22, 16, 72, 90, 7) + B(1, 31, 27, 54, 70, 3) + A(3, 'M46 9h24a3.5 3.5 0 0 1 3.5 3.5V18a3.5 3.5 0 0 1-3.5 3.5H46a3.5 3.5 0 0 1-3.5-3.5v-5.5A3.5 3.5 0 0 1 46 9z') + [40, 54, 68, 82].map((y) => S('M38 ' + y + 'l3 3 5.5-6') + S('M54 ' + y + 'h24')).join('')],
  /* A day with nothing on it. */
  day: ['q', page + B(1, 24, 22, 92, 82, 6) + A(2, 'M24 42V28a6 6 0 0 1 6-6h80a6 6 0 0 1 6 6v14z') + [44, 70, 96].map((x) => B(3, x - 2.5, 14, 5, 15, 2.5)).join('') + [0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) => (r === 1 && c === 2 ? B(3, 32 + c * 16, 51 + r * 16, 12, 11, 2) : '<rect class="h" x="' + (32 + c * 16) + '" y="' + (51 + r * 16) + '" width="12" height="11" rx="2"/>')).join('')).join('')],
  /* The line is cut. */
  offline: ['q', page + at('translate(34 -2) scale(1.9)', A(1, 'M20 14.4a9.6 9.6 0 0 1 17.6-3.2 8 8 0 0 1 5.6 10') + A(2, CLOUD)) + S('M80 73v9c0 6-4 9-10 9h-8') + A(3, 'M62 83v16h-7a7 7 0 0 1-7-7v-2a7 7 0 0 1 7-7z') + S('M48 87.5h-7M48 94.5h-7') + A(3, 'M16 83h7a7 7 0 0 1 7 7v2a7 7 0 0 1-7 7h-7z') + S('M16 91H4M27 76l2-5M33.5 78.5l4.5-3')],
  /* Two devices and the shared book above them. */
  shared: ['b', page + '<path class="ds" d="M48 48c0-14 8-20 17-22M121 46c0-12-8-19-17-21"/>' + at('translate(61 -4)', A(2, CLOUD) + S('M18.3 29.4l4 4 7.4-8.2')) + B(2, 12, 48, 70, 46, 4) + B(1, 18, 54, 58, 34, 1.5) + H('M24 62h18M24 69h26') + [[30, 6], [38, 10], [46, 7], [54, 13], [62, 17]].map(([x, h]) => I(x, 84 - h, 4, h, .8)).join('') + A(3, 'M4 94h86v3a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z') + B(2, 104, 46, 32, 58, 5) + B(1, 109, 53, 22, 42, 1.5) + H('M113 60h14M113 66h9') + I(113, 74, 14, 5, 1) + I(113, 83, 14, 5, 1) + S('M117 99.5h6')],
  /* No payment yet: a purse and its coins. */
  purse: ['g', page + B(1, 40, 12, 56, 40, 4) + S('M40 24h56') + B(1, 30, 22, 60, 36, 4) + H('M38 32h22') + B(2, 18, 38, 96, 66, 8) + H('M26 46h80M26 96h80') + A(1, 'M114 58H88a13 13 0 0 0 0 26h26z') + O(3, 90, 71, 4.4) + coins(128, 100, 3)],
  /* The key of the service and its card. */
  pass: ['a', page + at('rotate(-5 66 68)', B(2, 16, 38, 90, 58, 6) + S('M16 51h90M16 60h90') + B(3, 26, 69, 15, 11, 2) + S('M33.5 69v11M26 74.5h15') + H('M52 72h34M52 79h22M26 88h32')) + at('translate(114 32) rotate(24)', A(3, 'M-6 16v57l6 5 6-5v-3h8v-7H6v-5h11v-7H6V16z') + O(2, 0, 0, 22) + O(1, 0, -7, 6.5) + '<circle class="h" cx="0" cy="0" r="17.5"/>')],
  /* The figures are empty. */
  figures: ['c', page + B(1, 26, 68, 18, 32, 2) + B(2, 52, 50, 18, 50, 2) + B(1, 78, 60, 18, 40, 2) + B(3, 104, 38, 18, 62, 2) + H([76, 84, 92].map((y) => 'M31 ' + y + 'h8').join('') + [58, 66, 74, 82, 90].map((y) => 'M57 ' + y + 'h8').join('') + [68, 76, 84, 92].map((y) => 'M83 ' + y + 'h8').join('')) + S('M16 101h118') + S('M35 52 61 32l26 11 26-25') + [[35, 52], [61, 32], [87, 43], [113, 18]].map(([x, y]) => O(3, x, y, 3.6)).join('')],
  /* Goods on their way. */
  van: ['a', page + carton(6, 60, .72, false) + B(2, 38, 32, 62, 56, 4) + H('M46 42h46M46 50h46M46 58h46M46 66h46M46 74h46') + A(2, 'M100 47h15a9 9 0 0 1 7.8 4.5l9 15.5a10 10 0 0 1 1.2 5v16h-33z') + A(1, 'M106 54h8a4 4 0 0 1 3.5 2l6.5 12H106z') + B(1, 34, 85, 102, 7, 2) + [56, 114].map((x) => O(2, x, 92, 11) + O(1, x, 92, 4.6)).join('')],
  /* The copies are kept in a safe. */
  vault: ['v', page + B(1, 34, 98, 14, 8, 1.5) + B(1, 100, 98, 14, 8, 1.5) + B(1, 24, 16, 100, 84, 6) + B(2, 32, 24, 84, 68, 4) + '<rect class="h" x="38" y="30" width="72" height="56" rx="2.5"/>' + O(3, 68, 58, 17) + S('M68 46.5v23M56.5 58h23') + O(1, 68, 58, 5) + D(68, 43.6, 2) + D(68, 72.4, 2) + D(53.6, 58, 2) + D(82.4, 58, 2) + B(3, 95, 45, 7, 26, 3.5) + B(3, 27, 34, 5, 13, 1.5) + B(3, 27, 69, 5, 13, 1.5)]
};
})();
