/* Daftar 2.0 — shared shop: two-way sync over the native bridge.
   One pass = pull what changed since last time, then push local rows, edits and deletes one by one.
   An operation the server refuses is undone and reported; it never blocks the ones behind it. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger;
const ENGINE = '2.3.0', DAY = 864e5, OVERLAP = 26 * 36e5, FULL_EVERY = 20 * 36e5;
const TX = 'id,source_key,customer_id,kind,description,original_currency,original_amount,usd_amount,rate_usd_try,rate_usd_syp,recorded_by_name,auth_method,invoice_id,created_at,updated_at,is_deleted';
const net = { online: true, realtime: false, busy: false, progress: null, error: '', got: 0 };
const cs = () => (S.data.cloudSync = S.data.cloudSync || {});
const q = encodeURIComponent, ms = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };
const watchers = []; const tell = () => { for (const f of watchers) f(); };

/* ---- transport ---- */
let seq = 0; const waiting = new Map();
class Stop extends Error { constructor(code) { super(code); this.code = code; } }
window.onCloudNativeResult = function (id, r) { const w = waiting.get(id); if (!w) return; clearTimeout(w.t); waiting.delete(id); w.done(r || { ok: false }); };
function bridge(send, timeout) {
  return new Promise((done) => {
    const id = 'S' + Date.now() + '-' + (++seq), t = setTimeout(() => { waiting.delete(id); done({ ok: false, error: 'TIMEOUT' }); }, timeout || 40000);
    waiting.set(id, { done, t });
    try { send(id); } catch (_e) { clearTimeout(t); waiting.delete(id); done({ ok: false, error: 'BRIDGE' }); }
  });
}
const session = () => { try { return JSON.parse(S.native()?.cloudStatus?.() || '{}'); } catch (_e) { return {}; } };
const request = (method, path, body) => (S.native()?.cloudRequest ? bridge((id) => S.native().cloudRequest(method, path, body == null ? '' : JSON.stringify(body), id)) : Promise.resolve({ ok: false, error: 'NATIVE_REQUIRED' }));
const auth = (action, email, password) => (S.native()?.cloudAuth ? bridge((id) => S.native().cloudAuth(action, email, password, id)) : Promise.resolve({ ok: false, error: 'NATIVE_REQUIRED' }));
const reason = (r) => String(r?.data?.message || r?.data?.error_description || r?.data?.msg || r?.error || '');
const refused = (r) => !r.ok && [400, 403, 404, 406, 409, 422].includes(Number(r.status));
/* ok → rows; a refusal comes back as {refused}; no connection or an expired login stops the pass. */
async function call(method, path, body) {
  const r = await request(method, path, body);
  if (r.ok) return { rows: Array.isArray(r.data) ? r.data : r.data && typeof r.data === 'object' ? [r.data] : [] };
  if (refused(r)) return { refused: reason(r) || 'REFUSED', rows: [] };
  throw new Stop(Number(r.status) === 401 || /not signed in|refresh/i.test(reason(r)) ? 'AUTH' : 'NET');
}
async function getAll(path, seen, size = 1000) {
  const out = [];
  for (let off = 0; ; off += size) {
    const r = await call('GET', path + (path.includes('?') ? '&' : '?') + 'limit=' + size + '&offset=' + off);
    if (r.refused) throw new Stop('NET'); out.push(...r.rows); seen?.(r.rows.length); if (r.rows.length < size) return out;
  }
}
async function byIds(table, select, ids, col = 'id') { const out = []; for (let i = 0; i < ids.length; i += 60) out.push(...(await getAll('/rest/v1/' + table + '?select=' + select + '&' + col + '=in.(' + ids.slice(i, i + 60).join(',') + ')'))); return out; }
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

/* ---- server row → local row ---- */
const kindIn = (k) => (k === 'payment' ? 'payment' : k === 'opening_balance' ? 'opening' : 'purchase');
const kindOut = (t) => (t === 'payment' ? 'payment' : t === 'opening' ? 'opening_balance' : 'purchase');
const localId = (id) => 'CLD-' + String(id).replace(/-/g, '').slice(0, 20).toUpperCase();
const put = (row, v) => { let ch = false; for (const k in v) if (row[k] !== v[k]) { row[k] = v[k]; ch = true; } return ch; };
const noId = (x) => !x.cloudId && !x.remoteId && !x.syncKey;

function pass() {
  const p = { touched: new Set(), clients: false, added: 0, unknown: new Map(), invoices: new Set() };
  const idx = (rows) => { const m = new Map(); for (const r of rows) { for (const k of [r.cloudId, r.remoteId, r.syncKey]) if (k) m.set(k, r); } return m; };
  p.c = idx(S.data.clients); p.e = idx(S.data.entries); p.byId = new Map(S.data.clients.map((c) => [c.cloudId || c.remoteId, c]));
  p.grave = new Set(S.data.tombstones.map((t) => t.id));
  p.oldC = S.data.clients.filter((c) => noId(c) || c.restoreLegacy); p.oldE = S.data.entries.filter((e) => noId(e) || e.restoreLegacy);
  return p;
}
/* Books written before sync existed: join a row only when exactly one local row can be meant. */
function oldClient(p, r) {
  if (!p.oldC.length) return null; const ph = U.phoneIntl(r.phone), n = U.fold(r.name), a = U.fold(r.address);
  const f = p.oldC.filter((c) => !c.cloudId && U.fold(c.name) === n && (ph ? U.phoneIntl(c.phone) === ph : a ? U.fold(c.address) === a : false));
  return f.length === 1 ? f[0] : null;
}
function oldEntry(p, r, clientId) {
  if (!p.oldE.length) return null; const t = ms(r.created_at);
  const f = p.oldE.filter((e) => !e.cloudId && e.clientId === clientId && kindOut(e.type) === r.kind && e.originalCurrency === r.original_currency && U.cents(e.originalAmount) === U.cents(r.original_amount) && Math.abs(L.at(e) - t) <= 10000).sort((x, y) => Math.abs(L.at(x) - t) - Math.abs(L.at(y) - t));
  return f[0] || null;
}
function takeCustomer(p, r) {
  let c = p.c.get(r.id) || p.c.get(r.source_key) || (r.is_deleted ? null : oldClient(p, r));
  if (r.is_deleted) {
    if (!c) return; const own = L.rows(c.id).filter((e) => !e.cloudId);
    if (own.length) { const id = U.uuid(); Object.assign(c, { cloudId: '', remoteId: id, syncKey: 'client:' + id }); p.c.set(id, c); p.clients = true; return; }
    if (!L.rows(c.id).length) { S.data.clients = S.data.clients.filter((x) => x !== c); p.clients = true; } else c.goneFromServer = true;
    return;
  }
  if (p.grave.has(r.id)) return;
  if (!c) { c = { id: localId(r.id), notes: '' }; S.data.clients.push(c); p.clients = true; }
  delete c.restoreLegacy; delete c.goneFromServer; put(c, { cloudId: r.id, remoteId: r.id, syncKey: r.source_key || 'cloud-client:' + r.id });
  p.c.set(r.id, c); p.byId.set(r.id, c); if (r.source_key) p.c.set(r.source_key, c);
  if (r.created_at) put(c, { createdAt: r.created_at }); if (r.created_by_name) put(c, { createdBy: r.created_by_name });
  if (!c.syncDirty && put(c, { name: r.name || 'عميل', phone: r.phone || '', address: r.address || '', area: r.location_type === 'outside' ? 'outside' : 'inside', debtLimit: U.num(r.debt_limit_usd), maxDays: U.num(r.due_days) || 30, pinned: !!r.pinned, whatsappOptIn: !!r.whatsapp_opt_in, whatsappNumber: r.whatsapp_number || '' })) p.clients = true;
}
/* A server row's worth in the other currencies, at the rates written on it. */
function worth(r) { const usd = U.num(r.usd_amount), a = U.num(r.original_amount), t = U.num(r.rate_usd_try), p = U.num(r.rate_usd_syp), c = r.original_currency; return { tryAmount: c === 'TRY' ? a : U.round2(usd * t), sypAmount: c === 'SYP' ? a : U.round2(usd * p), rateUsdTry: t, rateUsdSyp: p }; }
function takeTx(p, r, force) {
  let e = p.e.get(r.id) || p.e.get(r.source_key);
  if (r.is_deleted) { if (e) { S.data.entries = S.data.entries.filter((x) => x !== e); p.touched.add(e.clientId); } return; }
  if (p.grave.has(r.id) && !force) return;
  const c = p.byId.get(r.customer_id) || p.c.get(r.customer_id);
  if (!c) { p.unknown.set(r.id, r); return; }
  if (!e) e = oldEntry(p, r, c.id);
  const usd = U.num(r.usd_amount);
  const v = { clientId: c.id, type: kindIn(r.kind), date: U.dayKey(r.created_at), createdAt: r.created_at, description: r.description || (r.kind === 'payment' ? 'دفعة' : 'شراء'), originalAmount: U.num(r.original_amount), originalCurrency: r.original_currency || 'USD', usdAmount: usd, ...worth(r), createdBy: r.recorded_by_name || 'شريك', authMethod: r.auth_method || 'cloud' };
  const isNew = !e;
  if (isNew) { e = { id: localId(r.id), paidUsd: 0, remainingUsd: r.kind === 'payment' ? 0 : usd, allocations: [] }; S.data.entries.push(e); p.added++; }
  delete e.restoreLegacy; delete e.syncError;
  const fresh = !e.cloudId; put(e, { cloudId: r.id, remoteId: r.id, syncKey: r.source_key || 'cloud-entry:' + r.id }); p.e.set(r.id, e); if (r.source_key) p.e.set(r.source_key, e);
  if (e.paymentStatusV195 && e.paymentStatusV195 !== 'confirmed') { delete e.paymentStatusV195; delete e.paymentRejectionReasonV195; p.touched.add(c.id); }
  const was = e.clientId; if (e.syncDirty && !force) delete v.description, delete v.originalAmount, delete v.originalCurrency, delete v.usdAmount, delete v.tryAmount, delete v.sypAmount, delete v.rateUsdTry, delete v.rateUsdSyp;
  if (put(e, v) || isNew || fresh) { p.touched.add(c.id); if (was && was !== c.id) p.touched.add(was); }
  if (r.invoice_id) { const inv = D.ops.invoiceByRemote(r.invoice_id); put(e, { invoiceRemoteId: r.invoice_id, ...(inv ? { invoiceId: inv.id } : {}) }); if (!inv) p.invoices.add(r.invoice_id); }
}
const shelfIndex = () => { const m = { id: new Map(), code: new Map() }; for (const x of S.data.products) { if (x.remoteId) m.id.set(x.remoteId, x); if (!m.code.has(String(x.barcode))) m.code.set(String(x.barcode), x); } return m; };
function takeProduct(r, at) {
  let p = at.id.get(r.id) || at.code.get(String(r.barcode));
  if (!p) { p = { id: U.uid('PRD') }; S.data.products.push(p); at.id.set(r.id, p); at.code.set(String(r.barcode), p); }
  p.remoteId = r.id; if (p.syncDirty) return false; const more = 'track_quantity' in r ? { cat: r.category || '', cost: U.num(r.cost), costCur: r.cost_currency || r.currency, min: U.num(r.min_quantity), track: !!r.track_quantity } : {};
  return put(p, { ...more, barcode: r.barcode || '', name: r.name || '', price: U.num(r.price), currency: U.CURS.includes(r.currency) ? r.currency : 'TRY', active: r.active !== false, createdAt: r.created_at, createdBy: r.created_by_name || '' });
}
async function takeInvoices(p, rows) {
  if (!rows.length) return; p.deep = true; const items = await byIds('invoice_items', '*', rows.map((r) => r.id), 'invoice_id');
  for (const r of rows) {
    let inv = D.ops.invoiceByRemote(r.id); const c = p.byId.get(r.customer_id) || p.c.get(r.customer_id);
    if (inv?.syncDirty) continue; if (!inv) { inv = { id: U.uid('INV') }; S.data.invoices.push(inv); }
    Object.assign(inv, { remoteId: r.id, clientId: c?.id || inv.clientId, number: r.invoice_number, status: r.status || 'active', note: r.note || '', totals: { SYP: U.num(r.total_syp), USD: U.num(r.total_usd), TRY: U.num(r.total_try) }, createdAt: r.created_at, createdBy: r.recorded_by_name || 'شريك', items: items.filter((i) => i.invoice_id === r.id).map((i) => ({ id: U.uid('ITI'), remoteId: i.id, productId: S.data.products.find((x) => x.remoteId === i.product_id)?.id || null, barcode: i.barcode_snapshot || '', name: i.product_name_snapshot || '', unitPrice: U.num(i.unit_price), currency: i.currency, qty: U.num(i.quantity) || 1 })) });
    for (const e of S.data.entries) if (e.invoiceRemoteId === r.id && e.invoiceId !== inv.id) { e.invoiceId = inv.id; p.touched.add(e.clientId); }
  }
}

