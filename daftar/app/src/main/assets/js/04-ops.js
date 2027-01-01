/* Daftar 2.0 — every action that changes the book. Screens call these; nothing else writes to the data.
   Each returns {ok:true,...} or {ok:false,error}. Rows edited after upload carry syncDirty; deleted ones leave a tombstone. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger;
const no = (error, extra) => ({ ok: false, error, ...(extra || {}) });
const who = () => S.currentAccount()?.name || '';
/* One step to a row by its number, however many there are. The list is read again only when something was added or taken away. */
const index = (rows) => { let from = null, n = -1, rev = -1, m = null; return (id) => { const a = rows(); if (a !== from || a.length !== n || rev !== S.rev) { from = a; n = a.length; rev = S.rev; m = new Map(); for (const x of a) m.set(x.id, x); } return m.get(id) || null; }; };
const client = index(() => S.data.clients);
const entry = (id) => S.data.entries.find((e) => e.id === id) || null;
/* Time of a new row. In a linked shop it follows the server clock, so a phone with a wrong clock cannot shuffle the ledger. */
const stampNow = () => new Date(Date.now() + (S.linked() ? U.num(S.data.cloudSync?.clockOffset) : 0)).toISOString();
const mark = (row) => { row.syncDirty = U.uid('ED'); return row; };
const grave = (table, row) => { const id = row.cloudId || row.remoteId; if ((S.linked() || S.data.cloudWas) && id) S.data.tombstones.push({ table, id, at: U.nowIso(), restore: JSON.parse(JSON.stringify(row)) }); };
function done(action, detail, reason) { S.audit(action, detail); S.touch(); D.native?.snapshot(reason || 'record'); D.sync?.schedule(); }

/* ---- customers ---- */
function sameClient(name, phone, exceptId) {
  const n = U.fold(name), p = U.phoneIntl(phone);
  return S.data.clients.find((c) => c.id !== exceptId && (U.fold(c.name) === n || (p && U.phoneIntl(c.phone) === p))) || null;
}
function checkClient(d, exceptId) {
  const name = String(d.name || '').trim().replace(/\s+/g, ' '), phone = U.latin(d.phone).trim();
  if (!name) return no('اكتب اسم العميل.', { field: 'name' });
  if (d.area === 'outside' && !phone) return no('رقم الهاتف مطلوب للعميل من خارج القرية.', { field: 'phone' });
  const twin = sameClient(name, phone, exceptId);
  if (twin) return no(U.fold(twin.name) === U.fold(name) ? 'يوجد عميل بهذا الاسم.' : 'رقم الهاتف مسجل باسم ' + twin.name + '.', { field: U.fold(twin.name) === U.fold(name) ? 'name' : 'phone', twin: twin.id });
  return { ok: true, v: { name, phone, address: String(d.address || '').trim(), area: d.area === 'outside' ? 'outside' : 'inside', debtLimit: Math.max(0, U.num(d.debtLimit)), maxDays: Math.max(1, Math.round(U.num(d.maxDays))) || 30, pinned: !!d.pinned, whatsappOptIn: !!d.whatsappOptIn, whatsappNumber: U.latin(d.whatsappNumber).trim() } };
}
function addClient(d) {
  if (!S.can('clients')) return no('حسابك لا يسمح بإضافة العملاء.');
  const r = checkClient(d); if (!r.ok) return r;
  const remoteId = U.uuid();
  const c = { id: U.uid('CLI'), remoteId, syncKey: 'client:' + remoteId, ...r.v, notes: '', createdAt: stampNow(), createdBy: who() };
  S.data.clients.push(c); done('إضافة عميل', c.name, 'client'); return { ok: true, client: c };
}
function editClient(id, d) {
  const c = client(id); if (!c) return no('العميل غير موجود.');
  if (!S.can('clients')) return no('حسابك لا يسمح بتعديل العملاء.');
  const r = checkClient(d, id); if (!r.ok) return r;
  Object.assign(c, r.v); mark(c); done('تعديل عميل', c.name, 'client-edit'); return { ok: true, client: c };
}
function deleteClient(id) {
  const c = client(id); if (!c) return no('العميل غير موجود.');
  if (!S.can('deleteCustomer')) return no('حذف العملاء متاح لصاحب المحل.');
  if (L.rows(id).length) return no('لا يُحذف عميل له حركات مسجلة.');
  S.data.clients = S.data.clients.filter((x) => x !== c); grave('customers', c); done('حذف عميل', c.name, 'client-delete'); return { ok: true, client: c };
}
/* The limit most customers have, offered as the default for a new one. */
function usualLimit() { const n = new Map(); for (const c of S.data.clients) { const v = U.num(c.debtLimit); if (v > 0) n.set(v, (n.get(v) || 0) + 1); } let best = 0, k = 0; for (const [v, q] of n) if (q > k) { best = v; k = q; } return k > 2 ? best : 0; }

