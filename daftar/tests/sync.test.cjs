const { start, appState, wait } = require('./harness.cjs');
/* OLD: the assets folder of version 1.5.39. The test with a partner who has not updated runs only where that folder is given. */
const NEW = 'core', OLD = process.env.OLD_ASSETS || '';
let pass = 0, fail = 0; const ok = (name, cond, info) => { cond ? pass++ : fail++; console.log((cond ? '✓ ' : '✗ ') + name + (cond ? '' : '   ' + JSON.stringify(info))); };
async function world(o = {}) {
  const w = await start(NEW, o.sim);
  const owner = w.sim.addUser('owner@x.y', 'secret1', 'المالك'), partner = w.sim.addUser('partner@x.y', 'secret2', 'الشريك');
  const store = w.sim.createStore(owner.id, 'متجر التجربة', 'المالك'); if (!o.solo) w.sim.addMember(store.id, partner.id, 'partner', 'الشريك', o.flags);
  const cust = (name, x) => w.sim.request(owner.id, 'POST', '/rest/v1/customers', { store_id: store.id, name, due_days: 30, ...x }).data[0];
  const tx = (u, c, amount, x) => { const r = w.sim.request(u.id, 'POST', '/rest/v1/transactions', { store_id: store.id, customer_id: c.id, kind: 'purchase', description: 'شراء', original_currency: 'TRY', original_amount: amount, usd_amount: amount / 40, rate_usd_try: 40, recorded_by: u.id, recorded_by_name: u.name, created_at: new Date(Date.now() - 3600e3).toISOString(), ...x }); if (!r.ok) throw new Error(JSON.stringify(r)); return r.data[0]; };
  const dev = (u, role, link, x) => w.device({ name: role, session: { userId: u.id, email: u.email }, state: appState({ role, name: u.name, userId: u.id, storeId: store.id, link }), extraBridge: true, ...x });
  return { ...w, owner, partner, store, cust, tx, O: (x) => dev(owner, 'owner', '', x), P: (x) => dev(partner, 'partner', 'code', x), srv: (id) => w.sim.t.transactions.find((t) => t.id === id) };
}
const run = (d, o) => d.page.evaluate((o) => Daftar.sync.run(o || {}), o); const ev = (d, f, a) => d.page.evaluate(f, a);
const view = (d) => ev(d, () => ({ e: Daftar.state.data.entries.map((e) => ({ t: e.type, a: e.originalAmount, c: e.originalCurrency, up: !!e.cloudId, inv: !!e.invoiceId, st: e.paymentStatusV195 || '' })), c: Daftar.state.data.clients.map((c) => ({ n: c.name, l: c.debtLimit, p: c.pinned })), n: Daftar.sync.pendingCount(), v: Daftar.sync.statusView(), toasts: window.__toasts || [], tot: Daftar.ledger.totals() }));
(async () => {
  { /* partner edits own and owner's rows; owner edits partner's row; nothing blocks */
    const w = await world(); const c = w.cust('أبو خالد'); const a = w.tx(w.partner, c, 100, { source_key: 'entry:a' }), b = w.tx(w.owner, c, 70, { source_key: 'entry:b' });
    const p = await w.P(), o = await w.O(); await run(p); await run(o);
    ok('both devices load the ledger', (await view(p)).tot.TRY === 170 && (await view(o)).tot.TRY === 170, await view(p));
    await ev(p, () => { const e = Daftar.state.data.entries.find((x) => x.syncKey === 'entry:a'); return Daftar.ops.editPurchase(e.id, { amount: 250, currency: 'TRY', description: 'سمنة' }); }); await run(p);
    ok('partner edit reaches server and stays', w.srv(a.id).original_amount === 250 && (await view(p)).tot.TRY === 320, w.srv(a.id));
    await ev(o, () => { const e = Daftar.state.data.entries.find((x) => x.syncKey === 'entry:a'); return Daftar.ops.editPurchase(e.id, { amount: 300, currency: 'TRY', description: 'سمنة كبيرة' }); }); await run(o);
    ok('owner can edit a row the partner recorded', w.srv(a.id).original_amount === 300 && w.srv(a.id).recorded_by === w.partner.id, w.srv(a.id));
    await run(p); ok('edit appears at the partner', (await view(p)).tot.TRY === 370, await view(p));
    const del = await ev(p, () => Daftar.ops.removePurchase(Daftar.state.data.entries.find((x) => x.syncKey === 'entry:a').id)); ok('partner without permission is told, not misled', !del.ok && /صاحب المحل/.test(del.error), del);
    await ev(o, () => Daftar.ops.removePurchase(Daftar.state.data.entries.find((x) => x.syncKey === 'entry:a').id)); await run(o); await run(p);
    ok('owner delete reaches server and partner', w.srv(a.id).is_deleted && (await view(p)).tot.TRY === 70 && (await view(o)).tot.TRY === 70, await view(p));
    await w.stop();
  }
  { /* a refused edit is undone, reported and does not block the next one */
    const w = await world(); const c = w.cust('أبو خالد'); const a = w.tx(w.owner, c, 100, { source_key: 'entry:a' }), b = w.tx(w.owner, c, 70, { source_key: 'entry:b' });
    const p = await w.P(), o = await w.O(); await run(p); await run(o); w.sim.t.store_members.find((m) => m.role === 'partner').can_edit_purchases = false;
    await ev(p, () => { for (const [k, v] of [['entry:a', 500], ['entry:b', 90]]) Daftar.ops.editPurchase(Daftar.state.data.entries.find((x) => x.syncKey === k).id, { amount: v, currency: 'TRY' }); Daftar.ops.addPurchase({ clientId: Daftar.state.data.clients[0].id, amount: 33, currency: 'TRY' }); }); await run(p); const v = await view(p);
    ok('refused edits roll back and are explained', v.tot.TRY === 203 && v.toasts.some((t) => /صلاحية تعديل/.test(t)), v); ok('queue is empty, new purchase uploaded', v.n === 0 && w.sim.t.transactions.some((t) => t.original_amount === 33), v);
    await run(p); ok('permission is read back from the server', !(await ev(p, () => Daftar.state.can('editPurchase'))), 1); await w.stop();
  }
  { /* customers: edits, pin, delete, re-create */
    const w = await world(); w.cust('أبو خالد', { pinned: true, phone: '0933111222' }); const x = w.cust('زبون فاضي'); const o = await w.O(), p = await w.P(); await run(o); await run(p);
    await ev(o, () => { const c = Daftar.state.data.clients.find((c) => c.name === 'أبو خالد'); Daftar.ops.editClient(c.id, { ...c, name: 'أبو خالد الحلبي', debtLimit: 500, pinned: false }); Daftar.ops.deleteClient(Daftar.state.data.clients.find((c) => c.name === 'زبون فاضي').id); }); await run(o); await run(p); let v = await view(p);
    ok('customer edit, unpin and delete reach the other phone', v.c.length === 1 && v.c[0].n === 'أبو خالد الحلبي' && v.c[0].l === 500 && v.c[0].p === false, v.c);
    const dup = await ev(p, () => Daftar.ops.addClient({ name: 'ابو خالد الحلبى' })); ok('same name in another spelling is caught', !dup.ok, dup);
    const y = w.cust('زبون ثاني'); await run(p); w.sim.offline = true; await ev(p, () => Daftar.ops.addPurchase({ clientId: Daftar.state.data.clients.find((c) => c.name === 'زبون ثاني').id, amount: 40, currency: 'TRY' })); await run(p); w.sim.offline = false;
    w.sim.request(w.owner.id, 'PATCH', '/rest/v1/customers?id=eq.' + y.id, { is_deleted: true }); await run(p); await run(p);
    const live = w.sim.t.customers.filter((c) => c.name === 'زبون ثاني' && !c.is_deleted); ok('purchase made offline survives a customer deleted elsewhere', live.length === 1 && w.sim.t.transactions.some((t) => t.customer_id === live[0].id && t.original_amount === 40), { live, v: await view(p) }); await w.stop();
  }
  { /* payments */
    const w = await world(); const c = w.cust('أبو خالد'); w.tx(w.owner, c, 100); const o = await w.O(), p = await w.P(); await run(o); await run(p);
    const pay = (d, amount, k) => ev(d, ([amount, k]) => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount, currency: 'TRY', opKey: k, auth: 'pin' }), [amount, k]);
    await wait(100); const before = w.sim.log.length; const r = await pay(o, 60, 'k1'); ok('payment confirmed with one request', r.ok && w.sim.log.slice(before).filter((x) => x.user === w.owner.id && !/store_members/.test(x.path)).length === 1, w.sim.log.slice(before));
    const again = await pay(o, 60, 'k1'); ok('same operation is never booked twice', again.ok && again.repeated && w.sim.t.transactions.filter((t) => t.kind === 'payment').length === 1, again);
    const over = await pay(p, 80, 'k2'); ok('partner with an old view cannot overpay', !over.ok && over.rejected && /أكبر من الدين/.test(over.error), over); await run(p); ok('partner then sees the right debt', (await view(p)).tot.TRY === 40, await view(p));
    w.sim.offline = true; const off = await pay(p, 15, 'k3'); const v1 = await view(p); ok('offline payment is kept and not deducted yet', !off.ok && off.waiting && v1.tot.TRY === 40 && v1.n === 1, { off, v1 });
    const free = await ev(p, () => Daftar.sync.free(Daftar.state.data.clients[0].id, 'TRY')); ok('waiting payment reserves its amount', free === 25, free); w.sim.offline = false; await wait(3100); await run(p); const v2 = await view(p); ok('it confirms itself when the connection returns', v2.tot.TRY === 25 && v2.n === 0, v2);
    const e = await ev(o, () => Daftar.sync.run({}).then(() => { const x = Daftar.state.data.entries.find((e) => e.type === 'payment' && e.originalAmount === 60); return [Daftar.ops.reversePayment(x.id).ok, Daftar.ops.reversePayment(x.id).ok]; })); await run(o); await run(p); ok('a wrong payment can be taken back once', e[0] && !e[1] && (await view(p)).tot.TRY === 85, [e, await view(p)]); await w.stop();
  }
  { /* offline day, then everything uploads without duplicates; second pass is small */
    const w = await world(); const c = w.cust('أبو خالد'); const p = await w.P(), o = await w.O(); await run(p); await run(o); w.sim.offline = true;
    await ev(p, () => { const S = Daftar.state.data; const n = Daftar.ops.addClient({ name: 'زبون جديد', phone: '0944000111' }).client; for (let i = 1; i <= 5; i++) Daftar.ops.addPurchase({ clientId: i % 2 ? n.id : S.clients[0].id, amount: i * 10, currency: i === 5 ? 'USD' : 'TRY' }); }); await run(p); let v = await view(p); ok('offline work is counted as waiting', v.n === 6 && v.v.state === 'off', v.v);
    w.sim.offline = false; await run(p); await run(p); await run(o); v = await view(o); ok('all rows arrive once at the owner', v.e.length === 5 && v.c.length === 2 && v.tot.TRY === 100 && v.tot.USD === 50 && w.sim.t.transactions.length === 5, v);
    w.sim.log.length = 0; await run(o); const reads = w.sim.log.filter((x) => x.method === 'GET'); ok('a quiet pass asks only for changes', reads.length === 3 && reads.some((x) => /transactions.*updated_at=gt/.test(x.path)), reads.map((x) => x.path)); await w.stop();
  }
  { /* invoices and products reach the partner; void */
    const w = await world(); w.cust('أبو خالد'); const o = await w.O(), p = await w.P(); await run(o); await run(p);
    const inv = await ev(o, () => { const a = Daftar.ops.addProduct({ name: 'رز', price: 40, currency: 'TRY', barcode: '111' }).product, b = Daftar.ops.addProduct({ name: 'خبز', price: 1, currency: 'USD' }).product; return Daftar.ops.addInvoice({ clientId: Daftar.state.data.clients[0].id, opKey: 'inv1', note: '', items: [{ productId: a.id, name: a.name, unitPrice: 40, currency: 'TRY', qty: 3, barcode: '111' }, { productId: b.id, name: b.name, unitPrice: 1, currency: 'USD', qty: 2, barcode: b.barcode }] }).ok; }); await run(o); await run(p); await run(p, { full: true });
    const r = await ev(p, () => ({ inv: Daftar.state.data.invoices.map((i) => [i.number.slice(0, 3), i.items.length, i.totals]), prod: Daftar.state.data.products.length, linked: Daftar.state.data.entries.filter((e) => e.invoiceId).length })); ok('invoice, items and products reach the partner', inv && r.inv.length === 1 && r.inv[0][1] === 2 && r.prod === 2 && r.linked === 2 && w.sim.t.transactions.every((t) => t.invoice_id), r);
    const h = await ev(o, () => { const S = Daftar.state.data, x = S.products.find((p) => p.barcode === '111'); Daftar.ops.showProduct(x.id, false); return Daftar.ops.addProduct({ name: 'رز بسمتي', price: 55, currency: 'TRY', barcode: '111' }).ok; }); await run(o); ok('hidden barcode can be registered again', h && w.sim.t.products.length === 2 && w.sim.t.products.find((x) => x.barcode === '111').name === 'رز بسمتي' && (await view(o)).n === 0, w.sim.t.products);
    await ev(o, () => Daftar.ops.voidInvoice(Daftar.state.data.invoices[0].id)); await run(o); await run(p); ok('voided invoice leaves no debt anywhere', w.sim.t.invoices[0].status === 'void' && (await view(p)).e.length === 0 && (await view(o)).e.length === 0, await view(p)); await w.stop();
  }
  { /* a local book with history is uploaded to a new shop */
    const w = await world({ solo: true }); const t = (h) => new Date(Date.now() - h * 3600e3).toISOString(); const E = (id, type, a, h, x) => ({ id, clientId: 'C1', type, date: '', createdAt: t(h), description: type === 'payment' ? 'دفعة' : 'شراء', originalAmount: a, originalCurrency: 'TRY', usdAmount: a / 40, rateUsdTry: 40, paidUsd: 0, remainingUsd: 0, allocations: [], createdBy: 'المالك', ...x });
    const d = await w.device({ name: 'solo', extraBridge: true, state: appState({ clients: [{ id: 'C1', name: 'أبو خالد', phone: '0933', area: 'inside', debtLimit: 100, maxDays: 30, createdAt: t(99) }], entries: [E('1', 'purchase', 100, 50), E('2', 'payment', 60, 40), E('3', 'purchase', 30, 30), E('4', 'payment', 70, 20)] }) });
    const r = await ev(d, () => Daftar.sync.link({ mode: 'signup', email: 'new@x.y', password: 'secret9', name: 'أبو علي', storeName: 'بقالة أبو علي' })); await run(d); const v = await view(d); ok('old local book with its payments uploads and balances', r.ok && v.tot.TRY === 0 && v.n === 0 && w.sim.t.transactions.length === 4, { r, v }); await w.stop();
  }
  { /* stuck queue left by version 1.x */
    const w = await world(); const c = w.cust('أبو خالد'); const a = w.tx(w.partner, c, 100), b = w.tx(w.owner, c, 70); const st = appState({ role: 'owner', name: 'المالك', userId: w.owner.id, storeId: w.store.id }); const op = (id, amount, h) => ({ id: 'q' + id, method: 'PATCH', path: '/rest/v1/transactions?id=eq.' + id, at: new Date(Date.now() - h * 3600e3).toISOString(), body: { id, original_amount: amount, original_currency: 'TRY', usd_amount: amount / 40, description: 'شراء', recorded_by: w.owner.id } });
    st.clients = [{ id: 'C1', cloudId: c.id, remoteId: c.id, syncKey: c.source_key, name: 'أبو خالد', phone: '', area: 'inside', debtLimit: 0, maxDays: 30, createdAt: c.created_at }]; st.entries = [[a, 100], [b, 70]].map(([r, n], i) => ({ id: 'E' + i, cloudId: r.id, remoteId: r.id, syncKey: r.source_key, clientId: 'C1', type: 'purchase', date: '', createdAt: r.created_at, description: 'شراء', originalAmount: n, originalCurrency: 'TRY', usdAmount: n / 40, rateUsdTry: 40, allocations: [] })); st.cloud.pending = [op(a.id, 300, 400), op(b.id, 90, 2)];
    const d = await w.device({ name: 'up', session: { userId: w.owner.id }, state: st, extraBridge: true }); await run(d); const v = await view(d); const iss = await ev(d, () => Daftar.sync.issues().map((x) => x.text));
    ok('old stuck edits: recent sent, months-old listed for review', w.srv(b.id).original_amount === 90 && w.srv(a.id).original_amount === 100 && iss.some((t) => /تعديل قديم/.test(t) && /300/.test(t)) && v.n === 0, { v, iss }); await w.stop();
  }
  { /* wrong phone clock: ten minutes fast, then a payment stamped by the server */
    const w = await world(); w.cust('أبو خالد'); const p = await w.P(); await run(p); await ev(p, () => { const real = Date.now; Date.now = () => real() + 600000; const R = Date; }); 
    await ev(p, () => Daftar.ops.addPurchase({ clientId: Daftar.state.data.clients[0].id, amount: 10, currency: 'TRY' })); await run(p); const off = await ev(p, () => Daftar.state.data.cloudSync.clockOffset); await ev(p, () => Daftar.ops.addPurchase({ clientId: Daftar.state.data.clients[0].id, amount: 50, currency: 'TRY' })); await run(p);
    const last = w.sim.t.transactions[w.sim.t.transactions.length - 1]; ok('phone clock is corrected from the server', Math.abs(off + 600000) < 5000 && Math.abs(Date.parse(last.created_at) - Date.now()) < 8000, { off, last }); await w.stop();
  }
  if (OLD) { /* partner still on version 1.5.39 beside a new owner */
    const w = await world(); const c = w.cust('أبو خالد'); w.tx(w.owner, c, 100); const o = await w.O(); await run(o); await ev(o, () => { const S = Daftar.state.data; Daftar.ops.addPurchase({ clientId: S.clients[0].id, amount: 25, currency: 'TRY', description: 'زيت' }); }); await run(o); const paid = await ev(o, () => Daftar.sync.pay({ clientId: Daftar.state.data.clients[0].id, amount: 50, currency: 'TRY', opKey: 'z' }));
    const { start: s2 } = require('./harness.cjs'); const old = await s2(OLD); Object.assign(old.sim, { t: w.sim.t, users: w.sim.users }); const d = await old.device({ name: 'old', session: { userId: w.partner.id }, state: appState({ role: 'partner', name: 'الشريك', userId: w.partner.id, storeId: w.store.id, link: 'code' }) });
    await d.page.waitForSelector('#lockPin'); await d.page.fill('#lockPin', '1234'); const debt = await d.page.evaluate(async () => { document.activeElement.blur(); unlockPin(); window.__uchihaLastInteraction = 0; await DebtCloudSync.run(); return totalCurrencyDebtV121().TRY; }); ok('version 1.5.39 reads the same balance', paid.ok && debt === 75, { paid, debt });
    await d.page.evaluate(async () => { startSimplePurchaseV130(state.clients[0].id); purchaseDraft.amount = '20'; purchaseDraft.currency = 'TRY'; submitPurchase(); window.__uchihaLastInteraction = 0; await DebtCloudSync.run(); }); await run(o); ok('and its purchase reaches the new version', (await view(o)).tot.TRY === 95, await view(o)); await old.stop(); await w.stop();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