/* ---- pull ---- */
let stale = true; /* this device was closed or without a live line */
function advance(kind, rows) { let top = U.num(cs()[kind]); for (const r of rows) top = Math.max(top, ms(r.updated_at)); cs()[kind] = Math.min(top, Date.now() + 3e5) || Date.now(); }
async function pull(p, store, full) {
  const base = '&store_id=eq.' + q(store), since = (k) => (full ? '&is_deleted=eq.false&order=created_at.asc,id.asc' : '&updated_at=gt.' + q(new Date(U.num(cs()[k]) - OVERLAP).toISOString()) + '&order=updated_at.asc,id.asc');
  const customers = await getAll('/rest/v1/customers?select=*' + base + since('curC'));
  const rows = await getAll('/rest/v1/transactions?select=' + TX + base + since('curT'), first() ? (n) => { net.got += n; tell(); S.rev++; D.ui?.refresh?.(); } : null);
  for (const r of customers) takeCustomer(p, r); for (const r of rows) takeTx(p, r);
  if (p.unknown.size) {
    const late = [...p.unknown.values()]; p.unknown.clear();
    for (const r of await byIds('customers', '*', [...new Set(late.map((x) => x.customer_id))])) takeCustomer(p, { ...r, is_deleted: false });
    for (const r of late) takeTx(p, r);
  }
  if (full) {
    /* A synced row missing from the snapshot is removed only after the server confirms, by id, that it is gone. */
    const seenT = new Set(rows.map((r) => r.id)), seenC = new Set(customers.map((r) => r.id));
    const lostT = S.data.entries.filter((e) => e.cloudId && !seenT.has(e.cloudId)), lostC = S.data.clients.filter((c) => c.cloudId && !seenC.has(c.cloudId));
    if (lostT.length) { const live = new Map((await byIds('transactions', TX, lostT.map((e) => e.cloudId))).map((r) => [r.id, r])); for (const e of lostT) takeTx(p, live.get(e.cloudId) || { id: e.cloudId, is_deleted: true }); }
    if (lostC.length) { const live = new Map((await byIds('customers', '*', lostC.map((c) => c.cloudId))).map((r) => [r.id, r])); refreshLedger(p); for (const c of lostC) takeCustomer(p, live.get(c.cloudId) || { id: c.cloudId, is_deleted: true }); }
    cs().lastFull = Date.now();
  }
  const gone = S.data.clients.filter((c) => c.goneFromServer); if (gone.length) { refreshLedger(p); S.data.clients = S.data.clients.filter((c) => !(c.goneFromServer && !L.rows(c.id).length)); p.clients = true; }
  advance('curC', customers); advance('curT', rows);
  /* Goods and invoices: all of them now and then, otherwise what changed while this device was away or when one was announced. */
  const c = cs(), lap = (k) => (full || !U.num(c[k]) ? '' : '&updated_at=gt.' + q(new Date(U.num(c[k]) - OVERLAP).toISOString())) + '&order=updated_at.asc,id.asc';
  if (full || stale || c.wantProducts || !c.curP) {
    let ch = false; const n0 = S.data.products.length, all = await getAll('/rest/v1/products?select=*' + base + lap('curP')), at = shelfIndex(); for (const r of all) ch = takeProduct(r, at) || ch;
    if (ch || S.data.products.length !== n0) { p.clients = true; D.goods?.changed(); } advance('curP', all); c.wantProducts = false;
  }
  if (full || stale || c.wantInvoices || !c.curI) { const have = await getAll('/rest/v1/invoices?select=*' + base + lap('curI')); await takeInvoices(p, have); advance('curI', have); c.wantInvoices = false; }
  if (p.invoices.size) { const miss = [...p.invoices].filter((id) => !D.ops.invoiceByRemote(id)); if (miss.length) await takeInvoices(p, await byIds('invoices', '*', miss)); } stale = false;
}
function refreshLedger(p) { if (p.touched.size) p.dirty = true; if (p.touched.size > 25) { L.changed(); for (const id of p.touched) L.compat(id); } else for (const id of p.touched) { L.changed(id); L.compat(id); } p.touched.clear(); }

/* ---- push ---- */
const WHY = [['FX_IMMUTABLE', 'هذا رصيد حُوّل من التركي ولا يُعدّل'], ['edit purchase not allowed', 'حسابك لا يملك صلاحية تعديل الشراء'], ['delete purchase not allowed', 'حسابك لا يملك صلاحية حذف الشراء'], ['WOULD_BECOME_INVALID', 'على هذا الشراء دفعة مسجلة'], ['financial history', 'للعميل حركات مسجلة من جهاز آخر'], ['customer not allowed', 'حسابك لا يملك صلاحية تعديل العملاء'], ['row-level security', 'حسابك لا يملك هذه الصلاحية'], ['PAYMENT_EXCEEDS_DEBT', 'المبلغ أكبر من الدين الحالي'], ['PAYMENT_STALE', 'الدفعة أقدم من آخر حركة على السيرفر'], ['PAYMENT_NOT_AUTHORIZED', 'حسابك لا يملك صلاحية التسجيل']];
const why = (m) => (WHY.find(([k]) => String(m).includes(k)) || [0, 'رفض السيرفر العملية'])[1];
function issue(text) { const a = (cs().issues = cs().issues || []); a.unshift({ id: U.uid('ISS'), at: U.nowIso(), text }); a.length = Math.min(a.length, 30); D.ui?.toast?.(text, { bad: true, long: true }); }
const held = new Map(); /* purchases still inside their "undo" seconds */
const heldLeft = (id) => Math.max(0, (held.get(id) || 0) - Date.now()), isHeld = (id) => heldLeft(id) > 0;
function clockFrom(row, t0) { const srv = ms(row?.updated_at || row?.created_at); if (!srv) return; const off = srv - (t0 + Date.now()) / 2, old = U.num(cs().clockOffset); cs().clockOffset = Math.abs(off) < 4000 ? 0 : Math.abs(off - old) < 1500 ? old : Math.round(off); }

