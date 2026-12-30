/* Daftar 2.0 — products and product invoices. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, esc = U.esc;
const { ic, ico, ib, btn, amt, pair, fld, row, list, sec } = UI;
const shelf = (q) => { const w = P.words(q || ''); return S.data.products.filter((p) => p.active !== false && w.every((x) => (U.fold(p.name) + ' ' + p.barcode).includes(x))).sort((a, b) => P.byName(a, b)); };
const topSheet = () => UI.sheets[UI.sheets.length - 1];

/* A product: its name and barcode, then the price. "n" is how many are in the invoice being written. */
const line = (p, act, n) => row({ k: p.id, act, d: { id: p.id }, cls: (n ? 'on' : '') + (UI.isFresh(p.id) ? ' fresh' : ''), lead: n ? '<span class="ico g num">' + U.qty(n) + '</span>' : ico('box', 'q'), t: esc(p.name), s: '<bdi dir="ltr">' + esc(p.barcode) + '</bdi>', m: amt(p.currency, U.num(p.price)) });
UI.view('products', {
  state: () => ({ q: '' }),
  render(_p, s) {
    const all = shelf(''), a = s.q ? shelf(s.q) : all, own = S.storeOwner(), n = I.draft?.items.length || 0;
    return P.bar('المنتجات', { main: true, end: own ? btn('منتج جديد', 'product-new', { cls: 'ink sm', ic: 'plus' }) : '' }) +
      P.sc('<section class="card hero" data-k="inv"><div class="hh">' + ico('barcode') + '<div class="tx"><b>باركود المنتجات</b><small>امسح المنتجات واجمعها في فاتورة على العميل</small></div></div><div class="two">' + btn(n ? 'متابعة الفاتورة، ' + U.fmt(n) : 'بدء فاتورة', 'invoice-start', { cls: 'ink', ic: 'receipt' }) + btn('قراءة باركود', 'product-scan', { ic: 'camera' }) + '</div></section>' +
        sec('المنتجات المسجلة', all.length ? '<span class="tag">' + U.fmt(all.length) + '</span>' : '') +
        (all.length > 5 ? '<div data-k="q">' + fld('q', { id: 'pr-q', ic: 'search', ph: 'ابحث باسم المنتج أو الباركود', v: s.q, on: 'pr-q', clear: true, enter: 'search' }) + '</div>' : '') +
        (a.length ? list(a.map((p) => line(p, 'product')), '', 'pr') : '<div class="card">' + (all.length ? UI.empty('search', 'لا يوجد منتج مطابق') : UI.empty('barcode', 'لا توجد منتجات بعد', own ? 'سجّل المنتج مرة واحدة بسعره، وبعدها يكفي مسح الباركود.' : 'صاحب المحل يضيف المنتجات وأسعارها.', own ? btn('إضافة منتج', 'product-new', { cls: 'ink', ic: 'plus' }) : '')) + '</div>'));
  }
});
UI.input({ 'pr-q': (v) => { UI.top().s.q = v; UI.now(); } });

