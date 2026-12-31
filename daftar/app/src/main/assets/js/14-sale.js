/* Daftar 2.1 — selling: the basket, money taken at once or written on a person, goods in and counted, and the cash box.
   No drawing here. Screens call these; each answers {ok:true,…} or {ok:false,error}. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, J = D.journal;
const no = (error, x) => ({ ok: false, error, ...(x || {}) }), who = () => S.currentAccount()?.name || '';
const LOST = 'تعذر الحفظ على هذا الجهاز، ولم تُسجّل العملية.';

/* ---- barcodes: found in one step however many goods there are ----
   A code is kept without its leading zeros as well, because a camera and a hand scanner may read the same label with one zero more or less. */
let codes = new Map(), codesRev = -1;
const plain = (c) => (/^\d{6,}$/.test(c) ? c.replace(/^0+/, '') : c.toUpperCase());
const byCode = (code) => {
  const c = U.latin(code).trim(); if (!c) return null;
  if (codesRev !== S.data.products.length + ':' + D.goods.rev) { codes = new Map(); codesRev = S.data.products.length + ':' + D.goods.rev; for (const p of S.data.products) if (p.active !== false) for (const x of [p.barcode, ...(p.codes || [])]) { const t = String(x || '').trim(); if (t) codes.set(plain(t), p); } }
  return codes.get(plain(c)) || null;
};

/* ---- goods ---- */
const G = (D.goods = { rev: 0 });
/* Names folded for searching once, not at every letter typed. */
const seen = new WeakMap(), hay = (p) => { const k = p.name + '|' + p.barcode + '|' + (p.cat || ''); let h = seen.get(p); if (!h || h.k !== k) { h = { k, v: U.fold(p.name) + ' ' + String(p.barcode || '').toLowerCase() + ' ' + U.fold(p.cat || '') }; seen.set(p, h); } return h.v; };
const coll = new Intl.Collator('ar'); let shelf = null, shelfRev = '';
/* What is sold here, by name. */
G.all = () => { const r = S.data.products.length + ':' + G.rev; if (!shelf || shelfRev !== r) { shelfRev = r; shelf = S.data.products.filter((p) => p.active !== false).sort((a, b) => coll.compare(a.name, b.name)); } return shelf; };
G.search = (q, a) => { const w = U.fold(q).split(' ').filter(Boolean); return w.length ? (a || G.all()).filter((p) => { const h = hay(p); return w.every((x) => h.includes(x)); }) : a || G.all(); };
G.byCode = byCode; G.changed = () => { G.rev++; };
G.left = (p) => (p.track ? J.left(p.id) : null);
/* '' fine, 'low' nearly gone, 'out' gone, null when nobody counts it. */
G.state = (p) => { if (!p.track) return null; const n = J.left(p.id); return n <= 0 ? 'out' : n <= U.num(p.min) ? 'low' : ''; };
G.short = () => G.all().filter((p) => G.state(p)); /* low or gone */
let groups = null, groupsOf = null; /* worked out once for every list of goods */
G.cats = () => { const a = G.all(); if (groupsOf !== a) { groupsOf = a; const n = new Map(); for (const p of a) if (p.cat) n.set(p.cat, (n.get(p.cat) || 0) + 1); groups = [...n].sort((a, b) => b[1] - a[1] || coll.compare(a[0], b[0])).map((x) => x[0]); } return groups; };
/* A colour for each group of goods, the same everywhere. */
const TONES = ['amber', 'blue', 'green', 'violet', 'cyan', 'red']; G.tone = (cat) => { if (!cat) return 'slate'; const i = G.cats().indexOf(cat); return TONES[(i < 0 ? 0 : i) % TONES.length]; };
/* The goods sold most in the last weeks come first where goods are picked by hand. */
/* The order stands still while people are selling: a product must not move away under the finger. It is worked out again when more days
   have been read, when goods change, and every quarter of an hour. */