const customerBody = (c, store, user, isNew) => ({ ...(isNew ? { id: c.remoteId, store_id: store, source_key: c.syncKey, created_by: user, created_by_name: c.createdBy || null, created_at: c.createdAt || undefined } : {}), name: c.name || 'عميل', phone: c.phone || null, address: c.address || null, location_type: c.area === 'outside' ? 'outside' : 'inside', debt_limit_usd: U.num(c.debtLimit) || null, due_days: Math.max(1, Math.round(U.num(c.maxDays))) || 30, pinned: !!c.pinned, whatsapp_opt_in: !!c.whatsappOptIn, whatsapp_number: c.whatsappNumber || null });
const rateToUsd = (e) => { const k = e.originalCurrency === 'USD' ? 1 : U.num(e.originalCurrency === 'SYP' ? e.rateUsdSyp : e.rateUsdTry); return k > 0 ? 1 / k : null; };
function txBody(e, c, store, user) {
  const inv = e.invoiceId ? D.ops.invoice(e.invoiceId) : null, usd = U.num(e.usdAmount);
  return { id: e.remoteId, store_id: store, customer_id: c.cloudId, source_key: e.syncKey, kind: kindOut(e.type), description: e.description || null, original_currency: e.originalCurrency, original_amount: U.num(e.originalAmount), usd_amount: usd, rate_to_usd: rateToUsd(e), paid_from_row_usd: e.type === 'payment' ? usd : 0, remaining_usd: e.type === 'payment' ? 0 : usd, recorded_by: user, recorded_by_name: e.createdBy || null, rate_usd_try: U.num(e.rateUsdTry) || null, rate_usd_syp: U.num(e.rateUsdSyp) || null, auth_method: e.authMethod || null, created_at: e.createdAt || U.nowIso(), ...(inv && !inv.syncDirty ? { invoice_id: inv.remoteId } : {}) };
}
function identity(row, prefix) { if (!row.remoteId) row.remoteId = row.cloudId || U.uuid(); if (!row.syncKey) row.syncKey = prefix + ':' + row.remoteId; }
async function push(p, store, user, opts) {
  const onlyClient = opts.clientId;
  /* new customers */
  const newC = S.data.clients.filter((c) => !c.cloudId && (!onlyClient || c.id === onlyClient)); for (const c of newC) identity(c, 'client');
  for (const part of chunk(newC, 100)) {
    const t0 = Date.now(), body = part.map((c) => customerBody(c, store, user, true));
    let r = await call('POST', '/rest/v1/customers?on_conflict=store_id,source_key', body); if (!r.refused) clockFrom(r.rows[0], t0);
    if (r.refused) { r = { rows: [] }; for (const b of body) { const one = await call('POST', '/rest/v1/customers?on_conflict=store_id,source_key', b); if (one.refused) { const c = part.find((x) => x.remoteId === b.id); if (c.syncError !== one.refused) { c.syncError = one.refused; issue('لم يُرفع العميل ' + c.name + ': ' + why(one.refused)); } } else r.rows.push(...one.rows); } }
    for (const row of r.rows) { const c = part.find((x) => x.syncKey === row.source_key || x.remoteId === row.id); if (c) { delete c.syncError; mine(row.id); c.cloudId = row.id; c.remoteId = row.id; p.c.set(row.id, c); p.byId.set(row.id, c); p.clients = true; } }
  }
  /* customer edits */
  for (const c of S.data.clients.filter((x) => x.syncDirty && x.cloudId && !onlyClient)) {
    const token = c.syncDirty; mine(c.cloudId); const r = await call('PATCH', '/rest/v1/customers?id=eq.' + q(c.cloudId), customerBody(c, store, user, false));
    if (c.syncDirty === token) delete c.syncDirty; p.clients = true;
    if (r.refused || !r.rows.length) { for (const row of await byIds('customers', '*', [c.cloudId])) takeCustomer(p, row); issue('لم يُحفظ تعديل العميل ' + c.name + (r.refused ? ': ' + why(r.refused) : '')); }
  }
  if (!onlyClient) await pushCatalog(p, store, user);
  /* new ledger rows, oldest first (the server checks each payment against the rows before it) */
  const fresh = S.data.entries.filter((e) => !e.cloudId && e.paymentStatusV195 !== 'rejected' && (!onlyClient || e.clientId === onlyClient) && (opts.clientId || !isHeld(e.id)) && !(e.syncError && U.num(e.syncRetry) > Date.now())).sort(L.compare);
  if (fresh.length > 60) net.progress = { done: 0, total: fresh.length }, tell();
  for (const part of chunk(fresh, 100)) {
    const byRow = new Map(); for (const e of part) { identity(e, 'entry'); const c = D.ops.client(e.clientId); if (c?.cloudId) byRow.set(e.remoteId, { e, body: txBody(e, c, store, user) }); }
    if (!byRow.size) continue; const t0 = Date.now(), url = '/rest/v1/transactions?on_conflict=store_id,source_key', bodies = [...byRow.values()].map((x) => x.body);
    let rows = []; const r = await call('POST', url, bodies.length === 1 ? bodies[0] : bodies);
    if (!r.refused) { rows = r.rows; clockFrom(rows[0], t0); }
    else for (const [id, x] of byRow) {
      const one = bodies.length === 1 ? r : await call('POST', url, x.body); if (!one.refused) { rows.push(...one.rows); continue; }
      const there = await byIds('transactions', TX, [id]); if (there.length) { rows.push(...there); continue; }
      refuseEntry(p, x.e, one.refused);
    }
    for (const row of rows) { const hit = byRow.get(row.id) || [...byRow.values()].find((x) => x.e.syncKey === row.source_key); if (!hit) continue; const e = hit.e; mine(row.id); if (!S.data.entries.includes(e)) continue; takeTx(p, row); if (e.type === 'purchase' && !e.invoiceId && fresh.length < 20) whatsapp(e); }
    if (net.progress) { net.progress.done += part.length; tell(); }
  }
  net.progress = null; if (onlyClient) return;
  /* edits: only the fields a person can change */
  for (const e of S.data.entries.filter((x) => x.syncDirty && x.cloudId)) {
    const token = e.syncDirty; mine(e.cloudId);
    const r = await call('PATCH', '/rest/v1/transactions?id=eq.' + q(e.cloudId), { description: e.description || null, original_currency: e.originalCurrency, original_amount: U.num(e.originalAmount), usd_amount: U.num(e.usdAmount), rate_to_usd: rateToUsd(e), rate_usd_try: U.num(e.rateUsdTry) || null, rate_usd_syp: U.num(e.rateUsdSyp) || null, paid_from_row_usd: U.num(e.paidUsd), remaining_usd: U.num(e.remainingUsd) });
    if (e.syncDirty === token) delete e.syncDirty; p.touched.add(e.clientId);
    if (r.refused || !r.rows.length) { const wanted = U.moneyText(e.originalCurrency, e.originalAmount); for (const row of await byIds('transactions', TX, [e.cloudId])) takeTx(p, row, true); issue('لم يُحفظ تعديل شراء ' + (D.ops.client(e.clientId)?.name || '') + ' إلى ' + wanted + (r.refused ? ': ' + why(r.refused) : '') + '. أُعيد المبلغ الأصلي.'); }
  }
  /* deletes: ledger rows first, then customers left empty */
  for (const t of S.data.tombstones.slice().sort((a, b) => (a.table === 'customers') - (b.table === 'customers'))) {
    mine(t.id); const r = await call('PATCH', '/rest/v1/' + t.table + '?id=eq.' + q(t.id), t.table === 'transactions' ? { is_deleted: true, deleted_at: U.nowIso(), deleted_by: user } : { is_deleted: true });
    S.data.tombstones = S.data.tombstones.filter((x) => x !== t); p.grave.delete(t.id);
    if (!r.refused) continue;
    if (t.table === 'transactions') { for (const row of await byIds('transactions', TX, [t.id])) takeTx(p, row, true); issue('لم يُحذف شراء ' + U.moneyText(t.restore.originalCurrency, t.restore.originalAmount) + ' (' + (D.ops.client(t.restore.clientId)?.name || '') + '): ' + why(r.refused)); }
    else { for (const row of await byIds('customers', '*', [t.id])) takeCustomer(p, row); issue('لم يُحذف العميل ' + t.restore.name + ': ' + why(r.refused)); }
  }
}
function refuseEntry(p, e, msg) {
  p.touched.add(e.clientId); const c = D.ops.client(e.clientId);
  if (e.type === 'payment') { e.paymentStatusV195 = 'rejected'; e.paymentRejectionReasonV195 = msg; issue('دفعة ' + U.moneyText(e.originalCurrency, e.originalAmount) + ' من ' + (c?.name || '') + ' لم تُحتسب: ' + why(msg)); return; }
  if (/CUSTOMER_MISMATCH/.test(msg) && c) { const id = U.uuid(); Object.assign(c, { cloudId: '', remoteId: id, syncKey: 'client:' + id }); rerun = true; return; }
  if (e.syncError !== msg) issue('لم يُرفع شراء ' + U.moneyText(e.originalCurrency, e.originalAmount) + ' (' + (c?.name || '') + '): ' + why(msg) + '. باقٍ على هذا الجهاز.');
  e.syncError = msg; e.syncRetry = Date.now() + 36e5;
}
const productBody = (x, store) => ({ name: x.name, price: U.num(x.price), currency: x.currency, active: x.active !== false, updated_at: U.nowIso(), ...(cs().pos ? { category: String(x.cat || '').slice(0, 60), cost: U.num(x.cost) > 0 ? U.num(x.cost) : null, cost_currency: U.num(x.cost) > 0 ? x.costCur || x.currency : null, min_quantity: U.num(x.min) > 0 ? U.num(x.min) : null, track_quantity: !!x.track } : {}), store_id: store, barcode: String(x.barcode || ''), created_by_name: x.createdBy || '' });
async function pushCatalog(p, store, user) {
  const owner = cs().member?.role === 'owner';
  if (cs().storeDirty && owner) { const t = cs().storeDirty, s = S.data.shop; await call('PATCH', '/rest/v1/stores?id=eq.' + q(store), { name: s.name, phone: s.phone || null, village: s.village || null, pdf_footer: s.pdfFooter || null, updated_at: U.nowIso() }); if (cs().storeDirty === t) delete cs().storeDirty; }
  /* The barcode is unique per shop, so it decides whether this is a new row. */
  const goods = S.data.products.filter((r) => r.syncDirty), url = '/rest/v1/products?on_conflict=store_id,barcode'; if (!owner) for (const x of goods.splice(0)) delete x.syncDirty;
  for (const part of chunk(goods, 100)) {
    const a = part.map((x) => ({ x, t: x.syncDirty, body: productBody(x, store) }));
    const r = await call('POST', url, a.length === 1 ? a[0].body : a.map((i) => i.body)), by = new Map(r.rows.map((w) => [String(w.barcode), w]));
    for (const i of a) {
      const one = !r.refused || a.length === 1 ? r : await call('POST', url, i.body), row = one === r ? by.get(i.body.barcode) : one.rows[0]; if (i.x.syncDirty === i.t) delete i.x.syncDirty;
      if (one.refused) issue('لم يُحفظ المنتج ' + i.x.name + ': ' + why(one.refused)); else if (row) i.x.remoteId = row.id;
    }
  }
  if (goods.length) D.goods?.changed();
  /* Goods that left with an invoice are written before the invoice, so whoever sees it can also take it back. */
  await D.share?.push(store, 3);
  for (const inv of S.data.invoices.filter((r) => r.syncDirty && !isHeld(r.id))) {
    const c = D.ops.client(inv.clientId); if (!c?.cloudId) continue; const t = inv.syncDirty;
    const r = await call('POST', '/rest/v1/invoices?on_conflict=id', { id: inv.remoteId, store_id: store, customer_id: c.cloudId, invoice_number: inv.number, status: inv.status, note: inv.note || '', total_usd: U.num(inv.totals.USD), total_try: U.num(inv.totals.TRY), ...(inv.totals.SYP ? { total_syp: U.num(inv.totals.SYP) } : {}), recorded_by: user, recorded_by_name: inv.createdBy || '', created_at: inv.createdAt, updated_at: U.nowIso() });
    if (r.refused) { if (!inv.syncError) issue('لم تُرفع الفاتورة ' + inv.number + ': ' + why(r.refused)); inv.syncError = r.refused; continue; }
    if (inv.status === 'active' && inv.items.length) await call('POST', '/rest/v1/invoice_items?on_conflict=id', inv.items.map((i) => { if (!i.remoteId) i.remoteId = U.uuid(); return { id: i.remoteId, store_id: store, invoice_id: inv.remoteId, product_id: D.ops.product(i.productId)?.remoteId || null, barcode_snapshot: i.barcode || '', product_name_snapshot: i.name || '', unit_price: U.num(i.unitPrice), currency: i.currency, quantity: U.num(i.qty), line_total: U.round2(U.num(i.unitPrice) * U.num(i.qty)), created_at: inv.createdAt }; }));
    delete inv.syncError; if (inv.syncDirty === t) delete inv.syncDirty;
  }
}
function whatsapp(e) { const w = S.data.cloud.whatsapp, c = D.ops.client(e.clientId); if (w?.enabled && c?.whatsappOptIn && Date.now() - L.at(e) < DAY) request('POST', '/functions/v1/send-whatsapp', { transaction_id: e.cloudId }); }

