/* Daftar 2.0 — what was bought and paid in each period, added up from the ledger itself. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, L = D.ledger;
const T = (D.periods = {});
const zero = () => ({ TRY: 0, USD: 0 });
/* Totals of purchases and counted payments inside each slot. Slots: [{from, to, …}] in time order. */
T.fill = (slots) => {
  const out = slots.map((s) => ({ ...s, buy: zero(), pay: zero(), b: 0, p: 0, nb: 0, np: 0, rows: [] })), a = out[0]?.from, z = out[out.length - 1]?.to;
  for (const e of L.counted()) {
    if (e.type === 'opening') continue; const t = L.at(e); if (t < a || t >= z) continue;
    let lo = 0, hi = out.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (out[m].from <= t) lo = m; else hi = m - 1; }
    const s = out[lo], pay = e.type === 'payment', c = e.originalCurrency, usd = Math.max(0, U.num(e.usdAmount));
    if (pay) { s.p += usd; s.np++; } else { s.b += usd; s.nb++; }
    if (c in s.buy) { const k = pay ? s.pay : s.buy; k[c] = U.round2(k[c] + U.num(e.originalAmount)); }
    s.rows.push(e);
  }
  return out;
};
T.today = () => { const n = new Date(); return T.fill([{ from: +new Date(n.getFullYear(), n.getMonth(), n.getDate()), to: +new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) }])[0]; };
T.sum = (rows) => rows.reduce((t, s) => { for (const c of U.CURS) { t.buy[c] = U.round2(t.buy[c] + s.buy[c]); t.pay[c] = U.round2(t.pay[c] + s.pay[c]); } t.b += s.b; t.p += s.p; t.nb += s.nb; t.np += s.np; return t; }, { buy: zero(), pay: zero(), b: 0, p: 0, nb: 0, np: 0 });
/* Columns are measured for the screen they are shown on. */
window.addEventListener('resize', U.debounce(() => { D.state.rev++; D.ui.refresh(); }, 160));
})();