/* ---- add or edit a product ---- */
P.productForm = (o) => {
  o = o || {}; const p = o.id ? O.product(o.id) : null, own = S.storeOwner();
  const h = UI.sheet({
    title: p ? (own ? 'تعديل المنتج' : 'المنتج') : 'تسجيل منتج', focus: p ? '' : o.barcode ? '[name=name]' : '', state: { v: { name: p?.name || '', price: p ? U.qty(p.price) : '', barcode: p?.barcode || o.barcode || '' }, cur: p?.currency || (L.mainCurrency() === 'TRY' ? 'TRY' : 'SYP'), err: null },
    render: (s) => '<form class="form" data-form="product" id="prform">' + fld('barcode', { ic: 'barcode', ph: 'الباركود، أو اتركه فارغًا', v: s.v.barcode, dir: 'ltr', off: !!p, bad: s.err?.field === 'barcode', max: 60, end: p ? '' : '<button type="button" class="sq mini" data-act="pf-scan" aria-label="مسح الباركود">' + ic('camera') + '</button>' }) +
      fld('name', { ic: 'box', ph: 'اسم المنتج', v: s.v.name, bad: s.err?.field === 'name', off: !own, max: 120, enter: 'next' }) + '<div class="rowf">' + fld('price', { ic: 'tag', ph: 'السعر', v: s.v.price, mode: 'decimal', bad: s.err?.field === 'price', off: !own }) + P.curSeg('pf-cur', s.cur) + '</div>' + (s.err ? '<p class="err" role="alert">' + s.err.error + '</p>' : '') + '</form>',
    foot: !own ? null : () => (p ? '<div class="two">' + btn('إخفاء', 'pf-hide', { cls: 'badl', ic: 'eyeOff' }) + btn('حفظ التعديل', '', { submit: true, form: 'prform', cls: 'ink', ic: 'check' }) + '</div>' : btn(o.then ? 'حفظ وإضافة للفاتورة' : 'حفظ المنتج', '', { submit: true, form: 'prform', cls: 'ink', ic: 'check' }))
  });
  h.keep = () => { const f = UI.$('form', h.el); if (f) for (const x of f.elements) if (x.name) h.s.v[x.name] = x.value; };
  h.save = () => { h.keep(); const d = { ...h.s.v, currency: h.s.cur }, r = p ? O.editProduct(p.id, d) : O.addProduct(d); if (!r.ok) { h.s.err = r; h.update(); D.native.haptic('bad'); return; } h.close(); D.native.haptic('ok'); UI.glow(r.product.id); if (o.then) o.then(r.product); else UI.toast(p ? 'حُفظ التعديل' : 'سُجّل ' + r.product.name, { good: true }); };
  h.hide = async () => { h.close(); const r = O.showProduct(p.id, false); UI.now(); UI.toast(r.ok ? 'أُخفي ' + p.name : r.error, { bad: !r.ok, action: r.ok ? 'تراجع' : '', run: () => { O.showProduct(p.id, true); UI.now(); } }); };
  return h;
};
UI.form({ product: () => topSheet().save() });
UI.on({
  product: (d) => P.productForm({ id: d.id }), 'product-new': () => P.productForm({}),
  'pf-cur': (d) => { const h = topSheet(); if (!S.storeOwner()) return; h.keep(); h.s.cur = d.v; h.update(); }, 'pf-hide': () => topSheet().hide(),
  'pf-scan': async () => { const h = topSheet(); h.keep(); const c = await D.native.scan(); if (!c || h.closed) return; h.s.v.barcode = c; h.html = ''; h.update(); const i = UI.$('[name=barcode]', h.el); if (i) i.value = c; UI.$('[name=name]', h.el)?.focus(); },
  'product-scan': async () => { const c = await D.native.scan(); if (!c) return; const p = O.byBarcode(c); if (p) P.productForm({ id: p.id }); else if (S.storeOwner()) P.productForm({ barcode: c }); else UI.toast('هذا الباركود غير مسجل', { bad: true }); }
});