/* Version 1.x kept a strict queue that one refused edit could block for good. Its waiting changes move to the new marks:
   recent ones are sent, old ledger edits are listed for the shop to check instead of being applied late. */
function adoptOldQueue() {
  const old = S.data.cloud.pending; if (!old?.length) return; S.data.cloud.pending = [];
  for (const op of old) {
    const m = /^\/rest\/v1\/(\w+)\?id=eq\.([^&]+)/.exec(op.path || ''), table = m?.[1] || (/^\/rest\/v1\/(\w+)/.exec(op.path || '') || [])[1], id = m ? decodeURIComponent(m[2]) : op.body?.id;
    const recent = Date.now() - ms(op.at) < DAY, b = op.body || {};
    if (table === 'products') { const x = S.data.products.find((r) => r.remoteId === id); if (x) D.ops.mark(x); }
    else if (table === 'invoices') { const x = D.ops.invoiceByRemote(id); if (x) D.ops.mark(x); }
    else if (table === 'stores') cs().storeDirty = U.uid('ED');
    else if (table === 'customers' && op.method === 'PATCH') { const c = S.data.clients.find((x) => (x.cloudId || x.remoteId) === id); if (b.is_deleted) { if (!c) S.data.tombstones.push({ table, id, at: op.at, restore: { name: b.name || '' } }); } else if (c && recent) D.ops.mark(c); }
    else if (table === 'transactions' && op.method === 'PATCH') {
      const e = S.data.entries.find((x) => (x.cloudId || x.remoteId) === id); if (!e) continue; const who = D.ops.client(e.clientId)?.name || '';
      const now = U.moneyText(e.originalCurrency, e.originalAmount);
      if (b.is_deleted) { if (recent) { S.data.entries = S.data.entries.filter((x) => x !== e); S.data.tombstones.push({ table, id, at: op.at, restore: { ...e } }); L.changed(e.clientId); } else issue('طلب حذف قديم لم يصل للسيرفر: شراء ' + who + ' ' + now + '. راجعه.'); }
      else if (U.cents(b.original_amount) !== U.cents(e.originalAmount) || b.original_currency !== e.originalCurrency || (b.description || '') !== (e.description || '')) {
        if (recent) { Object.assign(e, { originalAmount: U.num(b.original_amount), originalCurrency: b.original_currency, description: b.description || 'شراء', usdAmount: U.num(b.usd_amount) }); D.ops.mark(e); L.changed(e.clientId); }
        else issue('تعديل قديم لم يصل للسيرفر: شراء ' + who + ' من ' + now + ' إلى ' + U.moneyText(b.original_currency, b.original_amount) + '. راجعه.');
      }
    }
  }
  S.touch();
}

/* A phone that has just joined a shop holds nothing yet. The screens say the book is on its way instead of showing an empty one. */
const first = () => S.linked() && !cs().lastSuccess && !S.data.clients.length && !S.data.entries.length;

