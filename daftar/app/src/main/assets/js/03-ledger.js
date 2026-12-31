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
const blank = () => ({ SYP: 0, USD: 0, TRY: 0 });
const each = (f) => { const o = {}; for (const c of U.CURS) o[c] = f(c); return o; };
/* A Turkish balance turned into dollars is written as two rows with one key: what left, and what came in its place. No money was paid or bought. */
const FX = 'fx196:', isFx = (e) => String(e?.syncKey || '').startsWith(FX), fxKey = (e) => e.syncKey.slice(0, e.syncKey.lastIndexOf(':'));

/* Replays rows. swap: {id, amount, currency} tests an edit; skip tests a delete. Amounts inside are whole cents. */
function replay(rows, opts) {
  const o = opts || {}, due = blank(), buy = blank(), paid = blank(), rejected = blank(), open = each(() => []);
  const lines = [], invalid = [], pending = [], born = new Map(); let n = 0;
  for (const e of rows) {
    if (o.skip && o.skip.has(e.id)) continue;
    const s = o.swap && o.swap.id === e.id ? o.swap : null;
    const cur = s ? s.currency : e.originalCurrency, amt = U.cents(s ? s.amount : e.originalAmount);
    if (!(cur in due) || e.archived) { if (!o.test) lines.push({ e, status: 'archive', cur }); continue; }
    let status = 'ok'; const fx = isFx(e);
    /* Dollars that came from a Turkish balance are as old as the debt they stand for. */
    if (fx && !born.has(fxKey(e))) born.set(fxKey(e), open.TRY[0]?.since || at(e));
    if (isDebt(e)) { due[cur] += amt; if (!fx) buy[cur] += amt; open[cur].push({ e, left: amt, since: fx ? born.get(fxKey(e)) : at(e) }); }
    else if (e.type === 'payment') {
      if (e.paymentStatusV195 === 'pending') { status = 'pending'; pending.push(e); }
      else if (e.paymentStatusV195 === 'rejected' || amt <= 0 || amt > due[cur]) { status = 'review'; rejected[cur] += amt; invalid.push({ e, available: due[cur] / 100 }); }
      else {
        due[cur] -= amt; if (!fx) paid[cur] += amt; let left = amt;
        for (const q of open[cur]) { if (!left) break; const take = Math.min(left, q.left); q.left -= take; left -= take; }
        if (open[cur].length && !open[cur][0].left) open[cur] = open[cur].filter((q) => q.left > 0);
      }
    }
    n++;
    if (!o.test) lines.push({ e, status, cur, amt, after: due[cur] / 100 });
  }
  const out = (b) => each((c) => b[c] / 100);
  return { due: out(due), buy: out(buy), paid: out(paid), rejected: out(rejected), invalid, pending, lines, count: n, open: each((c) => open[c].filter((q) => q.left > 0)) };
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
function totals() { const t = blank(); for (const c of S.data.clients) { const d = of(c.id).due; for (const k of U.CURS) t[k] += U.cents(d[k]); } return each((c) => t[c] / 100); }
const owes = (d) => U.CURS.some((c) => d[c] > 0);
/* A balance as the pages show it: pounds and dollars. Liras from before stand apart, until they are turned into dollars on the customer's page. */
const live = (d) => ({ SYP: d.SYP || 0, USD: d.USD || 0 });
/* Everything written on a customer and everything he paid, in pounds and dollars. What was turned from liras counts as written in dollars, so
   the one less the other is always what he owes. */
const sides = (l) => ({ paid: live(l.paid), buy: { SYP: U.round2(l.due.SYP + l.paid.SYP), USD: U.round2(l.due.USD + l.paid.USD) } });
/* An amount of a past day for sums and reports: liras count as the dollars they were worth when they were written. */
const sum1 = (cur, amount, usd) => (cur !== 'TRY' ? [cur, U.num(amount)] : ['USD', U.round2(U.num(usd) || (S.rate('TRY') > 0 ? U.num(amount) / S.rate('TRY') : 0))]);
/* Everything in dollars at today's rates. A currency without a rate is left out. */
const toUsd = (b) => U.round2(U.CURS.reduce((t, c) => t + (b[c] && S.rate(c) > 0 ? b[c] / S.rate(c) : 0), 0));

/* Debt limit and age, the two warnings each customer can have. */
function flags(c) {
  const l = of(c.id), usd = toUsd(l.due), first = Math.min(...U.CURS.map((k) => l.open[k].reduce((m, q) => Math.min(m, q.since), Infinity)));
  const days = first < Infinity ? U.daysBetween(new Date(first), new Date()) : 0, limit = U.num(c.debtLimit), max = U.num(c.maxDays) || 30;
  const has = owes(l.due);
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
/* Payments that count, and all purchases: the base for statistics and the payment log. A conversion is neither. */
function counted() {
  const bad = new Set(); for (const c of S.data.clients) { const l = of(c.id); for (const x of l.invalid) bad.add(x.e.id); for (const e of l.pending) bad.add(e.id); }
  return S.data.entries.filter((e) => !bad.has(e.id) && !isFx(e) && !e.archived);
}
const describe = (e) => (isFx(e) ? 'تحويل رصيد تركي إلى دولار' : e.description) || (e.type === 'payment' ? 'دفعة' : e.type === 'opening' ? 'رصيد افتتاحي' : 'شراء');
/* What a new purchase opens on: the pound, unless this shop writes mostly in dollars. */
let mainCur = null;
function mainCurrency() {
  if (mainCur) return mainCur; const a = S.data.entries.slice(-300), n = blank(); for (const e of a) if (e.originalCurrency in n) n[e.originalCurrency]++;
  return (mainCur = n.USD > a.length / 2 ? 'USD' : 'SYP');
}

D.ledger = { compare, replay, rows, of, changed: (id) => { mainCur = null; changed(id); }, totals, toUsd, owes, live, sides, sum1, isFx, fxKey, FX, blank, flags, lastAt, breaksPayments, compat, counted, describe, isDebt, mainCurrency, at };
})();