/* ---- building an invoice ---- */
const I = (D.invoice = { draft: null });
const fresh = (id) => ({ clientId: id || null, items: [], note: '', opKey: 'invoice:' + U.uuid() });
I.start = async (id) => {
  if (!S.can('purchase')) { UI.toast('حسابك لا يسمح بتسجيل الشراء.', { bad: true }); return; }
  if (I.draft?.items.length && id && I.draft.clientId !== id) { const v = await UI.choose({ title: 'عندك فاتورة لم تكتمل', list: [{ v: 'go', t: 'متابعة الفاتورة السابقة', s: esc(O.client(I.draft.clientId)?.name || 'بدون عميل') + '، ' + U.count(I.draft.items.length, 'منتج واحد', 'منتجان', 'منتجات', 'منتجًا'), ic: 'receipt' }, { v: 'new', t: 'فاتورة جديدة', ic: 'plus' }] }); if (!v) return; if (v === 'new') I.draft = fresh(id); }
  else if (!I.draft?.items.length) I.draft = fresh(id); UI.go('invoice-new');
};
I.add = (p, n) => { const d = I.draft, x = d.items.find((i) => i.productId === p.id); if (x) x.qty = U.round2(x.qty + (n || 1)); else d.items.unshift({ id: U.uid('IT'), productId: p.id, barcode: p.barcode, name: p.name, unitPrice: U.num(p.price), currency: p.currency, qty: 1 }); D.native.haptic('tick'); };
UI.view('invoice-new', {
  foot: true, state: () => ({ err: '' }),
  render(_p, s) {
    const d = (I.draft = I.draft || fresh()), c = O.client(d.clientId), t = O.totalsOf(d.items), n = d.items.reduce((q, i) => q + (Number.isInteger(i.qty) ? i.qty : 1), 0);
    const item = (i) => '<div class="it" data-k="' + i.id + '"><b>' + esc(i.name) + '</b><span class="sum1">' + amt(i.currency, i.unitPrice * i.qty) + '</span><small>' + amt(i.currency, i.unitPrice) + ' للقطعة</small><div class="qt"><button type="button" data-act="it-less" data-id="' + i.id + '" aria-label="إنقاص">' + ic(i.qty > 1 ? 'minus' : 'trash') + '</button><button type="button" class="n" data-act="it-qty" data-id="' + i.id + '" aria-label="تغيير الكمية">' + U.qty(i.qty) + '</button><button type="button" data-act="it-more" data-id="' + i.id + '" aria-label="زيادة">' + ic('plus') + '</button></div></div>';
    return P.bar('فاتورة منتجات', { end: d.items.length ? ib('trash', 'inv-clear', 'تفريغ الفاتورة') : '' }) +
      P.sc('<button type="button" class="card row cust" data-act="inv-client" data-k="c">' + (c ? P.avatar(c, L.flags(c)) + '<span class="tx"><b>' + esc(c.name) + '</b><small>الرصيد ' + pair(L.of(c.id).due, { sep: '&nbsp;&nbsp;' }) + '</small></span><span class="swap">تغيير</span>' : ico('user') + '<span class="tx"><b>اختر العميل</b><small>على من تُسجّل الفاتورة؟</small></span><span class="swap">اختيار</span>') + '</button>' +
        '<div class="two" data-k="add">' + btn('مسح باركود', 'inv-scan', { cls: d.items.length ? '' : 'ink', ic: 'camera' }) + btn('من القائمة', 'inv-list', { ic: 'list' }) + '</div>' +
        (d.items.length ? sec('المنتجات', '<small>' + U.count(d.items.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا') + '، ' + U.count(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة') + '</small>') + list(d.items.map(item), '', 'items') + '<div data-k="note">' + fld('note', { id: 'inv-note', ic: 'pencil', ph: 'ملاحظة على الفاتورة، اختياري', v: d.note, on: 'inv-note', max: 300 }) + '</div>' : '<div class="card" data-k="none">' + UI.empty('receipt', 'الفاتورة فارغة', 'امسح أول منتج، أو اختره من القائمة.') + '</div>') + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '')) +
      P.foot('<div class="grand"><span>المجموع</span><b>' + pair(t, { sep: '&nbsp;&nbsp;&nbsp;' }) + '</b></div>' + btn(c ? 'تسجيل الفاتورة على ' + esc(c.name) : 'تسجيل الفاتورة', 'inv-save', { cls: 'ink', ic: 'check', off: !d.items.length }));
  }
});
UI.input({ 'inv-note': (v) => { I.draft.note = v; } });
const find = (id) => I.draft.items.find((i) => i.id === id);
async function scanLoop() { const code = await D.native.scan(); if (!code) return; const p = O.byBarcode(code); if (p) { I.add(p); UI.now(); UI.toast('أُضيف ' + p.name, { good: true, action: 'مسح التالي', run: scanLoop }); } else if (S.storeOwner()) P.productForm({ barcode: code, then: (x) => { I.add(x); UI.now(); UI.toast('أُضيف ' + x.name, { good: true }); } }); else UI.toast('هذا الباركود غير مسجل. اطلب من صاحب المحل إضافته.', { bad: true }); }
UI.on({
  'invoice-start': () => I.start(), 'inv-scan': scanLoop, 'inv-client': () => P.pick({ title: 'الفاتورة على أي عميل؟', onPick: (c) => { I.draft.clientId = c.id; UI.now(); } }),
  'inv-clear': async () => { if (await UI.confirm({ title: 'تفريغ الفاتورة؟', text: 'تُحذف المنتجات المضافة ولم يُسجّل شيء على العميل.', ok: 'تفريغ', bad: true })) { I.draft = fresh(I.draft.clientId); UI.now(); } },
  'it-more': (d) => { const i = find(d.id); i.qty = U.round2(i.qty + 1); D.native.haptic('tick'); UI.now(); },
  'it-less': (d) => { const i = find(d.id), at = I.draft.items.indexOf(i); if (i.qty > 1) i.qty = U.round2(i.qty - 1); else { I.draft.items.splice(at, 1); UI.toast('حُذف ' + i.name + ' من الفاتورة', { action: 'تراجع', run: () => { I.draft.items.splice(at, 0, i); UI.now(); } }); } D.native.haptic('tick'); UI.now(); },
  'it-qty': (d) => { const i = find(d.id); const h = UI.sheet({ title: esc(i.name), state: { x: '' }, render: (s) => '<div class="qbox"><div class="val' + (s.x ? '' : ' none') + '"><bdi dir="ltr">' + P.shown(s.x || String(i.qty)) + '<u></u></bdi></div><small>الكمية</small></div>' + P.keys() + btn('حفظ الكمية', 'sheet-yes', { cls: 'ink', ic: 'check', off: s.x !== '' && !(U.num(s.x) > 0) }), key: (k, x) => { if (k === 'Enter') { x.close(true); return; } x.s.x = P.typeKey(x.s.x, k); x.update(); } }); h.value.then((ok) => { if (ok === true && U.num(h.s.x) > 0) { i.qty = U.round2(h.s.x); UI.now(); } }); },
  'inv-list': () => UI.sheet({ title: 'اختر المنتجات', cls: 'full', state: { q: '' }, bar: (s) => '<div class="shs">' + fld('q', { id: 'il-q', ic: 'search', ph: 'اسم المنتج أو الباركود', v: s.q, on: 'il-q', clear: true, enter: 'search' }) + (S.storeOwner() ? ib('plus', 'il-new', 'منتج جديد') : '') + '</div>', render: (s) => { const a = shelf(s.q); return a.length ? list(a.map((p) => line(p, 'il-add', I.draft.items.find((i) => i.productId === p.id)?.qty)), '', 'il') : UI.empty('barcode', S.data.products.length ? 'لا يوجد منتج مطابق' : 'لا توجد منتجات بعد', '', S.storeOwner() ? btn('إضافة منتج', 'il-new', { cls: 'ink', ic: 'plus' }) : ''); }, foot: () => btn('تم', 'sheet-close', { cls: 'ink', ic: 'check' }) }),
  'il-add': (d) => { I.add(O.product(d.id)); topSheet().update(); }, 'il-new': () => { const h = topSheet(); P.productForm({ then: (p) => { I.add(p); h.update(); } }); },
  'inv-save': async () => {
    const pg = UI.top(), d = I.draft; pg.s.err = ''; if (!d.items.length) return; if (!d.clientId || !O.client(d.clientId)) { P.pick({ title: 'الفاتورة على أي عميل؟', onPick: (c) => { d.clientId = c.id; UI.now(); } }); return; }
    const t = O.totalsOf(d.items); for (const cur of U.CURS) if (t[cur] > 0 && !S.hasRate(cur) && !(await P.rateForm({ cur, text: 'سعر الصرف لازم لحساب السقف والتقارير.' }))) return;
    const how = await P.auth(S.data.settings.requireBiometricPurchase, 'تأكيد الفاتورة'); if (!how) return;
    const r = O.addInvoice(d, how); if (!r.ok) { pg.s.err = r.error; UI.now(); D.native.haptic('bad'); return; } I.draft = null; for (const e of S.data.entries) if (e.invoiceId === r.invoice.id) UI.glow(e.id); D.native.haptic('ok'); UI.go('invoice', { id: r.invoice.id, isNew: true }, { replace: true }); UI.toast('سُجّلت الفاتورة على ' + O.client(r.invoice.clientId).name, { good: true });
  }
});
UI.input({ 'il-q': (v) => { const h = topSheet(); h.s.q = v; h.update(); } });