/* ---- one pass ---- */
let running = null, short = false, rerun = false, timer = null, streaming = '';
async function membership(user) {
  const c = cs(), store = c.storeId || S.data.cloud.storeId;
  if (store) {
    const all = await getAll('/rest/v1/store_members?select=*&store_id=eq.' + q(store)), me = all.find((m) => m.user_id === user);
    if (!me) { net.error = 'OUT'; return null; } /* never moves this book to another shop by itself */
    c.member = me; S.data.cloud.members = all; return { store, me };
  }
  const mine = await getAll('/rest/v1/store_members?select=*&user_id=eq.' + q(user)); if (mine.length !== 1) { net.error = 'OUT'; return null; }
  c.member = mine[0]; return { store: mine[0].store_id, me: mine[0] };
}
async function onePass(opts) {
  const s = session(); if (!s.signedIn || !s.userId) { net.online = false; net.error = 'AUTH'; return false; }
  const c = cs(), before = JSON.stringify([S.data.shop, c.member, S.data.cloud.members?.length]);
  try {
    const m = await membership(s.userId); if (!m) return false;
    Object.assign(c, { storeId: m.store, userId: s.userId, linked: true }); Object.assign(S.data.cloud, { linked: true, storeId: m.store, userId: s.userId, role: m.me.role, displayName: m.me.display_name });
    adoptOldQueue(); if (!opts.clientId) await D.share?.open(m.store, !!opts.full);
    const p = pass(), full = !!opts.full || !c.curT || !c.curC || c.engine !== ENGINE || c.needFull || Date.now() - U.num(c.lastFull) > FULL_EVERY || p.oldC.length > 0 || p.oldE.length > 0;
    if (!opts.pushOnly || full) await pull(p, m.store, full);
    refreshLedger(p); const n0 = pendingCount(); await push(p, m.store, s.userId, opts); refreshLedger(p); if (pendingCount() !== n0) p.dirty = true;
    if (!opts.clientId) await D.share?.pass(m.store, { full, deep: p.deep });
    if (full || Date.now() - U.num(c.lastStore) > 6e5) await storeInfo(m.store);
    if (full) { c.engine = ENGINE; delete c.needFull; }
    const at = U.nowIso(); Object.assign(c, { lastSuccess: at, lastError: '', version: ENGINE }); Object.assign(S.data.cloud, { online: true, lastSyncAt: at, lastError: '' });
    net.online = true; net.error = ''; if (p.added && !opts.quiet) D.native?.snapshot();
    /* Nothing is written to the phone when nothing changed. */
    const changed = p.clients || p.added || p.dirty || before !== JSON.stringify([S.data.shop, c.member, S.data.cloud.members?.length]) || full;
    if (changed || opts.clientId) S.touch(); if (!opts.clientId) await verifyPending(); beat(m.store, s.userId); stream(m.store + (c.pos ? '+pos' : '')); return true;
  } catch (e) { if (!(e instanceof Stop)) console.error(e); net.online = false; net.error = e.code || 'NET'; c.lastError = net.error; S.data.cloud.online = false; return false; }
}
function run(opts) {
  opts = opts || {}; if (running) { if (short) return running.then(() => run(opts)); rerun = true; return running; }
  const fresh = first(); net.busy = true; net.got = 0; tell();
  running = onePass(opts).then((ok) => { running = null; net.busy = false; if (fresh && ok && S.data.entries.length) D.ui?.toast?.('وصل دفتر المتجر: ' + U.nClients(S.data.clients.length) + ' و' + U.nOps(S.data.entries.length), { good: true }); if (rerun) { rerun = false; schedule(500); } tell(); S.rev++; D.ui?.refresh?.(); return ok; });
  return running;
}
/* Products that the day book speaks of and this device has not seen yet. */
async function newGoods(ids) { const at = shelfIndex(), miss = ids.filter((id) => id && !at.id.has(id)); if (miss.length) { for (const r of await byIds('products', '*', [...new Set(miss)])) takeProduct(r, at); D.goods?.changed(); S.touch(); } }
/* A short turn on the same line for the day book alone, so that a busy shop does not read the whole ledger again after every sale. */
async function turn(work) {
  while (running) await running; const s = session(); if (!S.linked() || !s.signedIn || !cs().storeId) return false;
  short = true; running = work(cs().storeId).then(() => { net.online = true; net.error = ''; return true; }, (e) => { if (!(e instanceof Stop)) console.error(e); net.online = false; net.error = e.code || 'NET'; return false; }).then((ok) => { running = null; short = false; if (rerun) { rerun = false; schedule(500); } tell(); return ok; });
  return running;
}
/* Waits for a quiet moment: network work never competes with a tap or typing. */
let heldSince = 0;
function schedule(delay = 900) {
  if (!S.linked()) return; clearTimeout(timer);
  timer = setTimeout(function fire() {
    if (document.hidden) return; const now = Date.now(), left = Math.max(0, ...[...held.values()].map((t) => t - now));
    /* While a purchase can still be undone, wait for it (15 seconds at most in a busy hour). */
    if (left > 0) { heldSince = heldSince || now; if (now - heldSince < 15000) { timer = setTimeout(fire, left + 60); return; } } heldSince = 0;
    if (now - (D.ui?.lastTouch || 0) < 700 && !first()) { timer = setTimeout(fire, 350); return; } run();
  }, Math.max(150, delay));
}
const hold = (id, msec) => { held.set(id, Date.now() + msec); setTimeout(() => held.delete(id), msec + 50); };
async function storeInfo(store) {
  const r = (await call('GET', '/rest/v1/stores?select=*&id=eq.' + q(store))).rows[0]; if (!r) return; cs().lastStore = Date.now();
  Object.assign(S.data.cloud, { storeName: r.name, inviteCode: r.invite_code || '', whatsapp: { enabled: !!r.whatsapp_enabled, phoneNumberId: r.whatsapp_phone_number_id || '', purchaseTemplate: r.whatsapp_template_purchase || 'purchase_registered', paymentTemplate: r.whatsapp_template_payment || 'payment_received', language: r.whatsapp_template_language || 'ar' } });
  if (!cs().storeDirty) put(S.data.shop, { name: r.name || S.data.shop.name, phone: r.phone || S.data.shop.phone, village: r.village || S.data.shop.village, pdfFooter: r.pdf_footer || S.data.shop.pdfFooter });
}