/* ---- purchases ---- */
/* An amount with its worth in the other currencies and the rates it was worked out with. rates: those of another day. */
const today = () => ({ usdTry: S.rate('TRY'), usdSyp: S.rate('SYP') });
function amounts(amount, currency, rates) { const k = rates || today(), cv = S.convert(amount, currency, k); return cv && { usdAmount: cv.usd, tryAmount: cv.try, sypAmount: cv.syp, rateUsdTry: k.usdTry, rateUsdSyp: k.usdSyp }; }
const noRate = (cur) => no('سجّل سعر الدولار ' + (cur === 'TRY' ? 'بالليرة التركية' : 'بالليرة السورية') + ' أولًا.', { needRate: cur });
function addPurchase(p) {
  if (!S.can('purchase')) return no('حسابك لا يسمح بتسجيل الشراء.');
  const c = client(p.clientId), amount = U.round2(p.amount), cur = p.currency;
  if (!c) return no('اختر العميل.'); if (!(amount > 0)) return no('اكتب المبلغ.'); if (!U.CURS.includes(cur)) return no('اختر العملة.');
  if (p.opKey) { const old = S.data.entries.find((e) => e.operationKey === p.opKey); if (old) return { ok: true, entry: old, repeated: true }; }
  const v = amounts(amount, cur); if (!v) return noRate(cur);
  const before = L.flags(c), remoteId = U.uuid();
  const e = { id: U.uid('PUR'), remoteId, syncKey: 'entry:' + remoteId, operationKey: p.opKey || 'purchase:' + U.uuid(), clientId: c.id, type: 'purchase', date: U.today(), createdAt: p.createdAt || stampNow(), description: String(p.description || '').trim() || 'شراء', originalAmount: amount, originalCurrency: cur, ...v, paidUsd: 0, remainingUsd: v.usdAmount, allocations: [], createdBy: who(), authMethod: p.auth || 'none' };
  for (const k of ['invoiceId', 'invoiceRemoteId', 'reversalOf']) if (p[k]) e[k] = p[k];
  S.data.entries.push(e); L.changed(c.id); L.compat(c.id);
  if (p.deferredId) S.data.deferred = S.data.deferred.filter((x) => x.id !== p.deferredId);
  if (!p.quiet) {
    done('تسجيل شراء', c.name + ' — ' + U.moneyText(cur, amount), 'purchase');
    const after = L.flags(c); if (after.over && !before.over) D.native?.notify('تنبيه سقف الدين', c.name + ' تجاوز السقف: ' + U.moneyText('USD', after.usd) + ' من ' + U.moneyText('USD', after.limit));
  }
  return { ok: true, entry: e };
}
function editPurchase(id, d) {
  const e = entry(id); if (!e || !L.isDebt(e)) return no('الحركة غير موجودة.');
  if (!S.can('editPurchase')) return no('حسابك لا يسمح بتعديل الشراء.');
  if (e.archived) return no('حركة قديمة بالليرة السورية، محفوظة في الأرشيف ولا تُعدّل.');
  if (L.isFx(e)) return no('هذا رصيد حُوّل من التركي ولا يُعدّل.');
  if (e.invoiceId) return no('هذه فاتورة منتجات. ألغِها وسجّل فاتورة جديدة.');
  const amount = U.round2(d.amount), cur = d.currency; if (!(amount > 0)) return no('اكتب المبلغ.');
  if (L.breaksPayments(e.clientId, { swap: { id, amount, currency: cur } })) return no('هذا التعديل يجعل دفعة سابقة أكبر من الدين.');
  const v = amounts(amount, cur, { usdTry: U.num(e.rateUsdTry) || S.rate('TRY'), usdSyp: U.num(e.rateUsdSyp) || S.rate('SYP') }); if (!v) return noRate(cur);
  const from = U.moneyText(e.originalCurrency, e.originalAmount);
  Object.assign(e, v, { originalAmount: amount, originalCurrency: cur, description: String(d.description || '').trim() || 'شراء' });
  L.changed(e.clientId); L.compat(e.clientId); mark(e);
  done('تعديل شراء', (client(e.clientId)?.name || '') + ' — ' + from + ' ← ' + U.moneyText(cur, amount), 'purchase-edit'); return { ok: true, entry: e };
}
function canRemove(e) {
  if (!e || !L.isDebt(e)) return no('الحركة غير موجودة.');
  if (L.isFx(e)) return no('هذا رصيد حُوّل من التركي ولا يُحذف.');
  if (L.breaksPayments(e.clientId, { skip: new Set([e.id]) })) return no('على هذا الشراء دفعة مسجلة. عدّل المبلغ بدل الحذف.');
  return { ok: true };
}
/* undo: taking back a purchase recorded seconds ago does not need the delete permission. */
function removePurchase(id, opts) {
  const e = entry(id), undo = opts?.undo;
  if (!undo && !S.can('deletePurchase')) return no('حذف الشراء متاح لصاحب المحل.');
  if (e?.invoiceId && !undo && !opts?.invoice) return voidInvoice(e.invoiceId);
  const r = canRemove(e); if (!r.ok) return r;
  S.data.entries = S.data.entries.filter((x) => x !== e); grave('transactions', e); L.changed(e.clientId); L.compat(e.clientId);
  if (!opts?.invoice) done(undo ? 'تراجع عن شراء' : 'حذف شراء', (client(e.clientId)?.name || '') + ' — ' + U.moneyText(e.originalCurrency, e.originalAmount), 'purchase-delete');
  return { ok: true, entry: e };
}
/* Payments are never edited or deleted (the server keeps them too). A wrong one is taken back with a matching purchase row. */
function reversePayment(id) {
  const e = entry(id); if (!e || e.type !== 'payment' || L.isFx(e)) return no('الدفعة غير موجودة.');
  if (S.data.entries.some((x) => x.reversalOf === id)) return no('ألغيت هذه الدفعة من قبل.');
  const r = addPurchase({ clientId: e.clientId, amount: e.originalAmount, currency: e.originalCurrency, description: 'إلغاء دفعة ' + U.dmy(U.entryDate(e)), opKey: 'reverse:' + (e.syncKey || e.id), reversalOf: id, quiet: true });
  if (r.ok) done('إلغاء دفعة', (client(e.clientId)?.name || '') + ' — ' + U.moneyText(e.originalCurrency, e.originalAmount), 'payment-reverse'); return r;
}

