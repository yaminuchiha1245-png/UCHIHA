/* Daftar 2.0 — statements, invoices and lists as PDF. Pages are drawn with the app's own fonts, so Arabic reads right
   on any phone, then packed as a small sharp image per page. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, N = D.native;
const W = 595, H = 842, K = 2.6, M = 34;
/* Black on white. Green is a payment, amber is a record that does not count, red is a cancelled invoice. */
const C = { ink: '#10151F', soft: '#4F5968', rule: '#C6CCD6', head: '#E8EBF0', white: '#FFFFFF', green: '#0F6B3C', red: '#A3242F', amber: '#7F5200', margin: '#E3A2A4' };
/* A phone number inside an Arabic line keeps its own direction. */
const tel = (p) => (p ? '\u2066' + p + '\u2069' : '');

/* ---- drawing ---- */
class Doc {
  constructor(foot) { this.pages = []; this.foot = foot; this.add(); }
  add() { const c = document.createElement('canvas'); c.width = Math.round(W * K); c.height = Math.round(H * K); const g = c.getContext('2d', { willReadFrequently: true }); g.scale(K, K); g.fillStyle = C.white; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'; this.g = g; this.c = c; this.y = M; this.pages.push(c); }
  font(size, w) { this.g.font = (w || 400) + ' ' + size + 'px Plex, PlexTr, sans-serif'; }
  /* x is the right edge unless align says otherwise. Long text is cut with an ellipsis, never drawn over its neighbour. */
  text(s, x, y, o) { o = o || {}; const g = this.g; s = String(s ?? ''); this.font(o.size || 10, o.w); g.fillStyle = o.color || C.ink; if (o.ltr && s.includes('ل.س')) { s = s.replace(/−?[\d,.]*\d/g, '\u2066$&\u2069'); g.direction = 'rtl'; } else g.direction = o.ltr ? 'ltr' : 'rtl'; g.textAlign = o.align || 'right'; if (o.max && g.measureText(s).width > o.max) { while (s.length > 1 && g.measureText(s + '…').width > o.max) s = s.slice(0, -1); s += '…'; } g.fillText(s, x, y); return g.measureText(s).width; }
  wrap(s, max, size, w) { this.font(size, w); const out = []; for (const p of String(s || '').split('\n')) { let l = ''; for (const t of p.split(' ')) { const n = l ? l + ' ' + t : t; if (this.g.measureText(n).width > max && l) { out.push(l); l = t; } else l = n; } out.push(l); } return out; }
  fill(y, h, color) { this.g.fillStyle = color; this.g.fillRect(M, y, W - 2 * M, h); }
  rule(x1, y1, x2, color, lw) { const g = this.g; g.strokeStyle = color || C.rule; g.lineWidth = lw || 0.7; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y1); g.stroke(); }
  head(title, sub) {
    const s = S.data.shop; this.text(s.name, W - M, M + 16, { size: 19, w: 600, max: 330 }); this.text([tel(s.phone), s.village].filter(Boolean).join('، '), W - M, M + 35, { size: 10.5, color: C.soft, max: 330 });
    this.text(title, M, M + 16, { size: 16, w: 600, align: 'left' }); this.text(sub || U.dmy(new Date()) + '، ' + U.time(new Date()), M, M + 35, { size: 10.5, color: C.soft, align: 'left' }); this.rule(M, M + 48, W - M, C.ink, 1.4); this.y = M + 70;
  }
  /* Table with its header repeated on every page. cols: {t, x (right edge), w, k, num} */
  table(cols, rows, o) {
    /* The red margin line of the ledger runs down the table: dates or numbers on one side of it, words on the other. */
    let top = 0; const line = () => { if (!o.margin) return; const g = this.g; g.strokeStyle = C.margin; g.lineWidth = 0.8; g.beginPath(); g.moveTo(o.margin, top); g.lineTo(o.margin, this.y); g.stroke(); };
    o = o || {}; const rh = o.rh || 23, headRow = () => { top = this.y; this.fill(this.y, 24, C.head); for (const c of cols) this.text(c.t, c.x, this.y + 16, { size: 10, w: 600 }); this.y += 24; this.rule(M, this.y, W - M, C.ink, 0.8); }; if (this.y > H - 130) this.add(); headRow();
    /* The totals never sit alone on a last page: a few rows go with them. */
    rows.forEach((r, i) => { const left = rows.length - i; if (this.y + rh > H - 58 || (o.tail && left === 4 && i > 6 && this.y + 4 * rh + o.tail > H - 50)) { line(); this.add(); headRow(); } for (const c of cols) { const v = r[c.k], cell = v && typeof v === 'object' ? v : { t: v }; if (cell.t === '' || cell.t === undefined || cell.t === null) continue; this.text(cell.t, c.x, this.y + rh / 2 + 3.6, { size: cell.size || c.size || 10, w: cell.w || c.weight, color: cell.color || c.color, ltr: c.num, max: c.w - 6 }); } this.y += rh; this.rule(M, this.y, W - M); }); line();
  }
  finish() { this.pages.forEach((c, i) => { const g = (this.g = c.getContext('2d')); this.rule(M, H - 42, W - M); this.text(this.foot || '', W - M, H - 25, { size: 9.5, color: C.soft, max: 380 }); this.text((this.pages.length > 1 ? 'صفحة ' + (i + 1) + ' من ' + this.pages.length + '، ' : '') + 'دفتر الديون من UCHIHA', M, H - 25, { size: 8.5, color: C.soft, align: 'left' }); void g; }); return this.pages; }
}