/* ---- payments: counted only after the server's receipt ---- */
const attempts = () => (S.data.paymentAttemptsV195 = Array.isArray(S.data.paymentAttemptsV195) ? S.data.paymentAttemptsV195 : []);
const waitingPayments = (clientId) => attempts().filter((a) => a.status === 'pending' && (!clientId || a.clientId === clientId));
function free(clientId, cur) { return U.round2(L.of(clientId).due[cur] - waitingPayments(clientId).filter((a) => a.currency === cur).reduce((s, a) => s + a.amount, 0)); }
const payErr = (m) => (/EXCEEDS_DEBT/.test(m) ? 'الدفعة أكبر من الدين المسجل على السيرفر. ربما سجّلها شريكك قبل قليل.' : /STALE|EXISTING_REVIEW/.test(m) ? 'على السيرفر حركة أحدث من هذه الدفعة. حدّث المزامنة ثم أعد التسجيل.' : /NOT_AUTHORIZED/.test(m) ? 'حسابك لا يملك صلاحية تسجيل الدفعات.' : /KEY_CONFLICT/.test(m) ? 'سُجلت دفعة أخرى بنفس الهوية. راجع سجل العميل.' : /INVALID_AMOUNT/.test(m) ? 'مبلغ الدفعة غير صحيح.' : 'رفض السيرفر الدفعة.');
function booked(a, row) {
  let e = S.data.entries.find((x) => x.cloudId === row.id || x.remoteId === row.id || x.operationKey === a.key); const isNew = !e;
  if (isNew) { e = { id: a.localId }; S.data.entries.push(e); }
  const usd = U.num(row.usd_amount);
  Object.assign(e, { clientId: a.clientId, type: 'payment', date: U.dayKey(row.created_at), createdAt: row.created_at, description: row.description || 'دفعة', originalAmount: U.num(row.original_amount), originalCurrency: row.original_currency, usdAmount: usd, ...worth(row), paidUsd: usd, remainingUsd: 0, allocations: [], cloudId: row.id, remoteId: row.id, syncKey: row.source_key, operationKey: a.key, createdBy: row.recorded_by_name || S.currentAccount()?.name || '', authMethod: row.auth_method || a.authMethod, paymentStatusV195: 'confirmed' });
  delete e.paymentRejectionReasonV195; a.status = 'confirmed'; a.confirmedId = row.id; mine(row.id); L.changed(a.clientId); L.compat(a.clientId);
  if (a.deferredId) S.data.deferred = S.data.deferred.filter((x) => x.id !== a.deferredId);
  if (isNew) { S.audit('تسجيل دفعة مؤكدة', (D.ops.client(a.clientId)?.name || '') + ' — ' + U.moneyText(a.currency, a.amount)); D.native?.snapshot(); whatsapp(e); }
  S.touch(); return e;
}
/* A server that has not been given the new rules answers that it knows no such function. */
const OLD_SERVER = 'السيرفر لم يُحدّث بعد لهذه الميزة. تواصل مع الإدارة.', missing = (m) => /PGRST202|could not find the function|function not found/i.test(m);
async function send(a) {
  /* The first of the two asks for a Turkish rate, also for dollars; the second takes pounds, and dollars without any rate. */
  const old = a.currency === 'TRY' || (a.currency === 'USD' && a.rateUsdTry > 0), t0 = Date.now();
  const r = await request('POST', '/rest/v1/rpc/debt_record_payment_v19' + (old ? '5' : '6'), { p_store: a.storeId, p_customer: a.customerId, p_operation_id: a.remoteId, p_source_key: a.sourceKey, p_currency: a.currency, p_amount: a.amount, ...(old ? { p_rate_usd_try: a.rateUsdTry } : { p_rate_usd_syp: U.num(a.rateUsdSyp) || null }), p_auth_method: a.authMethod });
  if (r.ok) { const row = Array.isArray(r.data) ? r.data[0] : r.data; if (row?.id && row.customer_id === a.customerId && row.original_currency === a.currency && U.cents(row.original_amount) === U.cents(a.amount)) { if (ms(row.created_at) > t0 - 6e5) clockFrom({ updated_at: row.created_at }, t0); return { ok: true, entry: booked(a, row) }; } }
  const m = reason(r); if (/PAYMENT_/.test(m) || missing(m)) { a.status = 'rejected'; a.error = m; S.touch(); return { ok: false, error: missing(m) ? OLD_SERVER : payErr(m), rejected: true }; }
  a.error = m || 'NET'; S.touch(); return { ok: false, waiting: true };
}
async function pay(p) {
  const c = D.ops.client(p.clientId), amount = U.round2(p.amount), cur = p.currency, no = (error, x) => ({ ok: false, error, ...(x || {}) });
  if (!S.can('payment')) return no('حسابك لا يسمح بتسجيل الدفعات.'); if (!c) return no('اختر العميل.');
  if (!(amount > 0) || !U.CURS.includes(cur)) return no('اكتب المبلغ.'); if (!S.hasRate(cur)) return no('سجّل سعر الصرف أولًا.', { needRate: cur });
  const dup = S.data.entries.find((e) => e.operationKey === p.opKey); if (dup) return { ok: true, entry: dup, repeated: true };
  if (amount > free(c.id, cur)) return no('الدفعة أكبر من الدين بهذه العملة.');
  if (!S.linked()) {
    const w = D.ops.amounts(amount, cur), e = { id: U.uid('PAY'), clientId: c.id, type: 'payment', date: U.today(), createdAt: D.ops.stampNow(), description: 'دفعة', originalAmount: amount, originalCurrency: cur, ...w, paidUsd: w.usdAmount, remainingUsd: 0, allocations: [], createdBy: S.currentAccount()?.name || '', authMethod: p.auth || 'pin', operationKey: p.opKey };
    if (L.at(e) < L.lastAt(c.id)) e.createdAt = new Date(L.lastAt(c.id) + 1).toISOString();
    S.data.entries.push(e); if (p.deferredId) S.data.deferred = S.data.deferred.filter((x) => x.id !== p.deferredId);
    L.changed(c.id); L.compat(c.id); D.ops.done('تسجيل دفعة', c.name + ' — ' + U.moneyText(cur, amount), 'payment'); return { ok: true, entry: e };
  }
  const s = session(); if (!s.signedIn || !s.userId) return no('انتهى دخول هذا الجهاز إلى المتجر. سجّل الدخول من صفحة المزامنة.', { needLogin: true });
  const remoteId = U.uuid(), a = { key: p.opKey, localId: U.uid('PAY'), remoteId, sourceKey: 'entry:' + remoteId, clientId: c.id, customerId: c.cloudId || c.remoteId, storeId: cs().storeId || S.data.cloud.storeId, amount, currency: cur, rateUsdTry: S.rate('TRY'), rateUsdSyp: S.rate('SYP'), authMethod: p.auth || 'pin', accountId: S.account, userId: s.userId, status: 'pending', startedAt: U.nowIso(), deferredId: p.deferredId || '' };
  attempts().push(a); S.touch(); S.flush();
  /* Rows of this customer still on the phone go up first, so the server knows the debt the payment settles. */
  if (!c.cloudId || L.rows(c.id).some((e) => !e.cloudId && L.isDebt(e))) { while (running) await running; const ok = await run({ clientId: c.id, pushOnly: true, quiet: true }); if (!ok || !c.cloudId) return { ok: false, waiting: true, attempt: a }; a.customerId = c.cloudId; }
  const r = await send(a); if (r.ok || r.rejected) schedule(400); return { ...r, attempt: a };
}
/* A Turkish balance into dollars. In a shared shop the server does it, both rows or neither, and only on the balance the person saw. */
async function convert(p) {
  const c = D.ops.client(p.clientId), no = (error, x) => ({ ok: false, error, ...(x || {}) }), moved = () => no('تغيّر رصيده التركي قبل قليل. راجع المبلغ الجديد ثم أكّد.', { moved: true });
  if (!S.storeOwner()) return no('تحويل الرصيد متاح لصاحب المحل.'); if (!c) return no('العميل غير موجود.');
  if (waitingPayments(c.id).length) return no('عليه دفعة بانتظار الاتصال. انتظر تأكيدها ثم حوّل الرصيد.');
  const same = () => { const x = D.ops.fxQuote(c.id, p.rate); return x && x.amount === p.amount ? x : null; };
  if (!S.linked()) { const q = same(); return q ? D.ops.fxLocal(c.id, q, p.key, p.auth) : moved(); }
  const s = session(); if (!s.signedIn || !s.userId) return no('انتهى دخول هذا الجهاز إلى المتجر. سجّل الدخول من صفحة المزامنة.', { needLogin: true });
  const lost = no('لا يوجد اتصال. جرّب مرة ثانية، ولن يتكرر التحويل.', { lost: true }), here = () => S.data.entries.some((e) => e.syncKey === L.FX + p.key + ':USD');
  while (running) await running; if (!(await run({ quiet: true }))) return lost;
  /* An earlier try may have reached the server while its answer was lost on the way. */
  if (!here()) {
    const q = same(); if (!q) return moved(); if (L.rows(c.id).some((e) => !e.cloudId && e.paymentStatusV195 !== 'rejected' && !e.archived)) return no('لهذا العميل حركة لم تصل للسيرفر بعد. حدّث المزامنة ثم أعد المحاولة.');
    const r = await request('POST', '/rest/v1/rpc/debt_convert_v196', { p_store: cs().storeId, p_customer: c.cloudId, p_id: p.key, p_amount: q.amount, p_rate: q.rate, p_usd: q.usd });
    if (!r.ok) { const m = reason(r); if (/FX_STALE/.test(m)) { await run({ quiet: true }); return moved(); } return /FX_UNAUTHORIZED/.test(m) ? no('تحويل الرصيد متاح لصاحب المحل.') : missing(m) ? no(OLD_SERVER) : refused(r) ? no('رفض السيرفر التحويل ولم يتغيّر الرصيد.') : lost; }
    while (running) await running; await run({ quiet: true });
  }
  S.audit('تحويل رصيد', c.name + ' — ' + U.moneyText('TRY', p.amount) + ' ← ' + U.moneyText('USD', p.usd)); D.native?.snapshot(); S.touch(); return { ok: true, usd: p.usd, late: !here() };
}
/* Every Turkish balance of the shop at one rate. One customer after the other, each of them whole or not at all; one that could not be turned is left as
   it was and named. keys: customer -> key, kept by whoever asks, so that a second try never converts twice. */