/* ---- one invoice ---- */
UI.view('invoice', {
  foot: true,
  render(p) {
    const v = O.invoice(p.id); if (!v) return P.bar('الفاتورة') + P.sc(UI.empty('receipt', 'هذه الفاتورة لم تعد موجودة'));
    const c = O.client(v.clientId), dead = v.status === 'void', t = v.totals || O.totalsOf(v.items), sum = (i) => U.num(i.qty) * U.num(i.unitPrice);
    return P.bar('تفاصيل الفاتورة', { end: !dead && S.can('deletePurchase') ? ib('trash', 'inv-void', 'إلغاء الفاتورة', { d: { id: v.id } }) : '' }) +
      P.sc((dead ? UI.note('bad', 'هذه الفاتورة ملغاة ولا تدخل في دين العميل.') : '') + '<section class="card hero" data-k="hero"><div class="hh">' + ico('receipt') + '<div class="tx"><b>' + esc(c?.name || 'عميل محذوف') + '</b><small>' + P.when(v.createdAt) + (v.createdBy ? '، سجّلها ' + esc(v.createdBy) : '') + '</small></div></div>' + P.balances(t) + '<p class="flag"><span>رقم الفاتورة</span><bdi dir="ltr">' + esc(v.number) + '</bdi></p></section>' +
        sec('المنتجات', '<small>' + U.count(v.items.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا') + '</small>') + list(v.items.map((i) => row({ k: i.id, lead: '<span class="ico q num">' + U.qty(i.qty) + '</span>', t: esc(i.name), s: amt(i.currency, i.unitPrice) + ' للقطعة', m: amt(i.currency, sum(i)) })), '', 'items') + (v.note ? P.facts([['ملاحظة', esc(v.note)]]) : '')) +
      P.foot('<div class="two">' + btn('فاتورة PDF', 'inv-pdf', { cls: 'ink', ic: 'file', d: { id: v.id } }) + btn('سجل العميل', 'inv-client-page', { ic: 'user', d: { id: v.clientId }, off: !c }) + '</div>');
  }
});
UI.on({
  'inv-pdf': (d) => D.exports.invoice(d.id), 'inv-client-page': (d) => { const s = UI.stack(), under = s[s.length - 2]; if (under?.name === 'client' && under.p.id === d.id) UI.back(); else UI.go('client', { id: d.id }, { replace: true }); },
  'inv-void': async (d) => { const v = O.invoice(d.id); if (!(await UI.confirm({ title: 'إلغاء الفاتورة؟', text: 'يُخصم ' + pair(v.totals, { sep: ' و ' }) + ' من دين ' + esc(O.client(v.clientId)?.name || '') + '، وتبقى الفاتورة محفوظة كملغاة.', ok: 'إلغاء الفاتورة', bad: true }))) return; const r = O.voidInvoice(d.id); UI.now(); UI.toast(r.ok ? 'أُلغيت الفاتورة' : r.error, { good: r.ok, bad: !r.ok }); }
});
})();