/* ---- products and invoices ---- */
const product = index(() => S.data.products);
const byBarcode = (code) => { if (D.goods) return D.goods.byCode(code); const c = U.latin(code).trim(); return c ? S.data.products.find((p) => p.active !== false && String(p.barcode || '').trim() === c) || null : null; };
function checkProduct(d) {
  const name = String(d.name || '').trim(), price = U.round2(d.price);
  if (!name) return no('اكتب اسم المنتج.', { field: 'name' }); if (!(price > 0)) return no('اكتب السعر.', { field: 'price' });
  /* What only some shops fill in: what it costs them, when to buy more, and the group it is shown in. */
  const more = {}; if (d.cost !== undefined) { more.cost = Math.max(0, U.round2(d.cost)); more.costCur = U.CURS.includes(d.costCur) ? d.costCur : U.CURS.includes(d.currency) ? d.currency : 'SYP'; } if (d.min !== undefined) more.min = Math.max(0, U.round2(d.min)); if (d.cat !== undefined) more.cat = String(d.cat || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  return { ok: true, name, price, currency: U.CURS.includes(d.currency) ? d.currency : 'SYP', more };
}
function addProduct(d) {
  if (!S.storeOwner()) return no('إضافة المنتجات متاحة لصاحب المحل.');
  const r = checkProduct(d); if (!r.ok) return r;
  let barcode = U.latin(d.barcode).trim();
  if (barcode && byBarcode(barcode)) return no('هذا الباركود مسجل باسم ' + byBarcode(barcode).name + '.', { field: 'barcode' });
  while (!barcode || S.data.products.some((p) => p.active !== false && p.barcode === barcode)) barcode = 'U' + String(Math.floor(1e6 + Math.random() * 9e6));
  /* A hidden product keeps its barcode on the server, so adding it again brings the same row back. */
  const hidden = S.data.products.find((p) => p.active === false && String(p.barcode || '') === barcode);
  const p = hidden || { id: U.uid('PRD'), remoteId: U.uuid(), barcode, createdAt: U.nowIso(), createdBy: who() };
  Object.assign(p, { name: r.name, price: r.price, currency: r.currency, active: true }, r.more); if (!hidden) S.data.products.push(p);
  D.goods?.changed(); mark(p); done('إضافة منتج', p.name, 'product'); return { ok: true, product: p };
}
function editProduct(id, d) {
  if (!S.storeOwner()) return no('تعديل المنتجات متاح لصاحب المحل.');
  const p = product(id); if (!p) return no('المنتج غير موجود.'); const r = checkProduct(d); if (!r.ok) return r;
  if (d.barcode !== undefined && U.latin(d.barcode).trim() && U.latin(d.barcode).trim() !== String(p.barcode)) { const t = byBarcode(d.barcode); if (t && t !== p) return no('هذا الباركود مسجل باسم ' + t.name + '.', { field: 'barcode' }); if (!S.linked()) p.barcode = U.latin(d.barcode).trim(); }
  Object.assign(p, { name: r.name, price: r.price, currency: r.currency }, r.more); D.goods?.changed(); mark(p); done('تعديل منتج', p.name, 'product-edit'); return { ok: true, product: p };
}
function showProduct(id, active) {
  if (!S.storeOwner()) return no('إخفاء المنتجات متاح لصاحب المحل.');
  const p = product(id); if (!p) return no('المنتج غير موجود.');
  p.active = active; D.goods?.changed(); mark(p); done(active ? 'إظهار منتج' : 'إخفاء منتج', p.name, 'product-edit'); return { ok: true, product: p };
}
const invoice = (id) => S.data.invoices.find((i) => i.id === id) || null;
const invoiceByRemote = (id) => (id ? S.data.invoices.find((i) => i.remoteId === id) || null : null);
function totalsOf(items) { const t = L.blank(); for (const i of items || []) if (i.currency in t) t[i.currency] += U.cents(U.num(i.unitPrice) * U.num(i.qty)); for (const c in t) t[c] /= 100; return t; }
function invoiceNumber() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return 'INV-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '-' + Math.random().toString(36).slice(2, 5).toUpperCase(); }
function addInvoice(draft, auth) {
  if (!S.can('purchase')) return no('حسابك لا يسمح بتسجيل الشراء.');
  const c = client(draft.clientId); if (!c) return no('اختر العميل.'); if (!draft.items.length) return no('أضف منتجًا واحدًا على الأقل.');
  const old = S.data.invoices.find((i) => i.operationKey === draft.opKey); if (old) return { ok: true, invoice: old, repeated: true };
  const totals = totalsOf(draft.items), miss = U.CURS.find((k) => totals[k] > 0 && !S.hasRate(k)); if (miss) return noRate(miss);
  const remoteId = U.uuid(), createdAt = stampNow();
  const inv = { id: U.uid('INV'), remoteId, operationKey: draft.opKey, number: invoiceNumber(), clientId: c.id, status: 'active', note: String(draft.note || '').trim(), items: draft.items.map((i) => ({ id: U.uid('ITI'), remoteId: U.uuid(), productId: i.productId, barcode: i.barcode || '', name: i.name, unitPrice: U.num(i.unitPrice), currency: i.currency, qty: U.num(i.qty), ...(i.cost ? { cost: i.cost, costCur: i.costCur } : {}) })), totals, createdAt, createdBy: who() };
  S.data.invoices.push(inv); mark(inv);
  for (const cur of U.CURS) if (totals[cur] > 0) addPurchase({ clientId: c.id, amount: totals[cur], currency: cur, description: 'فاتورة ' + inv.number, opKey: draft.opKey + ':' + cur, auth, createdAt, invoiceId: inv.id, invoiceRemoteId: remoteId, quiet: true });
  done('تسجيل فاتورة منتجات', c.name + ' — ' + inv.number, 'invoice'); return { ok: true, invoice: inv };
}
function voidInvoice(id) {
  const inv = invoice(id); if (!inv) return no('الفاتورة غير موجودة.'); if (inv.status === 'void') return no('الفاتورة ملغاة من قبل.');
  if (!S.can('deletePurchase')) return no('إلغاء الفاتورة متاح لصاحب المحل.');
  const rows = S.data.entries.filter((e) => e.invoiceId === id);
  if (rows.length && L.breaksPayments(inv.clientId, { skip: new Set(rows.map((e) => e.id)) })) return no('على هذه الفاتورة دفعة مسجلة ولا يمكن إلغاؤها.');
  for (const e of rows) removePurchase(e.id, { invoice: true });
  inv.status = 'void'; mark(inv); D.goods?.returned(inv); done('إلغاء فاتورة', inv.number, 'invoice-void'); return { ok: true, invoice: inv };
}
/* An invoice written seconds ago, taken back as if it had never been. One that has already reached the shared shop stays there as cancelled. */
function dropInvoice(id) {
  const inv = invoice(id); if (!inv) return no('الفاتورة غير موجودة.'); const rows = S.data.entries.filter((e) => e.invoiceId === id);
  if (rows.length && L.breaksPayments(inv.clientId, { skip: new Set(rows.map((e) => e.id)) })) return no('على هذه الفاتورة دفعة مسجلة ولا يمكن إلغاؤها.');
  for (const e of rows) removePurchase(e.id, { invoice: true, undo: true }); if (inv.syncDirty) S.data.invoices = S.data.invoices.filter((x) => x !== inv); else { inv.status = 'void'; mark(inv); }
  D.goods?.returned(inv); done('تراجع عن فاتورة', inv.number, 'invoice-void'); return { ok: true };
}

/* ---- held operations and shortages ---- */
function addDeferred(d) {
  const c = client(d.clientId), amount = U.round2(d.amount), note = String(d.note || '').trim();
  if (d.type !== 'note' && !(amount > 0)) return no('اكتب المبلغ.'); if (d.type === 'note' && !note) return no('اكتب الملاحظة.');
  const x = { id: U.uid('DEF'), type: d.type, clientId: c?.id || null, clientName: c?.name || '', amount, currency: d.currency, note, createdAt: U.nowIso(), createdBy: who() };
  S.data.deferred.unshift(x); done('إضافة مؤجل', c?.name || note, 'deferred'); return { ok: true, item: x };
}
function dropFrom(list, id, label) { const i = S.data[list].findIndex((x) => x.id === id); if (i < 0) return no('غير موجود.'); const [item] = S.data[list].splice(i, 1); done(label, item.clientName || item.name || item.note, list + '-delete'); return { ok: true, item, undo: () => { S.data[list].splice(Math.min(i, S.data[list].length), 0, item); done('تراجع عن الحذف', '', list); } }; }
const removeDeferred = (id) => dropFrom('deferred', id, 'حذف مؤجل');
function addShortage(name, qty) {
  const n = String(name || '').trim(); if (!n) return no('اكتب اسم البضاعة.');
  const x = { id: U.uid('SH'), name: n, qty: String(qty || '').trim(), status: 'needed', createdAt: U.nowIso(), createdBy: who() };
  S.data.shortages.unshift(x); done('إضافة نقص', n, 'shortage'); return { ok: true, item: x };
}
function setShortage(id, status) { const s = S.data.shortages.find((x) => x.id === id); if (!s) return no('غير موجود.'); s.status = status; s.updatedAt = U.nowIso(); S.touch(); return { ok: true, item: s }; }
const removeShortage = (id) => dropFrom('shortages', id, 'حذف نقص');
function clearBought() { const gone = S.data.shortages.filter((s) => s.status === 'bought'), all = S.data.shortages; S.data.shortages = all.filter((s) => s.status !== 'bought'); done('مسح المشتراة', gone.length + '', 'shortage'); return { ok: true, n: gone.length, undo: () => { S.data.shortages = all; S.touch(); } }; }

/* ---- exchange rate and shop ---- */
/* v: { SYP, TRY }. One left empty keeps its last price; at least one must be written. Both are pinned together. */
function setRates(v) {
  const k = { usdSyp: U.num(v.SYP), usdTry: U.num(v.TRY) }, set = Object.keys(k).filter((x) => k[x] > 0);
  if (!set.length || k.usdSyp < 0 || k.usdTry < 0) return no('اكتب سعرًا صحيحًا.');
  for (const x of set) S.data.rates[x] = k[x]; const r = S.data.rates; r.trySyp = r.usdTry > 0 ? U.num(r.usdSyp) / r.usdTry : 0;
  Object.assign(r, { updatedAt: U.nowIso(), source: 'إدخال يدوي', manual: true }); S.data.settings.autoRates = false; done('تثبيت سعر الصرف', rateLine(), 'rate'); return { ok: true };
}
/* The rates in one short line: what a person checks after setting them. */
const rateLine = () => (S.hasRate('SYP') ? U.moneyText('SYP', S.rate('SYP')) + ' للدولار' : 'غير مسجّل');
function unlockRate() { Object.assign(S.data.rates, { manual: false, source: 'آخر سعر محفوظ' }); S.data.settings.autoRates = true; done('إلغاء تثبيت سعر الصرف', '', 'rate'); return { ok: true }; }
/* A line about a rate that is not known is left out of the message. */
function rateMessage() {
  const r = S.data.rates, v = { USD_SYP: r.usdSyp, USD_TRY: r.usdTry, TRY_SYP: U.num(r.usdTry) > 0 ? U.num(r.usdSyp) / r.usdTry : 0 }, line = (l) => l.replace(/\{(USD_SYP|USD_TRY|TRY_SYP)\}/g, (_x, k) => U.qty(v[k]));
  const t = String(S.data.settings.rateTemplate || '').trim() || S.base().settings.rateTemplate, known = (l) => !/\{(USD_SYP|USD_TRY|TRY_SYP)\}/.test(l) || [...l.matchAll(/\{(USD_SYP|USD_TRY|TRY_SYP)\}/g)].every((m) => m[1] === 'USD_SYP' && U.num(v.USD_SYP) > 0);
  return t.split('\n').filter(known).map(line).join('\n').replaceAll('{SHOP}', S.data.shop.name).replaceAll('{TIME}', r.updatedAt ? U.dmy(r.updatedAt) + ' ' + U.time(r.updatedAt) : 'غير محدث');
}
function saveShop(d) {
  const name = String(d.name || '').trim(); if (!name) return no('اكتب اسم المحل.', { field: 'name' });
  Object.assign(S.data.shop, { name, phone: U.latin(d.phone).trim(), village: String(d.village || '').trim(), pdfFooter: String(d.pdfFooter || '').trim() });
  if (S.linked() && S.storeOwner()) S.data.cloudSync.storeDirty = U.uid('ED'); done('تعديل بيانات المحل', name, 'shop'); return { ok: true };
}
/* ---- a Turkish balance into dollars ---- */
/* What it comes to at a rate: whole cents, rounded exactly as the server rounds. Null when the rate cannot be used. */
function fxQuote(id, rate) {
  const amount = L.of(id).due.TRY, r = Math.round(U.num(rate) * 1e6), d = BigInt(Number.isSafeInteger(r) && r > 0 && r <= 9999999999999 ? r : 0); if (!(amount > 0) || !d) return null;
  const n = BigInt(U.cents(amount)) * 1000000n, usd = Number((2n * n + d) / (2n * d)) / 100; return usd > 0 ? { amount, rate: r / 1e6, usd } : null;
}
/* The same two rows the server writes, for a book that is only on this phone. */
function fxLocal(id, q, key, auth) {
  const c = client(id), t = Math.max(Date.parse(stampNow()), L.lastAt(id) + 1), row = (cur) => ({ id: U.uid(cur === 'TRY' ? 'FXT' : 'FXU'), remoteId: U.uuid(), syncKey: L.FX + key + ':' + cur, operationKey: L.FX + key + ':' + cur, clientId: id, type: cur === 'TRY' ? 'payment' : 'opening', date: U.today(), createdAt: new Date(t).toISOString(), description: 'تحويل ' + q.amount + ' تركي إلى ' + q.usd + ' دولار، السعر ' + q.rate, originalAmount: cur === 'TRY' ? q.amount : q.usd, originalCurrency: cur, usdAmount: q.usd, tryAmount: q.amount, sypAmount: 0, rateUsdTry: q.rate, rateUsdSyp: S.rate('SYP'), paidUsd: cur === 'TRY' ? q.usd : 0, remainingUsd: cur === 'TRY' ? 0 : q.usd, allocations: [], createdBy: who(), authMethod: auth, ...(cur === 'TRY' ? { paymentStatusV195: 'confirmed' } : {}) });
  const rows = [row('TRY'), row('USD')]; S.data.entries.push(...rows); L.changed(id); L.compat(id); S.touch();
  if (!S.flush()) { S.data.entries = S.data.entries.filter((e) => !rows.includes(e)); L.changed(id); L.compat(id); S.touch(); return no('تعذر الحفظ على هذا الجهاز، ولم يتغيّر الرصيد.'); }
  done('تحويل رصيد', c.name + ' — ' + U.moneyText('TRY', q.amount) + ' ← ' + U.moneyText('USD', q.usd), 'conversion'); return { ok: true, usd: q.usd };
}
/* Prices of goods that are still in liras, all at once: into pounds or dollars at the rate that was written. */
const tryGoods = () => S.data.products.filter((p) => p.active !== false && (p.currency === 'TRY' || (U.num(p.cost) > 0 && p.costCur === 'TRY')));
function goodsFx(rate, into) {
  const r = into === 'SAME' ? 1 : U.num(rate); if (!(r > 0)) return no('اكتب سعر الدولار.'); if (!S.storeOwner()) return no('أسعار البضاعة يعدلها صاحب المحل.'); if (into === 'SYP' && !S.hasRate('SYP')) return no('سجّل سعر الدولار بالسوري أولًا.', { needRate: 'SYP' });
  /* Prices that were pounds all along, under the old name. */
  const a = tryGoods(), same = into === 'SAME'; if (same) into = 'SYP'; const one = (v) => { if (same) return U.num(v); return turned(v); }, turned = (v) => { const usd = U.num(v) / r; return into === 'SYP' ? Math.max(1, Math.round(usd * S.rate('SYP'))) : Math.max(.01, U.round2(usd)); };
  for (const p of a) { if (p.currency === 'TRY') { if (U.num(p.cost) > 0 && !p.costCur) p.costCur = 'TRY'; p.price = one(p.price); p.currency = into; } if (p.costCur === 'TRY') { if (U.num(p.cost) > 0) p.cost = one(p.cost); p.costCur = into; } mark(p); }
  D.goods?.changed(); done('تحويل أسعار البضاعة', U.count(a.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا'), 'product-edit'); return { ok: true, n: a.length };
}
/* ---- liras that were pounds: a shop that went over to the Syrian pound and kept writing under the old name ---- */
const old = (e) => e.originalCurrency === 'TRY' && !e.archived && !L.isFx(e) && (e.type !== 'payment' || (e.paymentStatusV195 !== 'pending' && e.paymentStatusV195 !== 'rejected'));
const mid = (a) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
/* The days that have liras in them, the newest first, and how large an amount usually was: the day the numbers jump is the day the money changed. */
function liraDays() {
  const m = new Map(); for (const e of S.data.entries) if (old(e)) { const k = U.entryDay(e); let d = m.get(k); if (!d) m.set(k, (d = { k, n: 0, v: [] })); d.n++; if (e.type !== 'payment') d.v.push(U.num(e.originalAmount)); }
  return [...m.values()].sort((a, b) => (a.k < b.k ? 1 : -1)).map((d) => ({ k: d.k, n: d.n, mid: mid(d.v) }));
}
function liraSince() {
  const a = S.data.entries.filter((e) => old(e) && e.type !== 'payment').map((e) => [U.entryDay(e), U.num(e.originalAmount)]).sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).slice(-1500); let best = '', top = .75;
  /* The day that parts the small amounts from the large ones best, if the large ones are usually three times as much or more. */
  for (let i = a.length - 5; i >= 20; i--) {
    if (a[i][0] === a[i - 1][0]) continue; const b = a.slice(Math.max(0, i - 200), i).map((x) => x[1]), n = a.slice(i).map((x) => x[1]), lo = mid(b), hi = mid(n); if (!(hi >= lo * 3)) continue;
    const cut = Math.sqrt(Math.max(.01, lo) * hi), good = (b.filter((v) => v < cut).length / b.length + n.filter((v) => v >= cut).length / n.length) / 2; if (good > top) { top = good; best = a[i][0]; }
  }
  return best;
}
/* What would change from a day on. Customers whose payment would be left without its debt are not touched: they are named. */
function liraPlan(day) {
  const from = new Date(day + 'T00:00:00').getTime(), by = new Map(), skip = []; if (!day || !Number.isFinite(from)) return { rows: [], clients: [], skip, total: 0, since: '' };
  for (const e of S.data.entries) if (old(e) && L.at(e) >= from && client(e.clientId)) { const a = by.get(e.clientId); if (a) a.push(e); else by.set(e.clientId, [e]); }
  const rows = [], clients = []; let total = 0;
  for (const [id, a] of by) {
    const ids = new Set(a.map((e) => e.id)), was = new Set(L.of(id).invalid.map((x) => x.e.id)), now = L.replay(L.rows(id).map((e) => (ids.has(e.id) ? { ...e, originalCurrency: 'SYP' } : e)), { test: true });
    if (now.invalid.some((x) => !was.has(x.e.id))) { skip.push(client(id)); continue; } clients.push(client(id)); rows.push(...a); for (const e of a) total += U.cents(e.originalAmount);
  }
  return { rows, clients, skip, total: total / 100, since: new Date(from).toISOString() };
}
/* A book that is only on this phone. The numbers stay, their name changes. */
function relabelLocal(plan) {
  const k = today(), bills = new Set(), was = plan.rows.map((e) => [e, { ...e }]);
  for (const e of plan.rows) { const v = amounts(e.originalAmount, 'SYP', k); if (!v) return noRate('SYP'); Object.assign(e, v, { originalCurrency: 'SYP' }); if (e.invoiceId) bills.add(e.invoiceId); }
  for (const i of S.data.invoices) if (bills.has(i.id)) { for (const x of i.items) if (x.currency === 'TRY') x.currency = 'SYP'; i.totals = totalsOf(i.items); }
  L.changed(); for (const c of plan.clients) L.compat(c.id); S.touch();
  if (!S.flush()) { for (const [e, v] of was) Object.assign(e, v); L.changed(); S.touch(); return no('تعذر الحفظ على هذا الجهاز، ولم يتغيّر شيء.'); }
  return { ok: true, n: plan.rows.length };
}
/* What the customer reads: his balance, in plain words. */
function balanceMessage(c) {
  const d = L.of(c.id).due, parts = U.CURS.filter((k) => d[k] > 0).map((k) => U.moneyText(k, d[k]));
  return parts.length ? 'مرحبًا ' + c.name + '،\nرصيدك لدى ' + S.data.shop.name + ' حتى ' + U.dmy(new Date()) + ' هو ' + parts.join(' و ') + '.\nشكرًا لتعاملك معنا.' : 'مرحبًا ' + c.name + '،\nلا يوجد عليك أي رصيد لدى ' + S.data.shop.name + '. شكرًا لتعاملك معنا.';
}
D.ops = { stampNow, client, entry, addClient, editClient, deleteClient, usualLimit, addPurchase, editPurchase, canRemove, removePurchase, reversePayment, product, byBarcode, addProduct, editProduct, showProduct, invoice, invoiceByRemote, totalsOf, addInvoice, voidInvoice, dropInvoice, addDeferred, removeDeferred, addShortage, setShortage, removeShortage, clearBought, setRates, rateLine, unlockRate, rateMessage, fxQuote, fxLocal, tryGoods, goodsFx, liraDays, liraSince, liraPlan, relabelLocal, amounts, saveShop, balanceMessage, mark, done };
})();