async function convertAll(p) {
  const out = { ok: true, done: 0, usd: 0, left: [] }, list = S.data.clients.filter((c) => L.of(c.id).due.TRY > 0), no = (error, x) => ({ ...out, ok: false, error, ...(x || {}) });
  if (!S.storeOwner()) return no('تحويل الرصيد متاح لصاحب المحل.');
  if (!S.linked()) { for (const c of list) { const q = D.ops.fxQuote(c.id, p.rate), r = q ? D.ops.fxLocal(c.id, q, p.keys[c.id] = p.keys[c.id] || U.uuid(), p.auth) : { ok: false }; if (r.ok) { out.done++; out.usd = U.round2(out.usd + q.usd); } else out.left.push(c.name); p.step?.(out.done, list.length); } return out; }
  const s = session(), lost = 'انقطع الاتصال. جرّب مرة ثانية ويكمل من حيث وقف.'; if (!s.signedIn || !s.userId) return no('انتهى دخول هذا الجهاز إلى المتجر. سجّل الدخول من صفحة المزامنة.', { needLogin: true });
  while (running) await running; if (!(await run({ quiet: true }))) return no(lost, { lost: true }); let cut = false;
  for (const c of S.data.clients.filter((x) => L.of(x.id).due.TRY > 0)) {
    const q = D.ops.fxQuote(c.id, p.rate); if (!q || waitingPayments(c.id).length || L.rows(c.id).some((e) => !e.cloudId && e.paymentStatusV195 !== 'rejected' && !e.archived)) { out.left.push(c.name); continue; }
    const r = await request('POST', '/rest/v1/rpc/debt_convert_v196', { p_store: cs().storeId, p_customer: c.cloudId, p_id: p.keys[c.id] = p.keys[c.id] || U.uuid(), p_amount: q.amount, p_rate: q.rate, p_usd: q.usd });
    if (r.ok) { out.done++; out.usd = U.round2(out.usd + q.usd); } else if (missing(reason(r))) return no(OLD_SERVER); else if (refused(r)) out.left.push(c.name); else { cut = true; break; }
    p.step?.(out.done, list.length);
  }
  while (running) await running; await run({ quiet: true }); D.native?.snapshot();
  if (out.done) S.audit('تحويل التركي كله', U.nClients(out.done) + ' ← ' + U.moneyText('USD', out.usd)); S.touch(); return cut ? no(lost, { lost: true }) : out;
}
/* Liras that were pounds, from a day on. In a shared shop the server does it, all or none, and only on what the owner saw. */
const sent = new Map();
async function relabel(p) {
  const no = (error, x) => ({ ok: false, error, ...(x || {}) }), say = (n) => { S.audit('تصحيح العملة', U.fmt(n) + ' حركة من ' + U.dmy(p.day) + ': من تركي إلى سوري'); D.native?.snapshot(); S.touch(); };
  if (!S.storeOwner()) return no('تصحيح العملة متاح لصاحب المحل.'); if (!S.hasRate('SYP')) return no('سجّل سعر الدولار بالسوري أولًا.', { needRate: 'SYP' });
  const same = () => { const x = D.ops.liraPlan(p.day); return x.rows.length === p.n && U.cents(x.total) === U.cents(p.total) ? x : null; }, moved = () => no('تغيّرت الحركات قبل قليل. راجع العدد الجديد ثم أكّد.', { moved: true });
  if (!S.linked()) { const x = same(); if (!x) return moved(); const r = D.ops.relabelLocal(x); if (r.ok) say(r.n); return r; }
  const s = session(); if (!s.signedIn || !s.userId) return no('انتهى دخول هذا الجهاز إلى المتجر. سجّل الدخول من صفحة المزامنة.', { needLogin: true });
  const lost = no('لا يوجد اتصال. جرّب مرة ثانية، ولن يتكرر التصحيح.', { lost: true }); while (running) await running; if (!(await run({ quiet: true }))) return lost;
  /* An earlier try may have been done while its answer was lost on the way: the very same order goes again, and the server knows it by its key. */
  let body = sent.get(p.key); if (!body) {
    const x = same(); if (!x) return moved(); if (x.rows.some((e) => !e.cloudId)) return no('بعض الحركات لم تصل للسيرفر بعد. حدّث المزامنة ثم أعد المحاولة.');
    body = { p_store: cs().storeId, p_id: p.key, p_since: x.since, p_customers: x.clients.map((c) => c.cloudId), p_rate: S.rate('SYP'), p_count: x.rows.length, p_total: x.total };
  }
  const r = await request('POST', '/rest/v1/rpc/debt_relabel_v198', body); sent.delete(p.key);
  if (!r.ok) { const m = reason(r); if (/RELABEL_STALE/.test(m)) { await run({ quiet: true }); return moved(); } return /RELABEL_UNAUTHORIZED/.test(m) ? no('تصحيح العملة متاح لصاحب المحل.') : missing(m) ? no(OLD_SERVER) : refused(r) ? no('رفض السيرفر التصحيح ولم يتغيّر شيء.') : (sent.set(p.key, body), lost); }
  while (running) await running; await run({ quiet: true }); say(body.p_count); return { ok: true, n: body.p_count };
}
let verifying = false;
async function verifyPending() {
  if (verifying || !S.account) return; verifying = true;
  try {
    for (const a of waitingPayments()) {
      if (session().userId !== a.userId || Date.now() - ms(a.startedAt) < 3000) continue; const c = D.ops.client(a.clientId); if (!c?.cloudId) continue; a.customerId = c.cloudId;
      const r = await send(a); if (r.ok) D.ui?.toast?.('تأكدت دفعة ' + c.name + ' ' + U.moneyText(a.currency, a.amount), { good: true }); else if (r.rejected) issue('دفعة ' + U.moneyText(a.currency, a.amount) + ' من ' + c.name + ' لم تُسجّل: ' + r.error); else break;
    }
    const old = Date.now() - 30 * DAY; S.data.paymentAttemptsV195 = attempts().filter((a) => a.status === 'pending' || ms(a.startedAt) > old);
  } finally { verifying = false; }
}
/* A payment that never reached the server can be dropped; the server answers whether it did. */
async function cancelPayment(key) { const a = attempts().find((x) => x.key === key); if (!a) return { ok: true }; const r = await request('GET', '/rest/v1/transactions?select=id&id=eq.' + q(a.remoteId)); if (!r.ok) return { ok: false, error: 'لا يوجد اتصال للتأكد من السيرفر.' }; if (r.data?.length) { await send(a); return { ok: false, error: 'وصلت الدفعة للسيرفر وسُجّلت.' }; } a.status = 'cancelled'; S.touch(); return { ok: true }; }

/* ---- live updates and presence ---- */
const own = new Map(); const mine = (id) => { own.set(id, Date.now()); if (own.size > 300) own.delete(own.keys().next().value); };
function stream(store) { if (streaming === store || !S.native()?.cloudRealtimeStart) return; streaming = store; try { S.native().cloudRealtimeStart(store.split('+')[0], store.split('+')[1] || ''); } catch (_e) { streaming = ''; } }
window.onCloudRealtimeEvent = function (type, payload) {
  if (type === 'connected' || type === 'disconnected' || type === 'error') { const on = type === 'connected'; if (net.realtime !== on) { net.realtime = on; stale = true; D.share?.missed(); tell(); if (on && Date.now() - ms(cs().lastSuccess) > 15000) schedule(400); } return; }
  let d = {}; try { const m = JSON.parse(payload || '{}'); d = m.payload?.data || m; } catch (_e) {}
  const row = d.record || {}, id = row.id || d.id;
  if (d.table === 'store_members') { const a = S.data.cloud.members, i = a.findIndex((m) => m.id === id); if (i >= 0 && row.user_id) { a[i] = { ...a[i], ...row }; if (row.user_id === cs().userId) cs().member = { ...cs().member, ...row }; tell(); } return; }
  if (/^pos_/.test(d.table || '')) { D.share?.heard(d.table, row); return; }
  if (id && Date.now() - (own.get(id) || 0) < 20000) return;
  /* A product that came whole with the news needs no question. */
  if (d.table === 'products' && row.id && row.name && row.currency && row.price !== undefined) { const n = S.data.products.length; if (takeProduct(row, shelfIndex()) || S.data.products.length !== n) { D.goods?.changed(); S.touch(); D.ui?.refresh?.(); } return; }
  if (d.table === 'products') cs().wantProducts = true; if (d.table === 'invoices' || d.table === 'invoice_items') cs().wantInvoices = true;
  if (!document.hidden) schedule(350); else rerun = true;
};
let lastBeat = 0;
function beat(store, user) { if (Date.now() - lastBeat < 55000 || document.hidden) return; lastBeat = Date.now(); request('PATCH', '/rest/v1/store_members?store_id=eq.' + q(store) + '&user_id=eq.' + q(user), { last_seen_at: U.nowIso(), app_version: ENGINE }); }
const online = (m) => m.user_id === cs().userId || Date.now() - ms(m.last_seen_at) < 150000;

/* ---- joining a shop ---- */
const authErr = (r) => { const m = reason(r); return /Invalid login/i.test(m) ? 'البريد أو كلمة المرور غير صحيحة.' : /registered|exists/i.test(m) ? 'هذا البريد مسجل من قبل. استخدم تسجيل الدخول.' : /invalid invite/i.test(m) ? 'كود المتجر غير صحيح.' : /TIMEOUT|resolve host|connect/i.test(m) ? 'لا يوجد اتصال بالإنترنت.' : /password/i.test(m) ? 'كلمة المرور قصيرة، اكتب 6 أحرف أو أكثر.' : /email/i.test(m) ? 'البريد الإلكتروني غير صحيح.' : 'تعذر الاتصال بالمتجر. حاول مرة أخرى.'; };
async function signIn(mode, email, password) {
  let r = await auth(mode, email, password); if (!r.ok && mode === 'signup' && /registered|exists/i.test(reason(r))) r = await auth('signin', email, password);
  if (!r.ok) return { ok: false, error: authErr(r) }; if (r.needsEmailConfirmation && !r.signedIn) return { ok: false, confirmEmail: true, error: 'أرسلنا رسالة تأكيد إلى بريدك. أكّدها ثم اضغط «لدي حساب».' };
  return { ok: true, userId: r.userId || session().userId };
}
async function link(d) {
  const s = await signIn(d.mode, String(d.email).trim(), d.password); if (!s.ok) return s;
  const r = await request('POST', '/rest/v1/rpc/' + (d.join ? 'join_store' : 'create_store'), d.join ? { p_invite_code: U.latin(d.code).toUpperCase(), p_display_name: d.name } : { p_name: d.storeName, p_display_name: d.name });
  if (!r.ok) return { ok: false, error: authErr(r) }; const row = Array.isArray(r.data) ? r.data[0] : r.data, store = d.join ? row?.store_id : row?.id; if (!store) return { ok: false, error: 'تعذر تحديد المتجر.' };
  attach(store, s.userId, d.email); return { ok: true, store };
}
/* A book brought over from another device, or from the first app, may belong to a shared shop. Here it works on its own, and remembers which
   shop that was, until its owner signs in to it again or says that the book stays on this device. */
const former = () => (!S.linked() && S.data.cloudWas?.storeId ? S.data.cloudWas : null);
/* What the other shop's server called these rows means nothing to a new one: there every row would look sent already, and then deleted.
   Payments that still waited for an answer were handed over in the shop all the same, so they count. */
