/* Daftar 2.0 — the one place that turns ledger rows into balances.
   Rules (same as the server): each currency stands alone, rows replay in time order, a payment above the debt
   at its moment is not counted and waits for review, and a payment without a server receipt is not counted yet. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state;
const isDebt = (e) => e.type === 'purchase' || e.type === 'opening';
const at = (e) => { const t = Date.parse(e.createdAt || e.date || 0); return Number.isFinite(t) ? t : 0; };
const key = (e) => String(e.syncKey || e.cloudId || e.remoteId || e.id || '');
function compare(a, b) {
  return at(a) - at(b) || (a.type === 'payment') - (b.type === 'payment') || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}
const blank = () => ({ TRY: 0, USD: 0 });

/* Replays rows. swap: {id, amount, currency} tests an edit; skip tests a delete. Amounts inside are whole cents. */
function replay(rows, opts) {
  const o = opts || {}, due = blank(), buy = blank(), paid = blank(), rejected = blank(), open = { TRY: [], USD: [] };
  const lines = [], invalid = [], pending = []; let n = 0;
  for (const e of rows) {
    if (o.skip && o.skip.has(e.id)) continue;
    const s = o.swap && o.swap.id === e.id ? o.swap : null;
    const cur = s ? s.currency : e.originalCurrency, amt = U.cents(s ? s.amount : e.originalAmount);
    if (!(cur in due)) { if (!o.test) lines.push({ e, status: 'archive', cur }); continue; }
    let status = 'ok';
    if (isDebt(e)) { due[cur] += amt; buy[cur] += amt; open[cur].push({ e, left: amt }); }
    else if (e.type === 'payment') {
      if (e.paymentStatusV195 === 'pending') { status = 'pending'; pending.push(e); }
      else if (e.paymentStatusV195 === 'rejected' || amt <= 0 || amt > due[cur]) { status = 'review'; rejected[cur] += amt; invalid.push({ e, available: due[cur] / 100 }); }
      else {
        due[cur] -= amt; paid[cur] += amt; let left = amt;
        for (const q of open[cur]) { if (!left) break; const take = Math.min(left, q.left); q.left -= take; left -= take; }
        if (open[cur].length && !open[cur][0].left) open[cur] = open[cur].filter((q) => q.left > 0);
      }
    }
    n++;
    if (!o.test) lines.push({ e, status, cur, amt, after: due[cur] / 100 });
  }
  const out = (b) => ({ TRY: b.TRY / 100, USD: b.USD / 100 });
  return { due: out(due), buy: out(buy), paid: out(paid), rejected: out(rejected), invalid, pending, lines, count: n, open: { TRY: open.TRY.filter((q) => q.left > 0), USD: open.USD.filter((q) => q.left > 0) } };
}

/* One pass over all rows, then one cached replay per customer. */
let groups = null; const cache = new Map();
function byClient() {
  if (!groups) { groups = new Map(); for (const e of S.data.entries) { let a = groups.get(e.clientId); if (!a) groups.set(e.clientId, (a = [])); a.push(e); } for (const a of groups.values()) sortRows(a); }
  return groups;
}
function sortRows(a) { for (let i = 1; i < a.length; i++) if (compare(a[i - 1], a[i]) > 0) { a.sort(compare); return; } }
function rows(id) { return byClient().get(id) || []; }
function of(id) { let c = cache.get(id); if (!c) cache.set(id, (c = replay(rows(id)))); return c; }
/* Call after every change to entries. With an id only that customer is recomputed. */
function changed(id) {
  if (!id) { groups = null; cache.clear(); return; }
  cache.delete(id);
  if (groups) { const a = S.data.entries.filter((e) => e.clientId === id).sort(compare); if (a.length) groups.set(id, a); else groups.delete(id); }
}
function totals() { const t = blank(); for (const c of S.data.clients) { const d = of(c.id).due; t.TRY += U.cents(d.TRY); t.USD += U.cents(d.USD); } return { TRY: t.TRY / 100, USD: t.USD / 100 }; }
const toUsd = (b) => { const r = S.rate(); return U.round2(b.USD + (r > 0 ? b.TRY / r : 0)); };

/* Debt limit and age, the two warnings each customer can have. */
function flags(c) {
  const l = of(c.id), usd = toUsd(l.due), first = [l.open.TRY[0], l.open.USD[0]].filter(Boolean).map((q) => at(q.e)).sort((a, b) => a - b)[0];
  const days = first ? U.daysBetween(new Date(first), new Date()) : 0, limit = U.num(c.debtLimit), max = U.num(c.maxDays) || 30;
  const has = l.due.TRY > 0 || l.due.USD > 0;
  return { usd, days, limit, over: has && limit > 0 && usd > limit, late: has && days > max };
}
const lastAt = (id) => { const r = rows(id); return r.length ? at(r[r.length - 1]) : 0; };

/* Would this edit or delete leave an already accepted payment without debt under it? The server refuses that too. */
function breaksPayments(clientId, opts) {
  const before = new Set(of(clientId).invalid.map((x) => x.e.id));
  return replay(rows(clientId), { ...opts, test: true }).invalid.some((x) => !before.has(x.e.id));
}
/* Fields that version 1.x devices and the server columns still read. */
function compat(clientId) {
  const l = of(clientId), left = new Map();
  for (const cur of U.CURS) for (const q of l.open[cur]) left.set(q.e.id, q.left);
  for (const e of rows(clientId)) {
    if (!isDebt(e)) { if (e.type === 'payment') { e.paidUsd = U.num(e.usdAmount); e.remainingUsd = 0; } continue; }
    const amt = U.cents(e.originalAmount), k = amt > 0 ? (left.get(e.id) || 0) / amt : 0;
    e.remainingUsd = U.round2(U.num(e.usdAmount) * k); e.paidUsd = U.round2(U.num(e.usdAmount) - e.remainingUsd);
  }
}
/* Payments that count, and all purchases: the base for statistics and the payment log. */
function counted() {
  const bad = new Set(); for (const c of S.data.clients) { const l = of(c.id); for (const x of l.invalid) bad.add(x.e.id); for (const e of l.pending) bad.add(e.id); }
  return S.data.entries.filter((e) => !bad.has(e.id));
}
const describe = (e) => e.description || (e.type === 'payment' ? 'دفعة' : e.type === 'opening' ? 'رصيد افتتاحي' : 'شراء');
/* The currency this shop uses most, so new purchases open on it. */
let mainCur = null;
function mainCurrency() { if (mainCur) return mainCur; const a = S.data.entries.slice(-300); let t = 0; for (const e of a) if (e.originalCurrency === 'USD') t++; mainCur = a.length && t > a.length / 2 ? 'USD' : 'TRY'; return mainCur; }

D.ledger = { compare, replay, rows, of, changed: (id) => { mainCur = null; changed(id); }, totals, toUsd, flags, lastAt, breaksPayments, compat, counted, describe, isDebt, mainCurrency, at };
})();