let often = null, oftenRev = '', oftenAt = 0;
G.frequent = (n) => {
  const r = J.known() + ':' + G.rev; if (!often || oftenRev !== r || Date.now() - oftenAt > 9e5) {
    oftenRev = r; oftenAt = Date.now(); const m = new Map(), from = U.dayKey(new Date(Date.now() - 30 * 864e5)), hit = (id) => { if (id) m.set(id, (m.get(id) || 0) + 1); };
    for (const k of J.days()) if (k >= from) for (const s of J.day(k).sales) if (!s.void) for (const i of s.items) hit(i.id);
    for (const v of S.data.invoices) if (v.status !== 'void' && U.dayKey(v.createdAt) >= from) for (const i of v.items) hit(i.productId);
    often = G.all().filter((p) => m.has(p.id)).sort((a, b) => m.get(b.id) - m.get(a.id));
  }
  return often.length >= Math.min(n, 4) ? often.slice(0, n) : [...often, ...G.all().filter((p) => !often.includes(p))].slice(0, n);
};
const move = (p, q, k, x) => ['moves', { id: U.uid('MOV'), rid: U.uuid(), at: O.stampNow(), by: who(), p: p.id, q: U.round2(q), k, ...(x || {}) }];
/* New goods: [{id, qty, cost, cur}]. The last price paid stays on the product, and from here on it is counted. */
G.receive = (lines, o) => {
  o = o || {}; if (!S.can('purchase')) return no('حسابك لا يسمح باستلام البضاعة.'); const a = lines.map((x) => ({ ...x, p: O.product(x.id), qty: U.round2(x.qty) })).filter((x) => x.p && x.qty > 0); if (!a.length) return no('أضف صنفًا واحدًا على الأقل.');
  const ref = U.uid('IN'), total = L.blank(); for (const x of a) if (U.num(x.cost) > 0) total[x.cur] = U.round2(total[x.cur] + U.num(x.cost) * x.qty);
  const rows = a.map((x) => move(x.p, x.qty, 'in', { ref, ...(o.note ? { note: o.note } : {}), ...(U.num(x.cost) > 0 ? { cost: U.round2(x.cost), cur: x.cur } : {}) }));
  if (o.paid) for (const c of U.CURS) if (total[c] > 0) rows.push(['cash', { id: U.uid('BOX'), rid: U.uuid(), at: O.stampNow(), by: who(), k: 'out', cur: c, amount: total[c], note: 'بضاعة' + (o.note ? ' من ' + o.note : ''), ref }]);
  if (!J.add(rows)) return no(LOST);
  for (const x of a) { let ch = !x.p.track; x.p.track = true; if (U.num(x.cost) > 0 && (x.p.cost !== U.round2(x.cost) || x.p.costCur !== x.cur)) { x.p.cost = U.round2(x.cost); x.p.costCur = x.cur; ch = true; } if (ch) O.mark(x.p); }
  G.changed(); O.done('استلام بضاعة', U.count(a.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا') + (o.note ? ' — ' + o.note : ''), 'goods-in'); return { ok: true, ref, total, n: a.length };
};
/* The number that really stands on the shelf. */
G.count = (id, n) => {
  if (!S.can('purchase')) return no('حسابك لا يسمح بتعديل الكميات.'); const p = O.product(id), v = U.round2(n); if (!p) return no('الصنف غير موجود.'); if (!(v >= 0)) return no('اكتب العدد الموجود.');
  const was = p.track ? J.left(id) : 0, d = U.round2(v - was); if (!p.track || d) { if (!J.add([move(p, U.round2(v - J.left(id)), 'count', { to: v })])) return no(LOST); }
  if (!p.track) { p.track = true; O.mark(p); } G.changed(); O.done('جرد صنف', p.name + ': ' + U.qty(was) + ' ← ' + U.qty(v), 'goods-count'); return { ok: true, was, now: v };
};
G.uncount = (id) => { const p = O.product(id); if (!p) return no('الصنف غير موجود.'); p.track = false; O.mark(p); G.changed(); O.done('إيقاف عدّ صنف', p.name, 'product-edit'); return { ok: true }; };
/* What happened to one product lately, newest first. */
G.history = (id, days) => {
  const from = U.dayKey(new Date(Date.now() - (days || 45) * 864e5)), out = [];
  for (const [, d] of J.span(from, '9999')) { for (const r of d.moves) if (r.p === id && r.q) out.push({ at: r.at, by: r.by, k: r.k, q: r.q, note: r.note || '', to: r.to, ref: r.ref }); for (const s of d.sales) if (!s.void) for (const i of s.items) if (i.id === id) out.push({ at: s.at, by: s.by, k: 'cash', q: -i.qty, note: s.person || s.note || '', ref: s.id }); }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
};
/* What the shelf is worth at what was paid for it. */
G.worth = () => { const t = L.blank(); let n = 0; for (const p of G.all()) { const q = G.left(p); if (q > 0) { n++; const c = U.num(p.cost) > 0 ? [p.costCur || p.currency, p.cost] : [p.currency, p.price]; if (c[0] in t) { const [m, v] = L.sum1(c[0], U.num(c[1]) * q); t[m] += U.cents(v); } } } for (const c in t) t[c] /= 100; return { total: t, n }; };

/* ---- the basket ---- */
const B = (D.sale = { rev: 0 });
const fresh = () => ({ id: U.uid('CRT'), items: [], note: '', clientId: '', cur: '', paid: null, opKey: 'sale:' + U.uuid(), at: U.nowIso() });
let book = null; /* { now: basket, held: [baskets] } */
const load = () => { if (!book) { const b = J.read('basket'); book = b && b.now && Array.isArray(b.now.items) ? { now: { ...fresh(), ...b.now }, held: Array.isArray(b.held) ? b.held : [] } : { now: fresh(), held: [] }; } return book; };
let timer = 0; const kept = () => { B.rev++; clearTimeout(timer); timer = setTimeout(() => J.keep('basket', book), 220); };
B.reload = () => { book = null; }; B.flush = () => { if (book) { clearTimeout(timer); J.keep('basket', book); } };
document.addEventListener('visibilitychange', () => { if (document.hidden) B.flush(); });
B.now = () => load().now; B.held = () => load().held;
/* What the basket comes to in each currency its goods are priced in. */
B.sum = (c) => { const t = L.blank(); for (const i of (c || B.now()).items) if (i.cur in t) t[i.cur] += U.cents(U.num(i.price) * U.num(i.qty)); for (const k in t) t[k] /= 100; return t; };
B.pieces = (c) => (c || B.now()).items.reduce((n, i) => n + (Number.isInteger(i.qty) ? i.qty : 1), 0);
const live = (c) => { c.paid = null; kept(); };
B.add = (p, n) => { const c = B.now(), v = S.past(p.price, p.currency) || { amount: U.num(p.price), cur: p.currency }, x = c.items.find((i) => i.id === p.id && i.price === v.amount); if (x) x.qty = U.round2(x.qty + (n || 1)); else c.items.unshift({ k: U.uid('IT'), id: p.id, name: p.name, barcode: p.barcode || '', price: v.amount, cur: v.cur, qty: n || 1 }); live(c); return x || c.items[0]; };
/* An amount without a product: bread, a loose kilo, anything that has no label. */
B.free = (amount, cur, name) => { const a = U.round2(amount); if (!(a > 0)) return null; const c = B.now(), i = { k: U.uid('IT'), id: '', name: String(name || '').trim() || 'مبلغ', barcode: '', price: a, cur, qty: 1 }; c.items.unshift(i); live(c); return i; };
B.item = (k) => B.now().items.find((i) => i.k === k) || null;
B.set = (k, v) => { const i = B.item(k); if (!i) return; if (v.qty !== undefined) i.qty = U.round2(v.qty); if (v.price !== undefined) i.price = U.round2(v.price); if (v.name !== undefined) i.name = v.name; live(B.now()); };
B.drop = (k) => { const a = B.now().items, at = a.findIndex((i) => i.k === k); if (at < 0) return null; const [x] = a.splice(at, 1); live(B.now()); return () => { B.now().items.splice(Math.min(at, B.now().items.length), 0, x); live(B.now()); }; };
B.note = (v) => { B.now().note = v; kept(); }; B.person = (id) => { B.now().clientId = id || ''; kept(); }; B.money = (cur) => { const c = B.now(); c.cur = cur; c.paid = null; if (S.data.settings.takeIn !== cur) { S.data.settings.takeIn = cur; S.touch(); } kept(); }; B.pay = (v) => { B.now().paid = v === null || v === '' ? null : U.round2(v); kept(); };
B.clear = () => { const was = load().now; book.now = fresh(); kept(); return () => { book.now = was; kept(); }; };
B.hold = () => { const b = load(); if (!b.now.items.length) return false; b.held.unshift(b.now); b.now = fresh(); kept(); return true; };
B.resume = (id) => { const b = load(), i = b.held.findIndex((x) => x.id === id); if (i < 0) return; const [x] = b.held.splice(i, 1); if (b.now.items.length) b.held.unshift(b.now); b.now = x; kept(); };
B.dropHeld = (id) => { const b = load(), i = b.held.findIndex((x) => x.id === id); if (i < 0) return null; const [x] = b.held.splice(i, 1); kept(); return () => { b.held.splice(i, 0, x); kept(); }; };

/* Which money the shop takes for it: what was chosen now, else the only currency there is. Goods priced in dollars are paid the way they were paid last time. */
B.cur = (c) => { c = c || B.now(); if (c.cur) return c.cur; const t = B.sum(c), a = U.CURS.filter((k) => t[k] > 0), last = S.data.settings.takeIn; if (a.length === 1 && a[0] !== 'USD') return a[0]; if (!a.length) return 'SYP'; return last && S.hasRate(last) && S.hasRate('SYP') ? last : a.length === 1 ? a[0] : S.hasRate('SYP') ? 'SYP' : a[0]; };
/* The whole basket in one currency at today's rate. Pounds are rounded to whole ones, or to fifties where the old pound is still written. Null without a rate. */
B.due = (c, cur) => {
  c = c || B.now(); cur = cur || B.cur(c); const t = B.sum(c); let v = t[cur]; for (const k of U.CURS) if (k !== cur && t[k] > 0) { const x = S.convert(t[k], k); if (!x || !(x[cur.toLowerCase()] > 0)) return null; v += x[cur.toLowerCase()]; }
  const mixed = U.CURS.some((k) => k !== cur && t[k] > 0); return cur === 'SYP' && mixed ? (S.rate('SYP') >= 1000 ? Math.round(v / 50) * 50 : Math.round(v)) : U.round2(v);
};
B.total = (c) => { c = c || B.now(); return c.paid !== null && c.paid !== undefined ? c.paid : B.due(c); };
const line = (i) => { const p = i.id ? O.product(i.id) : null; return { id: i.id || '', name: i.name, barcode: i.barcode || '', price: U.num(i.price), cur: i.cur, qty: U.num(i.qty), ...(p && U.num(p.cost) > 0 ? { cost: U.num(p.cost), costCur: p.costCur || p.currency } : {}), ...(p?.track ? { t: 1 } : {}) }; };
const lastNo = () => { let n = 0; for (const k of J.days().slice(-4)) for (const s of J.day(k).sales) if (s.no > n) n = s.no; return n; };

/* Money taken now. One row, written before this answers; the debt book is not touched. */
const HOLD = 6000; /* while it can still be undone it is not sent to the shared shop */
B.cash = (o) => {
  o = o || {}; const c = B.now(); if (!S.can('purchase')) return no('حسابك لا يسمح بتسجيل البيع.'); if (!c.items.length) return no('أضف صنفًا أو مبلغًا أولًا.');
  const cur = B.cur(c), amount = B.total(c); if (amount === null) return no('سجّل سعر الدولار أولًا.', { needRate: cur === 'USD' ? U.CURS.find((k) => k !== 'USD' && B.sum(c)[k] > 0) : S.hasRate(cur) ? 'SYP' : cur });
  if (!(amount >= 0)) return no('اكتب المبلغ.'); const who1 = O.client(c.clientId);
  const row = { id: U.uid('SAL'), rid: U.uuid(), no: lastNo() + 1, at: O.stampNow(), by: who(), cur, amount, note: String(c.note || '').trim(), person: who1?.name || '', ...(who1 ? { clientId: who1.id } : {}), items: c.items.slice().reverse().map(line), rate: { syp: S.rate('SYP'), try: S.rate('TRY') } };
  if (!J.add([['sales', row]])) return no(LOST); book.now = fresh(); B.flush(); B.rev++; D.sync?.hold(row.id, HOLD); D.native?.snapshot('sale'); D.share?.soon(); return { ok: true, sale: row, basket: c };
};
/* Written on a person. Goods become an invoice, a bare amount a line in his account: the same rows partners on older versions already understand. */
B.debt = (id, auth) => {
  const c = B.now(), who1 = O.client(id || c.clientId); if (!S.can('purchase')) return no('حسابك لا يسمح بالتسجيل على العملاء.'); if (!c.items.length) return no('أضف صنفًا أو مبلغًا أولًا.'); if (!who1) return no('اختر العميل.', { needPerson: true });
  const t = B.sum(c), miss = U.CURS.find((k) => t[k] > 0 && !S.hasRate(k)); if (miss) return no('سجّل سعر الدولار أولًا.', { needRate: miss });
  const was = L.flags(who1), note = String(c.note || '').trim(), said = note && U.fold(note) !== U.fold(who1.name) ? note : '', out = { ok: true, client: who1, total: t, basket: c, entries: [] };
  if (c.items.some((i) => i.id)) {
    const r = O.addInvoice({ clientId: who1.id, note: said, opKey: c.opKey, items: c.items.slice().reverse().map((i) => { const x = line(i); return { productId: i.id || null, barcode: i.barcode, name: i.name, unitPrice: i.price, currency: i.cur, qty: i.qty, ...(x.cost ? { cost: x.cost, costCur: x.costCur } : {}) }; }) }, auth || 'none'); if (!r.ok) return r;
    out.invoice = r.invoice; const rows = c.items.map((i) => [i, i.id && O.product(i.id)]).filter((x) => x[1]?.track).map(([i, p]) => move(p, -i.qty, 'sale', { ref: r.invoice.id, note: who1.name })); if (rows.length) J.add(rows);
    out.entries = S.data.entries.filter((e) => e.invoiceId === r.invoice.id);
  } else {
    const names = [...new Set(c.items.map((i) => i.name).filter((n) => n !== 'مبلغ'))].reverse().slice(0, 4).join('، ');
    for (const cur of U.CURS) if (t[cur] > 0) { const r = O.addPurchase({ clientId: who1.id, amount: t[cur], currency: cur, description: [names, said].filter(Boolean).join('، '), opKey: c.opKey + ':' + cur, auth: auth || 'none' }); if (!r.ok) return r; out.entries.push(r.entry); }
  }
  for (const e of out.entries) D.sync?.hold(e.id, HOLD); if (out.invoice) D.sync?.hold(out.invoice.id, HOLD);
  book.now = fresh(); B.flush(); B.rev++; out.over = L.flags(who1).over && !was.over; after(); return out;
};
/* daybook: nothing in the debt book changed, so only the day book has something to send. */
const after = (daybook) => { S.touch(); D.native?.snapshot('sale'); if (!daybook) D.sync?.schedule(); D.share?.soon(); };
/* Taking back what was recorded seconds ago: the basket returns as it was. */
B.undo = (r) => {
  if (r.sale) { if (D.share?.sent(r.sale) ? !voidRow(r.sale) : !J.remove('sales', r.sale)) return no(LOST); }
  else if (r.invoice) { const x = O.dropInvoice(r.invoice.id); if (!x.ok) return x; }
  else for (const e of r.entries) { const x = O.removePurchase(e.id, { undo: true }); if (!x.ok) return x; }
  const b = load(); if (b.now.items.length) b.held.unshift(b.now); b.now = { ...r.basket, opKey: 'sale:' + U.uuid() }; kept(); after(!!r.sale); return { ok: true };
};
function voidRow(s) {
  const at = O.stampNow(), ok = J.change('sales', s, (x) => { x.void = { at, by: who(), s: J.next() }; x.ch = J.next(); }); if (!ok) return false;
  /* Money given back on another day leaves the box on that day, not on the day of the sale. */
  if (U.dayKey(at) !== U.dayKey(s.at) && s.amount > 0) J.add([['cash', { id: U.uid('BOX'), rid: U.uuid(), at, by: who(), k: 'back', cur: s.cur, amount: s.amount, note: 'إرجاع بيع رقم ' + s.no, ref: s.id }]]); return true;
}
B.void = (id) => { const s = J.find('sales', id); if (!s) return no('عملية البيع غير موجودة.'); if (s.void) return no('أُلغيت من قبل.'); if (!S.can('deletePurchase')) return no('إلغاء البيع متاح لصاحب المحل.'); if (!voidRow(s)) return no(LOST); S.audit('إلغاء بيع', 'رقم ' + s.no + ' — ' + U.moneyText(s.cur, s.amount)); after(true); return { ok: true, sale: s }; };
B.rename = (id, note) => { const s = J.find('sales', id); if (!s) return no('عملية البيع غير موجودة.'); return J.change('sales', s, (x) => { x.note = String(note || '').trim(); x.ch = J.next(); }) ? (after(true), { ok: true }) : no(LOST); };
/* Goods of an invoice that was taken back stand on the shelf again. */
G.returned = (inv) => { const out = new Map(); for (const [, d] of J.span(U.dayKey(inv.createdAt), '9999')) for (const r of d.moves) if (r.ref === inv.id || (inv.remoteId && r.ref === inv.remoteId)) out.set(r.p, (out.get(r.p) || 0) + r.q); const rows = [...out].filter((x) => x[1]).map(([p, q]) => move({ id: p }, -q, 'void', { ref: inv.id })); if (rows.length) J.add(rows); };

/* ---- the cash box ---- */
const X = (D.box = {});
X.put = (k, cur, amount, note) => { const a = U.round2(amount); if (!S.can('payment') && !S.can('purchase')) return no('حسابك لا يسمح بحركة الصندوق.'); if (!(a > 0) && k !== 'open') return no('اكتب المبلغ.'); if (!U.CURS.includes(cur)) return no('اختر العملة.'); const row = { id: U.uid('BOX'), rid: U.uuid(), at: O.stampNow(), by: who(), k, cur, amount: a, note: String(note || '').trim() }; if (!J.add([['cash', row]])) return no(LOST); S.audit({ in: 'إضافة للصندوق', out: 'سحب من الصندوق', open: 'رصيد أول اليوم' }[k] || 'الصندوق', U.moneyText(cur, a) + (row.note ? ' — ' + row.note : '')); after(true); return { ok: true, row }; };
X.drop = (id) => { const r = J.find('cash', id); if (!r) return no('الحركة غير موجودة.'); if (r.ref) return no('هذه الحركة مرتبطة بعملية أخرى.'); if (D.share?.sent(r)) return J.change('cash', r, (x) => { x.void = { at: O.stampNow(), by: who() }; x.ch = J.next(); }) ? (after(true), { ok: true }) : no(LOST); return J.remove('cash', r) ? (after(true), { ok: true, undo: () => { delete r.s; J.add([['cash', r]]); after(true); } }) : no(LOST); };
/* One day in the box: every line of it, newest first, and what is left. */
let kept1 = new Map(), keptRev = -1;
X.day = (k) => {
  if (keptRev !== S.rev) { kept1 = new Map(); keptRev = S.rev; } if (kept1.has(k)) return kept1.get(k);
  const d = J.day(k), t = { open: L.blank(), sales: L.blank(), pays: L.blank(), in: L.blank(), out: L.blank(), debt: L.blank(), net: L.blank(), left: L.blank(), ns: 0, np: 0, nd: 0, no: 0, rows: [] }, add = (b, c, a, usd) => { if (!(c in b)) return; const [m, v] = L.sum1(c, a, usd); b[m] = U.round2(b[m] + v); };
  for (const s of d.sales) { const same = s.void && U.dayKey(s.void.at) === k; if (!same) { add(t.sales, s.cur, s.amount); t.ns++; } t.rows.push({ at: s.at, k: 'sale', s, off: !!same }); }
  for (const r of d.cash) { if (r.void) continue; if (r.k === 'open') { const [m, v] = L.sum1(r.cur, r.amount); t.open[m] = v; t.rows.push({ at: r.at, k: 'open', r }); continue; } if (r.k === 'in') add(t.in, r.cur, r.amount); else { add(t.out, r.cur, r.amount); t.no++; } t.rows.push({ at: r.at, k: r.k, r }); }
  for (const e of D.periods.byDay().get(k) || []) { if (e.type === 'payment') { add(t.pays, e.originalCurrency, U.num(e.originalAmount), e.usdAmount); t.np++; t.rows.push({ at: e.createdAt, k: 'pay', e }); } else if (e.reversalOf) { add(t.out, e.originalCurrency, U.num(e.originalAmount), e.usdAmount); t.rows.push({ at: e.createdAt, k: 'undo', e }); } else { add(t.debt, e.originalCurrency, U.num(e.originalAmount), e.usdAmount); t.nd++; } }
  for (const c of U.CURS) { t.net[c] = U.round2(t.sales[c] + t.pays[c] + t.in[c] - t.out[c]); t.left[c] = U.round2(t.open[c] + t.net[c]); }
  t.rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)); kept1.set(k, t); return t;
};
/* Taken in: cash sales and what customers paid. */
X.taken = (t) => { const o = L.blank(); for (const c of U.CURS) o[c] = U.round2(t.sales[c] + t.pays[c]); return o; };
/* Everything sold in a day, both ways, newest first: cash sales, invoices, and amounts written on people. */
X.sold = (k) => {
  const out = []; for (const s of J.day(k).sales) out.push({ at: s.at, k: 'cash', id: s.id, s, off: !!s.void });
  const inv = new Set(); for (const e of D.periods.byDay().get(k) || []) { if (e.type === 'payment' || e.reversalOf) continue; const v = e.invoiceId && O.invoice(e.invoiceId); if (v) { if (inv.has(v.id)) continue; inv.add(v.id); out.push({ at: e.createdAt, k: 'invoice', id: v.id, v }); } else out.push({ at: e.createdAt, k: 'debt', id: e.id, e }); }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
};
})();