function unname() {
  const d = S.data;
  for (const a of attempts()) {
    if (a.status !== 'pending') continue; a.status = 'confirmed'; const c = D.ops.client(a.clientId), w = c && !d.entries.some((e) => e.operationKey === a.key) && D.ops.amounts(a.amount, a.currency);
    if (w) d.entries.push({ id: a.localId || U.uid('PAY'), clientId: a.clientId, type: 'payment', date: U.dayKey(a.startedAt), createdAt: a.startedAt || U.nowIso(), description: 'دفعة', originalAmount: a.amount, originalCurrency: a.currency, ...w, paidUsd: w.usdAmount, remainingUsd: 0, allocations: [], createdBy: d.accounts.find((x) => x.id === a.accountId)?.name || '', authMethod: a.authMethod || 'pin', operationKey: a.key });
  }
  for (const c of d.clients) { for (const k of ['cloudId', 'remoteId', 'syncKey', 'syncError', 'goneFromServer']) delete c[k]; c.restoreLegacy = true; }
  for (const e of d.entries) { const fx = L.isFx(e) ? e.syncKey : ''; for (const k of ['cloudId', 'remoteId', 'syncKey', 'syncError', 'syncRetry', 'invoiceRemoteId']) delete e[k]; if (e.paymentStatusV195 !== 'rejected') delete e.paymentStatusV195; if (fx) { e.remoteId = U.uuid(); e.syncKey = fx; } else e.restoreLegacy = true; }
  for (const x of d.products) { delete x.remoteId; D.ops.mark(x); } for (const i of d.invoices) { i.remoteId = U.uuid(); for (const t of i.items) delete t.remoteId; D.ops.mark(i); }
  for (const a of d.accounts) delete a.remoteUserId; d.tombstones = []; L.changed();
}
function stayHere() { if (!former()) return; unname(); delete S.data.cloudWas; S.audit('الدفتر على هذا الجهاز فقط', ''); S.touch(); }
async function rejoin(email, password) {
  const w = former(); if (!w) return { ok: false, error: 'لا يوجد متجر سابق لهذا الدفتر.' }; const s = await signIn('signin', String(email).trim(), password); if (!s.ok) return s;
  const r = await request('GET', '/rest/v1/store_members?select=id&store_id=eq.' + q(w.storeId) + '&user_id=eq.' + q(s.userId)); if (!r.ok) return { ok: false, error: authErr(r) };
  if (!r.data?.length) return { ok: false, error: 'هذا الحساب ليس عضوًا في المتجر الذي كان عليه هذا الدفتر.' }; attach(w.storeId, s.userId, email); return { ok: true };
}
function attach(store, user, email) {
  const w = S.data.cloudWas, at = S.linked() ? cs().storeId || S.data.cloud.storeId : w?.storeId || '', same = at === store; if (!same && (at || S.data.entries.some((e) => e.cloudId) || S.data.clients.some((c) => c.cloudId))) unname();
  delete S.data.cloudWas; if (same && w) S.data.tombstones = [...(w.tombstones || []), ...S.data.tombstones];
  S.data.cloudSync = { storeId: store, userId: user, linked: true, needFull: true }; Object.assign(S.data.cloud, { linked: true, storeId: store, userId: user, email: email || '', pending: (same && w?.pending) || [] });
  for (const e of S.data.entries) if (e.type === 'payment' && !e.cloudId && !e.paymentStatusV195) e.paymentStatusV195 = 'pending'; L.changed(); const a = S.currentAccount(); if (a) a.remoteUserId = user; S.touch();
}
async function relogin(email, password) { const s = await signIn('signin', email, password); if (!s.ok) return s; if (cs().userId && s.userId !== cs().userId) return { ok: false, error: 'هذا حساب آخر غير الحساب المرتبط بهذا الدفتر.' }; streaming = ''; const ok = await run({ full: true }); return ok ? { ok: true } : { ok: false, error: statusView().sub }; }
async function setMember(id, flags) { const r = await request('PATCH', '/rest/v1/store_members?id=eq.' + q(id), flags); if (!r.ok || !r.data?.length) return { ok: false, error: 'لم تُحفظ الصلاحيات.' }; const a = S.data.cloud.members, i = a.findIndex((m) => m.id === id); if (i >= 0) a[i] = r.data[0]; S.touch(); return { ok: true }; }
async function saveWhatsapp(v) { const r = await request('PATCH', '/rest/v1/stores?id=eq.' + q(cs().storeId), { whatsapp_enabled: !!v.enabled, whatsapp_phone_number_id: v.phoneNumberId || null, whatsapp_template_purchase: v.purchaseTemplate || 'purchase_registered', whatsapp_template_payment: v.paymentTemplate || 'payment_received', whatsapp_template_language: v.language || 'ar', updated_at: U.nowIso() }); if (!r.ok || !r.data?.length) return { ok: false, error: 'لم تُحفظ الإعدادات. حاول مرة أخرى.' }; await storeInfo(cs().storeId); S.touch(); return { ok: true }; }

/* ---- what the screens show ---- */
function pendingCount() {
  if (!S.linked()) return 0; const n = (a, f) => a.reduce((s, x) => s + (f(x) ? 1 : 0), 0), d = S.data;
  return n(d.entries, (e) => (!e.cloudId && e.paymentStatusV195 !== 'rejected') || e.syncDirty) + n(d.clients, (c) => !c.cloudId || c.syncDirty) + n(d.products, (x) => x.syncDirty) + n(d.invoices, (x) => x.syncDirty) + d.tombstones.length + waitingPayments().length + (D.share?.pending() || 0);
}
function statusView() {
  if (former()) return { state: 'auth', title: 'المتجر المشترك ينتظر دخولك', sub: 'سجّل الدخول ليعود التزامن مع شركائك' };
  if (!S.linked()) return { state: 'local', title: 'الدفتر على هذا الجهاز فقط', sub: 'اربطه ليعمل عليه شريكك من جهازه' };
  const n = pendingCount(), last = cs().lastSuccess ? 'آخر مزامنة ' + U.ago(cs().lastSuccess) : 'لم تكتمل أول مزامنة بعد';
  if (net.error === 'AUTH') return { state: 'auth', title: 'سجّل الدخول من جديد', sub: 'انتهى دخول هذا الجهاز إلى المتجر', n };
  if (net.error === 'OUT') return { state: 'auth', title: 'هذا الحساب خارج المتجر', sub: 'اطلب من صاحب المحل إضافتك من جديد', n };
  if (first()) return net.online ? { state: 'busy', first: true, title: 'نجلب دفتر المتجر', sub: net.got ? 'وصل ' + U.nOps(net.got) : 'أول مرة فقط، وقد تأخذ دقيقة', n: 0 } : { state: 'off', first: true, title: 'لا يوجد اتصال', sub: 'نجلب دفتر المتجر عند عودة الإنترنت', n: 0 };
  if (net.progress) return { state: 'busy', title: 'جاري رفع الدفتر', sub: U.fmt(net.progress.done) + ' من ' + U.fmt(net.progress.total), n };
  if (!net.online) return { state: 'off', title: n ? U.count(n, 'تغيير واحد بانتظار الاتصال', 'تغييران بانتظار الاتصال', 'تغييرات بانتظار الاتصال', 'تغييرًا بانتظار الاتصال') : 'لا يوجد اتصال', sub: 'العمل محفوظ على الجهاز ويُرفع تلقائيًا', n };
  if (n) return { state: 'wait', title: U.count(n, 'تغيير واحد يُرفع الآن', 'تغييران يُرفعان الآن', 'تغييرات تُرفع الآن', 'تغييرًا يُرفع الآن'), sub: last, n };
  return { state: 'ok', title: 'كل شيء مزامن', sub: last, n };
}
window.addEventListener('online', () => { net.online = true; schedule(300); });
window.addEventListener('offline', () => { net.online = false; net.error = net.error || 'NET'; tell(); });
document.addEventListener('visibilitychange', () => { if (!S.linked()) return; if (document.hidden) { try { S.native()?.cloudRealtimeStop?.(); } catch (_e) {} streaming = ''; } else { rerun = false; stale = true; D.share?.missed(); schedule(250); } });
setInterval(() => { if (document.hidden || !S.linked()) return; if (cs().storeId && cs().userId) beat(cs().storeId, cs().userId); if (Date.now() - ms(cs().lastSuccess) > 170000) schedule(0); }, 60000);

D.sync = { call, turn, newGoods, heldLeft, issue, why, stream: () => { streaming = ''; }, net, first, run, schedule, hold, isHeld, pay, convert, convertAll, relabel, free, waitingPayments, cancelPayment, verifyPending, link, attach, relogin, former, rejoin, stayHere, signIn, setMember, saveWhatsapp, statusView, pendingCount, online, session, request, onChange: (f) => watchers.push(f), dismissIssue: (id) => { cs().issues = (cs().issues || []).filter((x) => x.id !== id); S.touch(); }, issues: () => cs().issues || [], ENGINE };
})();
