/* The Syrian pound as a currency of the book, and an old Turkish balance turned into dollars. */
const { start, appState, wait } = require('./harness.cjs');
const OLD = process.env.OLD_ASSETS || '';
let pass = 0, fail = 0; const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? '✓ ' : '✗ ') + name + (cond ? '' : '   ' + JSON.stringify(info)?.slice(0, 700))); };
const RATES = { usdTry: 50, usdSyp: 143, trySyp: 2.86, updatedAt: new Date().toISOString(), source: 'يدوي', manual: true };
async function world(o = {}) {
  const w = await start('core', o.sim); if (o.v196 === false) w.sim.v196 = false;
  const owner = w.sim.addUser('owner@x.y', 'secret1', 'المالك'), partner = w.sim.addUser('partner@x.y', 'secret2', 'الشريك'), store = w.sim.createStore(owner.id, 'متجر التجربة', 'المالك'); w.sim.addMember(store.id, partner.id, 'partner', 'الشريك');
  const cust = (name, x) => w.sim.request(owner.id, 'POST', '/rest/v1/customers', { store_id: store.id, name, due_days: 30, ...x }).data[0];
  const tx = (u, c, amount, x) => { const r = w.sim.request(u.id, 'POST', '/rest/v1/transactions', { store_id: store.id, customer_id: c.id, kind: 'purchase', description: 'شراء', original_currency: 'TRY', original_amount: amount, usd_amount: amount / 50, rate_usd_try: 50, recorded_by: u.id, recorded_by_name: u.name, created_at: new Date(Date.now() - 40 * 864e5).toISOString(), ...x }); if (!r.ok) throw new Error(JSON.stringify(r)); return r.data[0]; };
  const dev = async (u, role, link, x) => { const d = await w.device({ name: role, session: { userId: u.id, email: u.email }, state: { ...appState({ role, name: u.name, userId: u.id, storeId: store.id, link }), rates: { ...RATES, ...o.rates } }, extraBridge: true, ...x }); const real = w.sim.request.bind(w.sim); void real; return d; };
  /* The next call to this function does its work, and its answer never comes back. */
  const lose = (name) => { const real = w.sim.request; let done = false; w.sim.request = function (...a) { const r = real.apply(w.sim, a); if (!done && String(a[2]).includes(name)) { done = true; return { ok: false, error: 'timeout' }; } return r; }; };
  return { ...w, owner, partner, store, cust, tx, lose, O: (x) => dev(owner, 'owner', '', x), P: (x) => dev(partner, 'partner', 'code', x) };
}
const run = (d) => d.page.evaluate(() => Daftar.sync.run({})), ev = (d, f, a) => d.page.evaluate(f, a);
const due = (d) => ev(d, () => { const D = Daftar, c = D.state.data.clients[0]; return { ...D.ledger.of(c.id).due }; });
const quote = (d, rate) => ev(d, (rate) => { const D = Daftar, c = D.state.data.clients[0], q = D.ops.fxQuote(c.id, rate); return { clientId: c.id, ...q, key: crypto.randomUUID(), auth: 'pin' }; }, rate), convert = (d, p) => ev(d, (p) => Daftar.sync.convert(p), p);
const fxRows = (w) => w.sim.t.transactions.filter((t) => /^fx196:/.test(t.source_key) && !t.is_deleted);
(async () => {
  { /* the pound beside the others */
    const w = await world(), c = w.cust('أبو خالد'); w.tx(w.owner, c, 700); const o = await w.O(), p = await w.P(); await run(o); await run(p);
    await ev(o, () => Daftar.ops.addPurchase({ clientId: Daftar.state.data.clients[0].id, amount: 2500, currency: 'SYP', description: 'مونة' })); await run(o); await run(p); const t = w.sim.t.transactions.find((x) => x.original_currency === 'SYP');
    ok('a purchase in pounds reaches the server with its rate', t && t.original_amount === 2500 && t.rate_usd_syp === 143 && Math.abs(t.usd_amount - 17.48) < 0.011, t); let v = await due(p); ok('and the partner sees each currency on its own', v.SYP === 2500 && v.TRY === 700 && v.USD === 0, v);
    let r = await ev(o, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 1000, currency: 'SYP', opKey: 'op:1' })); await run(p); v = await due(p); ok('a payment in pounds is confirmed by the server and seen by the partner', r.ok && v.SYP === 1500 && v.TRY === 700, { r, v });
    r = await ev(p, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 5000, currency: 'SYP', opKey: 'op:2' })); ok('more than the balance in pounds is refused', !r.ok && (await due(p)).SYP === 1500, r);
    r = await ev(p, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 200, currency: 'TRY', opKey: 'op:3' })); await run(o); v = await due(o); ok('a payment in liras still works beside it', r.ok && v.TRY === 500 && v.SYP === 1500, { r, v });
    await ev(o, () => { const e = Daftar.state.data.entries.find((x) => x.originalCurrency === 'SYP' && x.type === 'purchase'); return Daftar.ops.editPurchase(e.id, { amount: 3000, currency: 'SYP', description: 'مونة وزيت' }); }); await run(o); await run(p); ok('an edit in pounds reaches the partner', (await due(p)).SYP === 2000, await due(p));
    const g = await ev(p, () => { const D = Daftar, t = D.ledger.totals(); return { t, usd: D.ledger.toUsd(t), owe: D.ledger.owes(D.ledger.of(D.state.data.clients[0].id).due) }; }); ok('the shop totals and the limit count the pound', g.t.SYP === 2000 && Math.abs(g.usd - (2000 / 143 + 500 / 50)) < 0.02 && g.owe, g);
    await w.stop();
  }
  { /* without a rate for the lira a dollar payment does not wait for one */
    const w = await world({ rates: { usdTry: 0, trySyp: 0 } }), c = w.cust('أبو خالد'); w.tx(w.owner, c, 20, { original_currency: 'USD', usd_amount: 20, rate_usd_try: null }); const o = await w.O(); await run(o);
    const r = await ev(o, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 5, currency: 'USD', opKey: 'op:1' })); ok('dollars are paid without a rate for the lira', r.ok && (await due(o)).USD === 15, r); await w.stop();
  }
  { /* products and invoices in pounds */
    const w = await world(); w.cust('أبو خالد'); const o = await w.O(), p = await w.P(); await run(o); await run(p);
    await ev(o, () => { const D = Daftar; D.ops.addProduct({ name: 'سكر 1 كغ', price: 120, currency: 'SYP', barcode: '111' }); D.ops.addProduct({ name: 'حليب', price: 4.5, currency: 'USD', barcode: '222' }); const line = (x, qty) => ({ productId: x.id, name: x.name, barcode: x.barcode, unitPrice: x.price, currency: x.currency, qty }); D.ops.addInvoice({ clientId: D.state.data.clients[0].id, items: [line(D.state.data.products.find((x) => x.barcode === '111'), 2), line(D.state.data.products.find((x) => x.barcode === '222'), 1)], note: '', opKey: 'invoice:1' }); }); await run(o); await run(p);
    const i = w.sim.t.invoices[0]; ok('an invoice in pounds and dollars reaches the server', i && i.total_syp === 240 && i.total_usd === 4.5 && w.sim.t.products.length === 2 && w.sim.t.invoice_items.some((x) => x.currency === 'SYP' && x.line_total === 240), { i, it: w.sim.t.invoice_items });
    await wait(300); await run(p); const s = await ev(p, () => ({ inv: Daftar.state.data.invoices[0]?.totals, pr: Daftar.state.data.products.map((x) => x.currency).sort().join() })); const v = await due(p); ok('and the partner reads the same', s.inv?.SYP === 240 && s.inv?.USD === 4.5 && s.pr === 'SYP,USD' && v.SYP === 240 && v.USD === 4.5, { s, v }); await w.stop();
  }
  { /* conversion in a shared shop */
    const w = await world(), c = w.cust('أبو خالد'); w.tx(w.owner, c, 700); w.tx(w.partner, c, 300); w.tx(w.owner, c, 12, { original_currency: 'USD', usd_amount: 12, created_at: new Date(Date.now() - 864e5).toISOString() }); const o = await w.O(), p = await w.P(); await run(o); await run(p);
    const sums = (d) => ev(d, () => { const D = Daftar, l = D.ledger.of(D.state.data.clients[0].id); return { n: D.ledger.counted().length, s: JSON.stringify(l.sum || l.totals || null), old: D.ledger.flags ? JSON.stringify(D.ledger.flags(D.state.data.clients[0])) : '' }; }), was = await sums(o), q = await quote(o, 48);
    ok('the quote is the whole balance at the typed rate', q.amount === 1000 && q.usd === 20.83 && q.rate === 48, q); const r = await convert(o, q); await run(p); let a = await due(o), b = await due(p); ok('the lira balance becomes dollars on both phones', r.ok && a.TRY === 0 && a.USD === 32.83 && b.TRY === 0 && b.USD === 32.83, { r, a, b });
    const now = await sums(o); ok('and is neither a purchase nor a payment in the statistics', now.n === was.n, { was, now }); ok('the debt keeps its age', JSON.parse(now.old).days === 40 && JSON.parse(was.old).days === 40, { was, now });
    const e = await ev(o, () => { const D = Daftar, id = D.state.data.entries.find((x) => /^fx196:.*USD$/.test(x.syncKey)).id; return [D.ops.editPurchase(id, { amount: 1, currency: 'USD' }), D.ops.removePurchase(id), D.ops.reversePayment ? D.ops.reversePayment(D.state.data.entries.find((x) => /^fx196:.*TRY$/.test(x.syncKey)).id) : { ok: false }]; }); await run(o); ok('it cannot be edited, deleted or taken back', (await Promise.all(e)).every((x) => !x.ok) && fxRows(w).length === 2 && (await due(o)).USD === 32.83, e);
    const again = await convert(o, q); ok('sending the same conversion twice does it once', again.ok && fxRows(w).length === 2 && (await due(o)).USD === 32.83, again);
    const pay = await ev(p, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 32.83, currency: 'USD', opKey: 'op:9' })); await run(o); ok('the converted dollars are paid like any others', pay.ok && (await due(o)).USD === 0, pay); await w.stop();
  }
  { /* what can go wrong on the way */
    const w = await world(), c = w.cust('أبو خالد'); w.tx(w.owner, c, 1000); const o = await w.O(), p = await w.P(); await run(o); await run(p); const q = await quote(o, 50);
    let r = await convert(p, q); ok('a partner cannot convert', !r.ok && /صاحب المحل/.test(r.error) && !fxRows(w).length, r);
    w.sim.offline = true; r = await convert(o, q); ok('without internet nothing changes', !r.ok && r.lost && (await due(o)).TRY === 1000, r); w.sim.offline = false;
    w.tx(w.partner, c, 60, { created_at: new Date().toISOString() }); r = await convert(o, q); let v = await due(o); ok('a balance that moved meanwhile is shown again, not converted', !r.ok && r.moved && v.TRY === 1060 && !fxRows(w).length, { r, v });
    const real = w.sim.request; let once = false; w.sim.request = function (...x) { if (!once && /debt_convert/.test(x[2])) { once = true; w.sim.request = real; w.tx(w.partner, c, 40, { created_at: new Date().toISOString() }); } return real.apply(w.sim, x); }; const q2 = await quote(o, 50); r = await convert(o, q2); v = await due(o); ok('nor one that moved in the last moment', !r.ok && r.moved && v.TRY === 1100 && !fxRows(w).length, { r, v });
    w.lose('debt_convert_v196'); const q3 = await quote(o, 50); r = await convert(o, q3); v = await due(o); const n1 = fxRows(w).length; const r2 = r.ok ? r : await convert(o, q3); await run(p); const b = await due(p); ok('an answer lost on the way does not convert twice', n1 === 2 && r2.ok && fxRows(w).length === 2 && b.TRY === 0 && b.USD === 22 && (await due(o)).USD === 22, { r, r2, v, b }); await w.stop();
  }
  { /* a shop that lives on one phone */
    const w = await start('core'), st = appState({ clients: [{ id: 'C1', name: 'أبو خالد', dueDays: 30, createdAt: new Date().toISOString() }] }); st.rates = RATES; const d = await w.device({ name: 'solo', state: st, extraBridge: true }); await wait(300);
    await ev(d, () => { Daftar.ops.addPurchase({ clientId: 'C1', amount: 333.33, currency: 'TRY' }); Daftar.ops.addPurchase({ clientId: 'C1', amount: 900, currency: 'SYP' }); }); const q = await quote(d, 50.9), r = await convert(d, q), v = await due(d); ok('it converts on a single phone too', r.ok && v.TRY === 0 && v.USD === 6.55 && v.SYP === 900, { q, r, v });
    await d.page.reload(); await wait(500); const v2 = await due(d); ok('and it is still there after a restart', v2.TRY === 0 && v2.USD === 6.55 && v2.SYP === 900, v2);
    /* No lira is written any more, and what was written in it before is told in the money of today. */
    const g = await ev(d, () => { const D = Daftar, O = D.ops, a = O.addProduct({ name: 'سكر قديم', price: 40, currency: 'TRY', cost: 30, costCur: 'TRY' }).product, was = [D.state.past(a.price, a.currency), D.state.past(a.cost, a.costCur)], n = O.tryGoods().length, r = O.goodsFx(50, 'SYP'); return { was, n, r, p: [a.price, a.currency, a.cost, a.costCur], left: O.tryGoods().length, syp: D.state.rate('SYP') }; });
    ok('goods priced in liras are shown in pounds, and all turned at the written rate', g.was[0].cur === 'SYP' && g.was[1].cur === 'SYP' && g.n === 1 && g.r.ok && g.left === 0 && g.p[1] === 'SYP' && g.p[3] === 'SYP' && g.p[0] === Math.round(40 / 50 * g.syp) && g.p[2] === Math.round(30 / 50 * g.syp), g);
    const s = await ev(d, () => { const D = Daftar, L = D.ledger, l = L.of('C1'), k = D.util.today(), day = D.box.day(k), sd = L.sides(l), t = D.periods.today(); return { sides: sd, due: l.due, day: day.debt, buy: t.buy, usd: D.state.data.entries.find((e) => e.originalCurrency === 'TRY').usdAmount }; });
    ok('what was written less what was paid is what is owed', s.sides.buy.USD - s.sides.paid.USD === s.due.USD && s.sides.buy.SYP - s.sides.paid.SYP === s.due.SYP, s);
    ok('an old sale in liras counts as its dollars in the day and the reports', s.day.TRY === 0 && s.buy.TRY === 0 && s.day.USD === s.usd && s.buy.USD === s.usd && s.day.SYP === 900, s); if (d.errors.length) ok('no script errors', false, d.errors); await w.stop();
  }
  { /* a shop that turned its liras into dollars, and then wrote pounds under the old name */
    const w = await world(), day = 864e5, at = (d, h) => new Date(Date.now() - d * day + h * 1e3).toISOString(), cs = Array.from({ length: 6 }, (_, i) => w.cust('عميل ' + (i + 1)));
    for (let i = 0; i < 30; i++) w.tx(w.owner, cs[i % 6], 60 + i, { created_at: at(20 - (i % 10), i) });
    for (const c of cs) { const b = w.sim.replay(w.store.id, c.id, 'TRY').balance; w.tx(w.owner, c, b, { kind: 'payment', created_at: at(4, 1) }); w.tx(w.owner, c, 8, { original_currency: 'USD', usd_amount: 8, created_at: at(4, 2) }); }
    for (let i = 0; i < 12; i++) w.tx(w.partner, cs[i % 6], 420 + i, { created_at: at(2, i) });
    const o = await w.O(), p = await w.P(); await run(o); await run(p); const total = 420 * 12 + 66;
    const plan = await ev(o, () => { const O = Daftar.ops, d = O.liraSince(), x = O.liraPlan(d); return { d, n: x.rows.length, t: x.total, c: x.clients.length, skip: x.skip.length, days: O.liraDays()[0] }; }), want = await ev(o, (t) => Daftar.util.dayKey(t), at(2, 0));
    ok('the day the numbers grew is found by itself', plan.d === want && plan.n === 12 && plan.t === total && plan.c === 6 && !plan.skip && plan.days.mid > 400, { plan, want });
    const arg = { day: plan.d, n: 12, total, key: 'k-1' }, go = (d, a) => ev(d, (a) => Daftar.sync.relabel(a), a); let r = await go(p, arg); ok('a partner cannot put it right', !r.ok && /صاحب المحل/.test(r.error), r);
    r = await go(o, { ...arg, n: 11 }); ok('nothing changes when it is not what the owner saw', !r.ok && r.moved && w.sim.t.transactions.every((t) => t.original_currency !== 'SYP'), r);
    w.lose('debt_relabel_v198'); r = await go(o, arg); ok('an answer lost on the way is said so', !r.ok && r.lost, r); r = await go(o, arg); await run(p); const a = await ev(o, () => Daftar.ledger.totals()), b = await ev(p, () => Daftar.ledger.totals());
    ok('asked again it is done once, and both phones read pounds', r.ok && r.n === 12 && a.SYP === total && a.TRY === 0 && a.USD === 48 && JSON.stringify(a) === JSON.stringify(b), { r, a, b });
    const pay = await ev(p, () => { const D = Daftar, c = D.state.data.clients.find((x) => D.ledger.of(x.id).due.SYP > 0); return D.sync.pay({ clientId: c.id, amount: 420, currency: 'SYP', opKey: 'op:rl' }); }); ok('and it is paid in pounds', pay.ok, pay); await w.stop();
  }
  { /* a shop whose liras are liras: all of them into dollars at one rate */
    const w = await world(), cs = ['أ', 'ب', 'ج', 'د'].map((x) => w.cust('عميل ' + x)); cs.forEach((c, i) => w.tx(w.owner, c, 500 * (i + 1))); const o = await w.O(), p = await w.P(); await run(o); await run(p);
    const all = (d, x) => ev(d, async (x) => { window.__k = window.__k || {}; return { ...(await Daftar.sync.convertAll({ rate: 50, keys: window.__k, auth: 'pin', ...x })) }; }, x); let r = await all(p); ok('a partner cannot turn them', !r.ok && !fxRows(w).length, r);
    const real = w.sim.request; let n = 0; w.sim.request = function (...x) { if (/debt_convert/.test(x[2]) && ++n === 3) { real.apply(w.sim, x); return { ok: false, error: 'timeout' }; } return real.apply(w.sim, x); }; r = await all(o); ok('cut off in the middle it says so, and what is done stays done', !r.ok && r.lost && r.done === 2, r);
    r = await all(o); await run(p); const a = await ev(o, () => Daftar.ledger.totals()), b = await ev(p, () => Daftar.ledger.totals()); ok('the second try finishes it, and nobody is turned twice', r.ok && !r.left.length && a.TRY === 0 && a.USD === 100 && b.USD === 100 && fxRows(w).length === 8, { r, a, b, n: fxRows(w).length }); await w.stop();
  }
  { /* both, in a shop on one phone; and a payment that belongs to an older debt */
    const w = await start('core'), t = (d) => new Date(Date.now() - d * 864e5).toISOString(), st = appState({ clients: ['C1', 'C2'].map((id) => ({ id, name: 'عميل ' + id, dueDays: 30, createdAt: t(90) })) }); st.rates = RATES; const d = await w.device({ name: 'solo', state: st, extraBridge: true }); await wait(300);
    const r = await ev(d, ([a, b, c]) => { const O = Daftar.ops, L = Daftar.ledger, buy = (id, n, at) => O.addPurchase({ clientId: id, amount: n, currency: 'TRY', createdAt: at }); buy('C1', 100, a); buy('C1', 700, b); buy('C2', 300, a); Daftar.state.data.entries.push({ id: 'PX', clientId: 'C2', type: 'payment', date: c.slice(0, 10), createdAt: c, originalAmount: 300, originalCurrency: 'TRY', usdAmount: 6, allocations: [] }); L.changed(); const day = Daftar.util.dayKey(b), p = O.liraPlan(day); return { n: p.rows.length, total: p.total, skip: p.skip.map((x) => x.id), day }; }, [t(40), t(3), t(2)]);
    ok('whoever paid an older debt since is named and left alone', r.n === 1 && r.total === 700 && r.skip.join() === 'C2', r); const x = await ev(d, (r) => Daftar.sync.relabel({ day: r.day, n: r.n, total: r.total, key: 'k' }), r), v = await due(d); ok('on one phone the new ones become pounds and the old ones stay liras', x.ok && v.SYP === 700 && v.TRY === 100, { x, v });
    const g = await ev(d, async () => ({ r: await Daftar.sync.convertAll({ rate: 50, keys: {}, auth: 'pin' }), t: Daftar.ledger.totals() })); ok('then what is left becomes dollars', g.r.ok && g.t.TRY === 0 && g.t.USD === 2 && g.t.SYP === 700, g); await d.page.reload(); await wait(500); ok('and it is all there after a restart', JSON.stringify(await ev(d, () => Daftar.ledger.totals())) === JSON.stringify(g.t));
    const q = await ev(d, () => { const O = Daftar.ops, a = O.addProduct({ name: 'خبز', price: 40, currency: 'TRY', cost: 30, costCur: 'TRY' }).product, r = O.goodsFx('', 'SAME'); return [r.ok, a.price, a.currency, a.cost, a.costCur]; }); ok('prices that were pounds all along keep their numbers', q.join() === 'true,40,SYP,30,SYP', q); await w.stop();
  }
  { /* a server that has not been given the new rules */
    const w = await world({ v196: false }), c = w.cust('أبو خالد'); w.tx(w.owner, c, 1000); w.tx(w.owner, c, 900, { original_currency: 'SYP', usd_amount: 6.29, rate_usd_syp: 143 }); const o = await w.O(); await run(o);
    let r = await ev(o, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 100, currency: 'SYP', opKey: 'op:1' })); ok('a payment it does not know is refused in words, not deducted', !r.ok && /لم يُحدّث/.test(r.error) && (await due(o)).SYP === 900, r);
    r = await convert(o, await quote(o, 50)); ok('so is a conversion', !r.ok && /لم يُحدّث/.test(r.error) && (await due(o)).TRY === 1000, r); r = await ev(o, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 100, currency: 'TRY', opKey: 'op:2' })); ok('and payments in liras and dollars go on as before', r.ok && (await due(o)).TRY === 900, r); await w.stop();
  }
  if (OLD) { /* a partner who has not updated */
    const w = await world(), c = w.cust('أبو خالد'); w.tx(w.owner, c, 1000); const o = await w.O(); await run(o); await ev(o, () => Daftar.ops.addPurchase({ clientId: Daftar.state.data.clients[0].id, amount: 500, currency: 'SYP' })); await run(o); await convert(o, await quote(o, 50));
    const old = await start(OLD); Object.assign(old.sim, { t: w.sim.t, users: w.sim.users }); const d = await old.device({ name: 'old', session: { userId: w.partner.id }, state: appState({ role: 'partner', name: 'الشريك', userId: w.partner.id, storeId: w.store.id, link: 'code' }) }); await wait(3500);
    const s = await d.page.evaluate(() => { const x = window.state || JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /state|debt/i.test(k)) || '') || '{}'); return (x.entries || []).map((e) => [e.type, e.originalCurrency, e.originalAmount]); }).catch((e) => String(e)); console.log('  what version 1.5.39 holds:', JSON.stringify(s)); ok('version 1.5.39 beside it opens without errors', !d.errors.length, d.errors); await old.stop(); await w.stop();
  }
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
