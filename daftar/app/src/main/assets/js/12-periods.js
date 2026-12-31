/* Daftar 2.0 — what was bought and paid in each period, added up from the ledger itself. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, L = D.ledger;
const T = (D.periods = {});
const zero = L.blank;
/* Totals of purchases and counted payments inside each slot. Slots: [{from, to, …}] in time order. */
T.fill = (slots) => {
  const out = slots.map((s) => ({ ...s, buy: zero(), pay: zero(), b: 0, p: 0, nb: 0, np: 0, rows: [] })), a = out[0]?.from, z = out[out.length - 1]?.to;
  for (const e of L.counted()) {
    if (e.type === 'opening') continue; const t = L.at(e); if (t < a || t >= z) continue;
    let lo = 0, hi = out.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (out[m].from <= t) lo = m; else hi = m - 1; }
    const s = out[lo], pay = e.type === 'payment', c = e.originalCurrency, usd = Math.max(0, U.num(e.usdAmount));
    if (pay) { s.p += usd; s.np++; } else { s.b += usd; s.nb++; }
    if (c in s.buy) { const k = pay ? s.pay : s.buy, [m, v] = L.sum1(c, e.originalAmount, usd); k[m] = U.round2(k[m] + v); }
    s.rows.push(e);
  }
  return out;
};
/* The counted rows of each day, worked out once and kept until the book changes. */
let byDay = null, byDayRev = -1;
T.byDay = () => { if (byDayRev !== D.state.rev || !byDay) { byDayRev = D.state.rev; byDay = new Map(); for (const e of L.counted()) { if (e.type === 'opening') continue; const k = U.entryDay(e), a = byDay.get(k); if (a) a.push(e); else byDay.set(k, [e]); } } return byDay; };
/* The same slots with the day book on top: cash sales (c, in dollars), what was earned on them, and which goods went. */
const usdOf = (v, cur, r) => { const k = cur === 'USD' ? 1 : U.num(cur === 'SYP' ? r?.syp : r?.try) || D.state.rate(cur); return k > 0 ? U.num(v) / k : 0; };
T.book = (slots) => {
  const out = T.fill(slots), a = out[0]?.from, z = out[out.length - 1]?.to, S = D.state, goods = new Map(); for (const s of out) Object.assign(s, { sale: zero(), taken: zero(), c: 0, ns: 0, gain: 0, known: 0, worth: 0, list: [] });
  const at = (t) => { let lo = 0, hi = out.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (out[m].from <= t) lo = m; else hi = m - 1; } return out[lo]; };
  /* What one piece costs the shop: as written on the sale, or as the product says today. */
  const item = (s, id, name, qty, price, cur, cost, costCur, r) => {
    const p = id && D.ops.product(id), w = usdOf(price * qty, cur, r); s.worth += w; const k = U.num(cost) > 0 ? [cost, costCur || cur] : p && U.num(p.cost) > 0 ? [p.cost, p.costCur || p.currency] : null; if (k) { s.known += w; s.gain += w - usdOf(k[0] * qty, k[1], r); }
    if (id) { let g = goods.get(id); if (!g) goods.set(id, (g = { id, name: p?.name || name, cat: p?.cat || '', qty: 0, usd: 0, sum: zero() })); g.qty = U.round2(g.qty + qty); g.usd += w; if (cur in g.sum) { const [m, v] = L.sum1(cur, price * qty, w); g.sum[m] = U.round2(g.sum[m] + v); } }
  };
  if (a !== undefined) for (const [, d] of D.journal.span(U.dayKey(new Date(a)), U.dayKey(new Date(z - 1)))) for (const x of d.sales) {
    if (x.void) continue; const t = Date.parse(x.at); if (t < a || t >= z) continue; const s = at(t), w = usdOf(x.amount, x.cur, x.rate), [m, v] = L.sum1(x.cur, x.amount, w); s.sale[m] = U.round2(s.sale[m] + v); s.c += w; s.ns++; s.list.push(x);
    const was = s.worth; for (const i of x.items) item(s, i.id, i.name, i.qty, i.price, i.cur, i.cost, i.costCur, x.rate); s.gain += w - (s.worth - was); /* what was rounded off or added */
  }
  for (const v of S.data.invoices) { if (v.status === 'void') continue; const t = Date.parse(v.createdAt); if (!(t >= a && t < z)) continue; const s = at(t); for (const i of v.items) item(s, i.productId, i.name, U.num(i.qty), U.num(i.unitPrice), i.currency, i.cost, i.costCur); }
  for (const s of out) for (const c of U.CURS) s.taken[c] = U.round2(s.sale[c] + s.pay[c]);
  out.goods = [...goods.values()].sort((x, y) => y.usd - x.usd); return out;
};
T.total = (rows) => { const t = { ...T.sum(rows), sale: zero(), taken: zero(), c: 0, ns: 0, gain: 0, known: 0, worth: 0 }; for (const s of rows) { for (const c of U.CURS) { t.sale[c] = U.round2(t.sale[c] + s.sale[c]); t.taken[c] = U.round2(t.taken[c] + s.taken[c]); } for (const k of ['c', 'ns', 'gain', 'known', 'worth']) t[k] += s[k]; } return t; };
/* The last n days, today last. */
T.last = (n) => { const d = new Date(), out = []; for (let i = n - 1; i >= 0; i--) { const a = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i); out.push({ from: +a, to: +new Date(d.getFullYear(), d.getMonth(), d.getDate() - i + 1), label: i ? String(a.getDate()) : 'اليوم', full: U.dayName(a) }); } return out; };
T.today = () => { const n = new Date(); return T.fill([{ from: +new Date(n.getFullYear(), n.getMonth(), n.getDate()), to: +new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) }])[0]; };
T.sum = (rows) => rows.reduce((t, s) => { for (const c of U.CURS) { t.buy[c] = U.round2(t.buy[c] + s.buy[c]); t.pay[c] = U.round2(t.pay[c] + s.pay[c]); } t.b += s.b; t.p += s.p; t.nb += s.nb; t.np += s.np; return t; }, { buy: zero(), pay: zero(), b: 0, p: 0, nb: 0, np: 0 });
/* Columns are measured for the screen they are shown on. */
window.addEventListener('resize', U.debounce(() => { D.state.rev++; D.ui.refresh(); }, 160));
})();