/* ---- packing ---- */
const enc = (s) => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
async function deflate(u8) { const cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); }
/* Text on white uses few colours, so each page becomes an indexed picture: sharp letters and a small file. */
async function image(c) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  if (typeof CompressionStream === 'function') try {
    const px = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer), key = (p) => ((p & 0xF8) << 7) | ((p >> 6) & 0x3E0) | ((p >> 19) & 0x1F), n = new Uint32Array(32768), first = new Uint32Array(32768);
    const vote = new Int32Array(32768); for (let i = 0; i < px.length; i++) { const p = px[i], k = key(p); n[k]++; if (first[k] === p) vote[k]++; else if (vote[k] > 0) vote[k]--; else { first[k] = p; vote[k] = 1; } }
    /* The 256 most used colours stay exact; the rare in-between shades take the nearest of them. */
    const used = []; for (let k = 0; k < 32768; k++) if (n[k]) used.push(k); used.sort((a, b) => n[b] - n[a]);
    const pal = used.slice(0, 256).map((k) => [first[k] & 255, (first[k] >> 8) & 255, (first[k] >> 16) & 255]), map = new Uint8Array(32768);
    used.forEach((k, i) => { if (i < 256) { map[k] = i; return; } const r = first[k] & 255, e = (first[k] >> 8) & 255, b = (first[k] >> 16) & 255; let best = 1e9, v = 0; for (let q = 0; q < pal.length; q++) { const c = pal[q], d = (c[0] - r) ** 2 * 2 + (c[1] - e) ** 2 * 4 + (c[2] - b) ** 2 * 3; if (d < best) { best = d; v = q; } } map[k] = v; });
    const out = new Uint8Array(w * h); for (let i = 0; i < px.length; i++) out[i] = map[key(px[i])];
    const hex = pal.map((q) => q.map((x) => x.toString(16).padStart(2, '0')).join('')).join(''); return { data: await deflate(out), dict: '/ColorSpace [/Indexed /DeviceRGB ' + (pal.length - 1) + ' <' + hex + '>] /BitsPerComponent 8 /Filter /FlateDecode', w, h };
  } catch (_e) { /* older WebView: plain JPEG below */ }
  const b = atob(c.toDataURL('image/jpeg', 0.86).split(',')[1]); return { data: enc(b), dict: '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode', w, h };
}
async function pdf(pages, title, step) {
  const parts = [], off = []; let len = 0; const put = (x) => { const a = typeof x === 'string' ? enc(x) : x; parts.push(a); len += a.length; }, obj = (n, body, stream) => { off[n] = len; put(n + ' 0 obj\n' + body); if (stream) { put('\nstream\n'); put(stream); put('\nendstream'); } put('\nendobj\n'); };
  put('%PDF-1.5\n%\xE2\xE3\xCF\xD3\n'); const n = pages.length, u16 = 'FEFF' + [...title].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase();
  obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true /Direction /R2L >> >>'); obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + pages.map((_p, i) => 4 + i * 3 + ' 0 R').join(' ') + '] >>'); obj(3, '<< /Title <' + u16 + '> /Producer (UCHIHA Daftar) >>');
  for (let i = 0; i < n; i++) { step?.(i + 1, n); const m = await image(pages[i]), p = 4 + i * 3, draw = enc('q ' + W + ' 0 0 ' + H + ' 0 0 cm /I Do Q'); obj(p, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /I ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>'); obj(p + 1, '<< /Length ' + draw.length + ' >>', draw); obj(p + 2, '<< /Type /XObject /Subtype /Image /Width ' + m.w + ' /Height ' + m.h + ' ' + m.dict + ' /Length ' + m.data.length + ' >>', m.data); pages[i].width = 1; await U.wait(0); }
  const total = 4 + n * 3, x = len; put('xref\n0 ' + total + '\n0000000000 65535 f \n' + Array.from({ length: total - 1 }, (_v, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + x + '\n%%EOF');
  const all = new Uint8Array(len); let at = 0; for (const a of parts) { all.set(a, at); at += a.length; } return all;
}
async function make(name, title, build) {
  D.ui.toast('جاري تجهيز الملف…', { ms: 30000 }); await U.wait(60);
  try { await Promise.all([...['400', '500', '600'].map((w) => document.fonts.load(w + ' 12px Plex', 'A1أ')), document.fonts.load('400 12px PlexTr', 'ğ'), document.fonts.load('600 12px PlexTr', 'ğ')]); const doc = new Doc(S.data.shop.pdfFooter); build(doc); const pages = doc.finish(); X.onPages?.(pages); const bytes = await pdf(pages, title, (i, n) => { if (n > 3) D.ui.toast('صفحة ' + i + ' من ' + n, { ms: 30000 }); }); D.ui.hideToast(); N.shareBytes(bytes, N.cleanName(name) + '.pdf', 'application/pdf'); X.last = { name, bytes }; return bytes; }
  catch (e) { console.error(e); D.ui.toast('تعذر تجهيز الملف. حاول مرة أخرى.', { bad: true }); return null; }
}
const m = (c, v) => U.moneyText(c, v);
/* Totals between two rules; the last ones of a page stand on a double rule, as an accountant closes a page. list: [label, value, colour]; a value in several currencies is a list, one under the other. */
function totals(d, list, last) {
  const w = (W - 2 * M) / list.length, more = (Math.max(...list.map((b) => (Array.isArray(b[1]) ? b[1].length : 1))) - 1) * 21; d.rule(M, d.y, W - M, C.ink, 0.8);
  list.forEach((b, i) => { const x = W - M - i * w - (i ? 12 : 0); if (i) { const g = d.g; g.strokeStyle = C.rule; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x + 12, d.y + 8); g.lineTo(x + 12, d.y + 42 + more); g.stroke(); } d.text(b[0], x, d.y + 18, { size: 10, color: C.soft, max: w - 20 }); [].concat(b[1]).forEach((v, n) => d.text(v, x, d.y + 38 + n * 21, { size: 16, w: 600, color: b[2], ltr: true, max: w - 20 })); });
  d.y += 50 + more; d.rule(M, d.y, W - M, C.ink, 0.8); if (last) { d.y += 2.6; d.rule(M, d.y, W - M, C.ink, 0.8); } d.y += 16;
}
/* The two halves of a conversion in the order they are read: out of liras, then into dollars. */
const inOrder = (a) => { a = a.slice(); for (let i = 1; i < a.length; i++) if (L.isFx(a[i].e) && a[i].cur === 'TRY' && L.fxKey(a[i - 1].e) === L.fxKey(a[i].e)) [a[i - 1], a[i]] = [a[i], a[i - 1]]; return a; };

/* ---- a customer's statement ---- */
/* Rows since every balance was last zero, for a shorter statement. */
function sinceSettled(lines) { const due = L.blank(); let at = 0; lines.forEach((x, i) => { if (x.cur in due && x.status === 'ok') { due[x.cur] = x.after; /* A balance on its way from liras to dollars is not a settled one. */ if (!L.owes(due) && !(L.isFx(x.e) && x.cur === 'TRY')) at = i + 1; } }); return at; }
const X = (D.exports = {});
X.statement = (id) => {
  const c = O.client(id), l = L.of(id), lines = l.lines.filter((x) => x.status !== 'archive'), cut = sinceSettled(lines), { fld, seg } = D.ui; if (!lines.length) { D.ui.toast('لا توجد حركات لهذا العميل'); return; }
  const h = D.ui.sheet({ title: 'كشف حساب PDF', state: { range: cut > 0 && cut < lines.length ? 'new' : 'all', rate: { SYP: S.hasRate('SYP') ? U.qty(S.rate('SYP')) : '', TRY: S.hasRate('TRY') ? U.qty(S.rate('TRY')) : '' } }, render: (s) => '<form class="form" data-form="statement" id="stform">' + (cut > 0 && cut < lines.length ? seg('stmt-range', [['new', 'منذ آخر تسديد كامل'], ['all', 'كل الحركات']], s.range) : '') + '<p class="hint">' + (s.range === 'all' ? 'كل الحركات وعددها ' + U.fmt(lines.length) : U.nOps(lines.length - cut) + ' منذ آخر تسوية للحساب') + '.</p>' + ['SYP', 'TRY'].filter((k) => l.due[k] > 0).map((k) => fld(k, { pre: 'الدولار ' + (k === 'SYP' ? 'بالسوري' : 'بالتركي'), ph: 'اختياري', v: s.rate[k], mode: 'decimal', after: U.CUR[k].sym })).join('') + (l.due.SYP > 0 || l.due.TRY > 0 ? '<p class="hint">للمجموع التقريبي بالدولار فقط. كل رصيد يبقى بعملته.</p>' : '') + '</form>', foot: () => '<button type="submit" form="stform" class="btn ink"><span>تجهيز الكشف</span></button>' });
  h.go = (v) => { const from = h.s.range === 'new' ? cut : 0; h.close(); draw(c, lines.slice(from), { SYP: U.num(v.SYP), TRY: U.num(v.TRY) }, from > 0); };
};
function draw(c, lines, rate, partial) {
  const l = L.of(c.id), buy = L.blank(), paid = L.blank(), other = ['SYP', 'TRY'].filter((k) => l.due[k] > 0), all = other.length && other.every((k) => rate[k] > 0) ? U.round2(other.reduce((t, k) => t + l.due[k] / rate[k], l.due.USD)) : 0;
  let skipped = 0; for (const x of lines) { if (x.status !== 'ok') { skipped++; continue; } const fx = L.isFx(x.e); /* Once nothing is owed in liras the sums are in pounds and dollars: what was turned into dollars stands with the debts. */ if (l.due.TRY > 0 ? fx : x.cur === 'TRY') continue; const t = x.e.type === 'payment' ? paid : buy; t[x.cur] = U.round2(t[x.cur] + x.amt / 100); }
  const two = (b) => { const a = U.CURS.filter((k) => b[k]).map((k) => m(k, b[k])); return a.length ? a : [m(L.mainCurrency(), 0)]; }, more = (Math.max(two(buy).length, two(paid).length, two(l.due).length) - 1) * 21;
  return make('كشف ' + c.name + ' ' + U.today(), 'كشف حساب ' + c.name, (d) => {
    d.head('كشف حساب'); d.text(c.name, W - M, d.y + 6, { size: 16, w: 600, max: 330 }); d.text([tel(c.phone), c.address].filter(Boolean).join('، '), W - M, d.y + 25, { size: 10.5, color: C.soft, max: 330 }); d.text('من ' + U.dmy(U.entryDate(lines[0].e)) + ' إلى ' + U.dmy(new Date()), M, d.y + 6, { size: 10.5, color: C.soft, align: 'left' }); d.text(U.nOps(lines.length) + (partial ? ' منذ آخر تسديد كامل' : ''), M, d.y + 25, { size: 10, color: C.soft, align: 'left' }); d.y += 42;
    totals(d, [['الرصيد بالسوري', m('SYP', l.due.SYP)], ['الرصيد بالدولار', m('USD', l.due.USD)], ...(l.due.TRY ? [['الرصيد بالتركي', m('TRY', l.due.TRY)]] : []), ...(all ? [['المجموع التقريبي بالدولار', m('USD', all)]] : [])]);
    if (all) { d.text('المجموع على سعر ' + other.map((k) => U.qty(rate[k]) + (k === 'SYP' ? ' ليرة سورية' : ' ليرة تركية')).join(' و') + ' للدولار. كل رصيد يبقى بعملته.', W - M, d.y, { size: 9.5, color: C.soft }); d.y += 12; }
    const R = W - M; d.table([{ t: 'التاريخ', k: 'd', x: R - 10, w: 66, size: 9.5 }, { t: 'العملية', k: 'k', x: R - 78, w: 78, weight: 600 }, { t: 'البيان', k: 'n', x: R - 158, w: 142, size: 9.5, color: C.soft }, { t: 'المبلغ', k: 'a', x: R - 306, w: 82, num: 1, weight: 600 }, { t: 'الرصيد بعدها', k: 'b', x: R - 392, w: 82, num: 1 }, { t: 'سجّلها', k: 'w', x: R - 470, w: 52, size: 9, color: C.soft }],
      inOrder(lines).map((x) => { const e = x.e, fx = L.isFx(e), pay = e.type === 'payment', t = fx ? 'السعر ' + U.fmt(e.rateUsdTry) + ' تركي للدولار' : L.describe(e), k = fx ? 'تحويل رصيد' : pay ? 'دفعة' : e.invoiceId ? 'فاتورة' : e.type === 'opening' ? 'رصيد سابق' : 'شراء', inv = e.invoiceId ? O.invoice(e.invoiceId) : null; return { d: U.dmy(U.entryDate(e)), k: { t: x.status === 'review' ? 'غير محتسبة' : x.status === 'pending' ? 'بانتظار التأكيد' : k, color: x.status === 'ok' ? (pay && !fx ? C.green : C.ink) : C.amber }, n: inv ? inv.items.map((i) => i.name).join('، ') : t === k ? '' : t, a: { t: (pay ? '−' : '') + m(x.cur, x.amt / 100), color: x.status !== 'ok' ? C.amber : pay && !fx ? C.green : C.ink }, b: x.status === 'ok' ? m(x.cur, x.after) : '—', w: e.createdBy || '' }; }), { tail: 104 + more, margin: R - 70 });
    if (d.y > H - 150 - more) d.add(); d.y += 16; totals(d, [['مجموع المشتريات', two(buy)], ['مجموع الدفعات', two(paid), C.green], ['الرصيد المطلوب', two(l.due)]], true);
    if (skipped) d.text(U.count(skipped, 'دفعة واحدة غير محتسبة في الرصيد', 'دفعتان غير محتسبتين في الرصيد', 'دفعات غير محتسبة في الرصيد', 'دفعة غير محتسبة في الرصيد') + '.', W - M, d.y, { size: 9.5, color: C.amber });
  });
}
X.draw = draw;
X.csv = (id) => {
  const c = O.client(id), rows = inOrder(L.of(id).lines).map((x) => { const e = x.e, pay = e.type === 'payment'; return [U.dmy(U.entryDate(e)), U.time(U.entryDate(e)), x.status === 'review' ? 'غير محتسبة' : x.status === 'pending' ? 'بانتظار التأكيد' : x.status === 'archive' ? 'أرشيف' : L.isFx(e) ? 'تحويل رصيد' : pay ? 'دفعة' : 'شراء', U.num(e.originalAmount), e.originalCurrency, x.status === 'ok' ? x.after : '', L.describe(e), e.createdBy || '']; });
  N.csv([['التاريخ', 'الوقت', 'نوع العملية', 'المبلغ', 'العملة', 'الرصيد بعد العملية', 'البيان', 'المسجل'], ...rows], N.cleanName('كشف ' + c.name + ' ' + U.today()) + '.csv');
};

/* ---- an invoice ---- */
X.invoice = (id) => {
  const v = O.invoice(id), c = O.client(v.clientId), t = v.totals || O.totalsOf(v.items);
  return make('فاتورة ' + (c?.name || '') + ' ' + U.dayKey(v.createdAt), 'فاتورة ' + v.number, (d) => {
    d.head('فاتورة', U.dmy(v.createdAt) + '، ' + U.time(v.createdAt)); d.text('إلى ' + (c?.name || ''), W - M, d.y + 6, { size: 16, w: 600, max: 330 }); d.text(tel(c?.phone), W - M, d.y + 25, { size: 10.5, color: C.soft }); d.text(v.number, M, d.y + 6, { size: 10.5, w: 600, align: 'left', ltr: true }); d.text(v.createdBy ? 'سجّلها ' + v.createdBy : '', M, d.y + 25, { size: 10, color: C.soft, align: 'left' }); d.y += 44; if (v.status === 'void') { d.text('فاتورة ملغاة، لا تدخل في الحساب', W - M, d.y + 8, { size: 12, w: 600, color: C.red }); d.y += 26; }
    const R = W - M; d.table([{ t: '#', k: 'i', x: R - 10, w: 22, color: C.soft }, { t: 'المنتج', k: 'n', x: R - 36, w: 214, weight: 600 }, { t: 'الكمية', k: 'q', x: R - 262, w: 52, num: 1 }, { t: 'سعر الوحدة', k: 'p', x: R - 330, w: 92, num: 1 }, { t: 'المجموع', k: 's', x: R - 430, w: 94, num: 1, weight: 600 }], v.items.map((i, n) => ({ i: n + 1, n: i.name, q: U.qty(i.qty), p: m(i.currency, i.unitPrice), s: m(i.currency, U.num(i.qty) * U.num(i.unitPrice)) })), { rh: 26, tail: 110, margin: R - 30 });
    if (d.y > H - 160) d.add(); d.y += 16; totals(d, U.CURS.filter((k) => t[k]).map((k) => ['الإجمالي ' + { SYP: 'بالسوري', USD: 'بالدولار', TRY: 'بالتركي' }[k], m(k, t[k])]), true); if (v.note) for (const q of d.wrap('ملاحظة: ' + v.note, W - 2 * M, 10.5)) { d.text(q, W - M, d.y, { size: 10.5, color: C.soft }); d.y += 17; }
  });
};
/* ---- every customer's balance ---- */
X.summary = () => {
  const a = S.data.clients.map((c) => ({ c, d: L.of(c.id).due })).filter((x) => L.owes(x.d)).sort((x, y) => D.parts.byName(x.c, y.c)), t = L.totals(), tr = t.TRY > 0, one = (x, k) => (x.d[k] ? m(k, x.d[k]) : '');
  return make('ملخص الديون ' + U.today(), 'ملخص الديون', (d) => {
    d.head('ملخص الديون'); totals(d, [['مجموع السوري', m('SYP', t.SYP)], ['مجموع الدولار', m('USD', t.USD)], ...(tr ? [['مجموع التركي', m('TRY', t.TRY)]] : []), ['عملاء عليهم دين', String(a.length)]]); const R = W - M, g = tr ? 0 : 1;
    d.table([{ t: '#', k: 'i', x: R - 10, w: 24, color: C.soft }, { t: 'العميل', k: 'n', x: R - 36, w: tr ? 146 : 190, weight: 600 }, { t: 'الهاتف', k: 'p', x: R - (g ? 232 : 186), w: 88, size: 9.5, color: C.soft, num: 1 }, { t: 'سوري', k: 's', x: R - (g ? 330 : 278), w: 100, num: 1, weight: 600 }, { t: 'دولار', k: 'u', x: R - (g ? 440 : 382), w: 72, num: 1, weight: 600 }, ...(tr ? [{ t: 'تركي', k: 't', x: R - 456, w: 70, num: 1, weight: 600 }] : [])], a.map((x, i) => ({ i: i + 1, n: x.c.name, p: x.c.phone || '', s: one(x, 'SYP'), u: one(x, 'USD'), t: one(x, 'TRY') })), { margin: R - 30 });
  });
};
/* ---- shortages ---- */
X.shortages = (all) => {
  const a = S.data.shortages.filter((x) => all || x.status !== 'bought'), T = { needed: ['ناقص', C.red], ordered: ['تم الطلب', C.amber], bought: ['تم الشراء', C.green] }; if (!a.length) { D.ui.toast('لا توجد نواقص لتصديرها'); return null; } const n = (k) => a.filter((x) => x.status === k).length;
  return make('نواقص ' + S.data.shop.name + ' ' + U.today(), 'نواقص المحل', (d) => { d.head('نواقص المحل'); totals(d, [['ناقص', String(n('needed'))], ['تم الطلب', String(n('ordered'))], ...(all ? [['تم الشراء', String(n('bought'))]] : [])]); const R = W - M; d.table([{ t: '#', k: 'i', x: R - 10, w: 26, color: C.soft }, { t: 'البضاعة', k: 'n', x: R - 42, w: 210, weight: 600 }, { t: 'الكمية', k: 'q', x: R - 258, w: 110 }, { t: 'الحالة', k: 's', x: R - 372, w: 70 }, { t: 'أضافها', k: 'w', x: R - 446, w: 76, size: 9.5, color: C.soft }], a.map((x, i) => ({ i: i + 1, n: x.name, q: x.qty || '', s: { t: T[x.status][0], color: T[x.status][1], w: 600 }, w: x.createdBy || '' })), { rh: 26, margin: R - 35 }); });
};
/* ---- a slip for the small printer: black on white, as wide as its paper and only as long as it needs ----
   These printers draw 203 dots to the inch: 576 across 80 mm paper, 384 across 58 mm. The picture is made dot for dot, without grey. */
const PAPER = { 80: 576, 58: 384 };
class Slip {
  constructor(mm) { this.w = PAPER[mm] || 576; this.k = this.w < 500 ? 0.84 : 1; this.y = 16; this.ops = []; this.g = document.createElement('canvas').getContext('2d'); }
  font(o) { return (o.w || 500) + ' ' + Math.round((o.size || 25) * this.k) + 'px Plex, PlexTr, sans-serif'; }
  wide(s, o) { this.g.font = this.font(o); return this.g.measureText(s).width; }
  /* Long names go on to a second line; nothing is cut off. */
  split(s, max, o) { const out = []; let l = ''; for (const t of String(s || '').split(' ')) { const n = l ? l + ' ' + t : t; if (l && this.wide(n, o) > max) { out.push(l); l = t; } else l = n; } if (l) out.push(l); return out; }
  put(s, o) { this.ops.push([String(s), { ...o }, this.y + Math.round((o.size || 25) * this.k * 1.08)]); }
  mid(s, o) { o = { ...o, at: 'center' }; for (const l of this.split(s, this.w - 24, o)) { this.put(l, o); this.down(o); } }
  /* A name at the right and its amount at the left of the same line. */
  pair(a, b, o, p) { o = o || {}; p = { ...o, ...p, at: 'left' }; const room = this.w - 16 - this.wide(b, p) - 22; this.split(a, room, o).forEach((l, i) => { this.put(l, { ...o, at: 'right' }); if (!i) this.put(b, p); this.down(p.size > (o.size || 25) && !i ? p : o); }); }
  line(s, o) { for (const l of this.split(s, this.w - 16, o || {})) { this.put(l, { ...(o || {}), at: 'right' }); this.down(o || {}); } }
  down(o) { this.y += Math.round((o.size || 25) * this.k * 1.5); }
  rule(solid) { this.y += 9; this.ops.push([null, solid, this.y]); this.y += 12; }
  done() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = Math.ceil(this.y + 18); const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.textBaseline = 'alphabetic';
    for (const [s, o, y] of this.ops) { if (s === null) { if (o) g.fillRect(8, y, c.width - 16, 2); else for (let x = 8; x < c.width - 12; x += 12) g.fillRect(x, y, 6, 2); continue; } g.font = this.font(o); g.textAlign = o.at; g.direction = 'rtl'; g.fillText(s.replace(/[−-]?[$₺]?\d(?:[\d,./:]*\d)?/g, '\u2066$&\u2069'), o.at === 'center' ? c.width / 2 : o.at === 'left' ? 8 : c.width - 8, y); }
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const v = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11 > 150 ? 255 : 0; p[i] = p[i + 1] = p[i + 2] = v; } g.putImageData(d, 0, 0); return c;
  }
}
/* What stands on a slip, whether the money was taken or the goods went on somebody's account. */
const slipOf = (x) => {
  if (x.sale) x = x.sale; if (Array.isArray(x.items) && x.no) return { no: x.no, at: x.at, by: x.by, who: x.person || x.note || '', note: x.person ? x.note : '', items: x.items, total: { [x.cur]: x.amount } };
  if (x.basket) return { no: x.invoice?.number || '', at: x.entries[0]?.createdAt || U.nowIso(), by: x.entries[0]?.createdBy, who: x.client.name, debt: x.client, note: x.basket.note, items: x.basket.items.slice().reverse(), total: x.total };
  const c = O.client(x.clientId); return { no: x.number, at: x.createdAt, by: x.createdBy, who: c?.name || '', debt: c, note: x.note, items: x.items.map((i) => ({ name: i.name, qty: U.num(i.qty), price: U.num(i.unitPrice), cur: i.currency })), total: x.totals || O.totalsOf(x.items) };
};
X.slipPicture = async (x, mm) => {
  await Promise.all(['500', '600'].map((w) => document.fonts.load(w + ' 25px Plex', 'A1أ'))); const v = slipOf(x), h = S.data.shop, s = new Slip(mm || S.data.settings.paper), has = U.CURS.filter((c) => v.total[c] > 0), small = { size: 23 };
  s.mid(h.name, { size: 38, w: 600 }); if (h.phone || h.village) s.mid([tel(h.phone), h.village].filter(Boolean).join('، '), small); s.rule(true);
  s.pair(v.debt ? (v.no ? 'فاتورة على الحساب' : 'على الحساب') : 'إيصال رقم ' + v.no, U.dmy(v.at) + '  ' + U.time(v.at), { size: 23, w: 600 }, { w: 500 }); if (v.who) s.line(v.who, { size: 28, w: 600 }); if (v.note && v.note !== v.who) s.line(v.note, small); s.rule();
  for (const i of v.items) { s.pair(i.name, m(i.cur, U.round2(i.price * i.qty)), { size: 26, w: 600 }); if (i.qty !== 1) s.line(U.qty(i.qty) + ' × ' + m(i.cur, i.price), small); }
  s.rule(true); (has.length ? has : ['SYP']).forEach((c, i) => s.pair(i ? '' : 'المجموع', m(c, v.total[c] || 0), { size: 30, w: 600 }, { size: 40, w: 600 }));
  if (v.debt) { const due = L.of(v.debt.id).due; s.rule(); s.pair('الرصيد عليه بعدها', U.CURS.filter((c) => due[c]).map((c) => m(c, due[c])).join(' و ') || m('SYP', 0), { size: 24, w: 600 }); }
  s.rule(); s.mid(h.pdfFooter || 'شكرًا لزيارتكم', { size: 24 }); s.mid('دفتر الديون من UCHIHA', { size: 17 }); return s.done();
};
const b64 = (c) => c.toDataURL('image/png').split(',')[1];
/* Straight to the printer. Says what happened, because paper that never comes leaves everybody waiting. */
X.slip = async (x) => { const c = await X.slipPicture(x); X.lastSlip = c; try { window.Android.printImage(b64(c), S.data.settings.printer || '', U.num(S.data.settings.paper) || 80); } catch (e) { console.error(e); D.ui.toast('تعذر الوصول إلى الطابعة.', { bad: true }); } };
window.onPrinted = (ok, why) => { if (!ok) D.ui.toast(why || 'لم تستجب الطابعة. تأكد من تشغيلها ومن وجود الورق.', { bad: true, long: true }); };
/* The slip on the screen first: to print it, or to send it to the customer. */
X.slipSheet = async (x) => {
  const { sheet, btn } = D.ui, c = await X.slipPicture(x), v = slipOf(x), who = v.debt || O.client((x.sale || x).clientId), print = N.canPrint();
  const h = sheet({ title: 'إيصال للعميل', cls: 'slipw', render: () => '<div class="slipv"><img src="' + c.toDataURL('image/png') + '" alt="الإيصال" width="' + Math.round(c.width / 2) + '" height="' + Math.round(c.height / 2) + '"></div>', foot: () => '<div class="' + (print ? 'three' : 'two') + '">' + (print ? btn('طباعة', 'slip-print', { cls: 'ink', ic: 'print' }) : '') + btn('واتساب', 'slip-wa', { cls: print ? 'tint k-green' : 'ink k-green', ic: 'chat' }) + btn('إرسال صورة', 'slip-pic', { ic: 'share' }) + '</div>' });
  h.slip = { x, c, who, v };
};
X.init = () => {
  const top = () => D.ui.sheets[D.ui.sheets.length - 1].slip; D.ui.on({
    'slip-print': () => { const t = top(); D.ui.closeSheets(); X.slip(t.x); }, 'slip-wa': () => { const t = top(); N.whatsapp(t.who ? t.who.whatsappNumber || t.who.phone : '', D.parts.slipText(t.v)); },
    'slip-pic': () => { const t = top(), raw = atob(b64(t.c)); N.shareBytes(enc(raw), N.cleanName('إيصال ' + (t.v.who || '') + ' ' + U.dayKey(t.v.at)) + '.png', 'image/png'); }
  }); D.ui.form({ statement: (v) => D.ui.sheets[D.ui.sheets.length - 1].go(v) }); D.ui.on({ 'stmt-range': (d) => { const h = D.ui.sheets[D.ui.sheets.length - 1]; for (const k of ['SYP', 'TRY']) { const i = D.ui.$('[name=' + k + ']', h.el); if (i) h.s.rate[k] = i.value; } h.s.range = d.v; h.update(); } }); };
})();
