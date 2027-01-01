/* Daftar 2.2 — the goods: what is sold here, how much is left, new goods coming in, and the invoices written on people. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, G = D.goods, esc = U.esc;
const { ic, ico, ib, btn, amt, pair, fld, row, list, sec } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1];

/* What is left of it, as a mark: green while there is enough, amber near the end, red when it is gone. */
P.leftTag = (p) => { const n = G.left(p), st = G.state(p); return n === null ? '' : '<span class="tag ' + (st === 'out' ? 'bad' : st === 'low' ? 'wait' : 'good') + '">' + (st === 'out' ? (n < 0 ? 'ناقص ' + U.qty(-n) : 'نفد') : 'متوفر ' + U.qty(n)) + '</span>'; };
P.goodLine = (p, o) => { o = o || {}; return row({ k: p.id, act: o.act || 'good', d: { id: p.id }, cls: 'gl ' + (o.sel === p.id ? 'sel ' : '') + (UI.isFresh(p.id) ? 'fresh' : ''), lead: P.cover(p), t: U.words(p.name), s: (P.leftTag(p) || '<bdi dir="ltr">' + esc(p.barcode || '') + '</bdi>') + (p.cat ? '<span class="cat">' + esc(p.cat) + '</span>' : ''), m: amt(...P.price(p)) }); };
/* The cover of a product: a field of the colour of its group, the same in the lists and on the tiles it is sold from. */
P.cover = (p, c) => UI.cov('goods', G.tone(p.cat), c); P.inks = Object.fromEntries(Object.entries(UI.INK).map(([k, t]) => [t, k]));
const FILTER = { low: (p) => !!G.state(p), out: (p) => G.state(p) === 'out' };
P.goodsFor = (s) => { let a = G.search(s.q); if (s.f) a = a.filter(FILTER[s.f]); if (s.cat) a = a.filter((p) => p.cat === s.cat); return a; };
UI.view('goods', {
  tone: 'amber', pull: true, state: () => ({ q: '', f: '', cat: '', n: 60 }),
  scan: (code) => { const p = G.byCode(code); if (p) { UI.go('good', { id: p.id }); return true; } P.unknownGood(code); return false; },
  render(_p, s, pg) {
    const all = G.all(), own = S.storeOwner(), low = G.short(), out = low.filter((p) => G.state(p) === 'out').length; if (s.f && !{ low: low.length, out }[s.f]) s.f = '';
    const a = P.goodsFor(s), cats = G.cats(); pg.more = a.length > s.n ? () => { s.n += 80; UI.now(); } : null;
    return P.bar('البضاعة', { main: true, sub: all.length ? U.count(all.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا') : '', end: own ? btn('صنف جديد', 'good-new', { cls: 'ink sm', ic: 'plus' }) : '' }) +
      P.sc((all.length ? '<div class="tl" data-k="tools">' + fld('q', { id: 'gd-q', ph: 'اسم الصنف أو الباركود', v: s.q, on: 'gd-q', clear: true, enter: 'search', srch: true }) + (D.native.canScan() ? ib('barcode', 'good-scan', 'قراءة باركود') : '') + '</div>' : '') +
        (all.length && !s.q ? '<div class="two" data-k="acts">' + btn('استلام بضاعة', 'goods-in', { cls: 'lead k-amber', ic: 'truck' }) + btn('جرد صنف', 'goods-count', { cls: 'lead k-red', ic: 'tally' }) + '</div>' : '') +
        (own && !s.q && O.tryGoods().length ? UI.note('wait', 'أسعار تركية قديمة على ' + U.count(O.tryGoods().length, 'صنف واحد', 'صنفين', 'أصناف', 'صنفًا') + '.', '<button type="button" data-act="goods-fx">تحويلها</button>', 'gfx') : '') +
        (cats.length > 1 || low.length ? '<div class="chips" data-k="cats">' + [['gd-f', '', 'الكل', '', !s.f && !s.cat], ...(low.length ? [['gd-f', 'low', 'قاربت النفاد', 'amber', s.f === 'low', low.length]] : []), ...(out ? [['gd-f', 'out', 'نفدت', 'red', s.f === 'out', out]] : []), ...(cats.length > 1 ? cats.map((c) => ['gd-cat', c, esc(c), G.tone(c), s.cat === c]) : [])].map(([act, k, t, tone, on, n]) => '<button type="button" class="chip' + (tone && !n ? ' dotted' : '') + (tone ? ' k-' + tone : '') + '" aria-pressed="' + on + '" data-act="' + act + '" data-v="' + esc(k) + '">' + t + (n ? ' <b>' + U.fmt(n) + '</b>' : '') + '</button>').join('') + '</div>' : '') +
        (a.length ? UI.strips(a.slice(0, s.n).map((x) => P.goodLine(x)), 'gd') : '<div class="card">' + (all.length ? UI.empty('search', 'لا يوجد صنف مطابق', '', own && s.q ? btn('إضافة «' + esc(s.q.trim()) + '»', 'good-new', { cls: 'ink', ic: 'plus', d: { name: s.q.trim() } }) : '') : UI.empty('goods', 'لا توجد بضاعة بعد', own ? 'سجّل الصنف مرة واحدة بسعره، وبعدها يكفي مسح الباركود.' : 'صاحب المحل يضيف الأصناف وأسعارها.', own ? btn('إضافة أول صنف', 'good-new', { cls: 'ink', ic: 'plus' }) : '')) + '</div>'));
  }
});
P.unknownGood = (code) => { if (S.storeOwner()) P.productForm({ barcode: code }); else UI.toast('الباركود ' + code + ' غير مسجل', { bad: true }); };
UI.input({ 'gd-q': (v) => { const s = UI.top().s; s.q = v; s.n = 60; UI.now(); } });
UI.on({
  good: (d) => UI.go('good', { id: d.id }), 'good-new': (d) => { const q = U.latin(d.name || ''); P.productForm(/^\d{5,}$/.test(q) ? { barcode: q } : { name: d.name }); }, 'goods-low': () => { UI.closeSheets(); UI.tab('goods', { s: { f: 'low', q: '', cat: '' } }); },
  'gd-f': (d) => { const s = UI.top().s; s.f = d.v; s.cat = ''; s.n = 60; UI.now(); }, 'gd-cat': (d) => { const s = UI.top().s; s.cat = d.v; s.f = ''; s.n = 60; UI.now(); },
  'good-scan': async () => { const c = await D.native.scan(); if (c) D.scan.got(c, 'photo'); },
  'goods-in': (d) => { D.intake.start(d.id); UI.go('intake'); }, 'goods-count': () => P.pickGood({ title: 'اختر الصنف للجرد', onPick: (p) => P.countSheet(p.id) })
});
/* Choosing one product from all of them. */
P.pickGood = (o) => { const h = UI.sheet({ title: o.title, cls: 'full', tone: 'amber', state: { q: '' }, focus: G.all().length > 7 ? 'input' : '', scan: (code, x) => { const p = G.byCode(code); if (!p) { UI.toast('هذا الباركود غير مسجل', { bad: true }); return; } x.close(); o.onPick(p); }, bar: (s) => '<div class="shs">' + fld('q', { id: 'pg-q', ic: 'search', ph: 'اسم الصنف أو الباركود', v: s.q, on: 'pg-q', clear: true, enter: 'search' }) + (D.native.canScan() ? ib('barcode', 'pg-scan', 'مسح') : '') + '</div>', render: (s) => { const a = G.search(s.q).slice(0, 80); return a.length ? UI.strips(a.map((p) => P.goodLine(p, { act: 'pg-pick' })), 'pg') : UI.empty('search', 'لا يوجد صنف مطابق'); } }); h.pick = (id) => { h.close(); o.onPick(O.product(id)); }; return h; };
UI.input({ 'pg-q': (v) => { const h = topSheet(); h.s.q = v; h.update(); } }); UI.on({ 'pg-pick': (d) => topSheet().pick(d.id), 'pg-scan': async () => { const h = topSheet(), c = await D.native.scan(); if (c && !h.closed) h.o.scan(c, h); } });

/* ---- one product ---- */
const WHY = { open: ['كمية البداية', 'goods', ''], in: ['استلام بضاعة', 'truck', 'g'], count: ['جرد', 'tally', 'a'], sale: ['على الحساب', 'debt', 'b'], cash: ['بيع مقبوض', 'cash', 'g'], void: ['مُرتجع من فاتورة', 'undo', 'q'], out: ['نقص', 'alert', 'r'] };
/* A price and a cost as [currency, amount]; one that still stands in liras is shown in the money of today. */
const as = (a, c) => { const v = S.past(a, c); return v ? [v.cur, v.amount] : [c, U.num(a)]; };
P.price = (p) => as(p.price, p.currency); P.cost = (p) => as(p.cost, p.costCur || p.currency);
/* The prices that are still in liras, all at once. */
P.goodsFx = () => {
  const h = UI.sheet({
    title: 'تحويل أسعار البضاعة', tone: 'amber', focus: 'input', state: { v: S.hasRate('TRY') ? U.qty(S.rate('TRY')) : '', into: S.hasRate('SYP') ? 'SYP' : 'USD', err: '' },
    render: (s) => { const a = O.tryGoods(), r = U.num(s.v), one = (p) => { const u = U.num(p.price) / r; return s.into === 'SAME' ? amt('SYP', p.price) : s.into === 'SYP' ? amt('SYP', Math.max(1, Math.round(u * S.rate('SYP')))) : amt('USD', Math.max(.01, U.round2(u))); };
      return '<form class="form" data-form="gfx" id="gfxf">' + (s.into === 'SAME' ? '' : fld('rate', { pre: 'سعر الصرف، الدولار', ph: 'كم ليرة تركية؟', v: s.v, mode: 'decimal', after: '₺', on: 'gfx-rate' })) + (s.into === 'SAME' ? '<p class="hint">الرقم نفسه يبقى ويصير اسمه سوري.</p>' : '') + UI.seg('gfx-into', [['SYP', 'إلى السوري'], ['USD', 'إلى الدولار'], ['SAME', 'هي سوري']], s.into) + (r > 0 || s.into === 'SAME' ? P.facts(a.filter((p) => p.currency === 'TRY').slice(0, 5).map((p) => [esc(p.name), '<span class="swaps">' + amt('TRY', p.price) + ic('left') + one(p) + '</span>'])) : '') + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '<p class="hint">الأصناف التي كان سعرها بالتركي: ' + U.fmt(a.length) + '. يمكنك تعديل أي سعر بعدها.</p>') + '</form>'; },
    foot: (s) => btn('تحويل الأسعار', '', { submit: true, form: 'gfxf', cls: 'ink', ic: 'check', off: s.into !== 'SAME' && !(U.num(s.v) > 0) })
  });
  h.go = () => { const r = O.goodsFx(h.s.v, h.s.into); if (!r.ok) { h.s.err = r.error; h.update(); return; } h.close(); D.native.haptic('ok'); UI.now(); UI.toast('حُوّلت الأسعار', { good: true }); };
};
UI.input({ 'gfx-rate': (v) => { const h = topSheet(); h.s.v = v; h.s.err = ''; h.update(); } }); UI.form({ gfx: () => topSheet().go() }); UI.on({ 'goods-fx': () => P.goodsFx(), 'gfx-into': (d) => { const h = topSheet(); h.s.into = d.v; h.s.err = ''; h.update(); } });
/* What is earned on one piece, when the shop has written what it pays for it. */
P.profit = (q) => { if (!(U.num(q.cost) > 0)) return null; const [pc, pv] = P.price(q), [cc, cv] = P.cost(q), p = { price: pv, currency: pc, cost: cv, costCur: cc }; const a = S.convert(U.num(p.price), p.currency), b = S.convert(U.num(p.cost), p.costCur || p.currency); if ((p.costCur || p.currency) === p.currency) return { cur: p.currency, v: U.round2(p.price - p.cost), pc: Math.round((p.price - p.cost) / p.cost * 100) }; return a && b ? { cur: 'USD', v: U.round2(a.usd - b.usd), pc: Math.round((a.usd - b.usd) / b.usd * 100) } : null; };
P.goodBody = (p, o) => {
  o = o || {}; const n = G.left(p), st = G.state(p), pr = P.profit(p), h = p.track ? G.history(p.id) : [], id = { d: { id: p.id } };
  const [pc, pv] = P.price(p), [price, l] = P.money({ [pc]: pv }, { zero: pc }), tiles = [['سعر البيع', price, 'green', { l }], [n === null ? 'الكمية' : 'المتوفر', '<b class="amt">' + (n === null ? 'غير معدود' : U.qty(n)) + '</b>', st === 'out' ? 'red' : st === 'low' ? 'amber' : 'blue', { l: n === null ? 9 : Math.max(3, U.qty(n).length) }]];
  if (pr) { const [h1, l1] = P.money({ [pr.cur]: pr.v }, { zero: pr.cur }); tiles.push(['ربح القطعة', h1, 'violet', { l: l1 }]); }
  return '<section class="ident" data-k="hero">' + P.cover(p, 'xl') + '<b class="nm">' + U.words(p.name) + '</b><span class="pills">' + (p.barcode ? '<span class="pillc">' + ic('barcode') + '<bdi dir="ltr">' + esc(p.barcode) + '</bdi></span>' : '') + (p.cat ? '<span class="tag tint k-' + G.tone(p.cat) + '">' + esc(p.cat) + '</span>' : '') + '</span></section>' + P.cts(tiles, 'fig') +
    '<div class="two" data-k="acts">' + btn('استلام', 'goods-in', { ...id, cls: 'ink', ic: 'truck' }) + btn(p.track ? 'تصحيح العدد' : 'بدء العد', 'good-count', { ...id, ic: 'tally' }) + '</div>' +
    P.facts([['التكلفة', U.num(p.cost) > 0 ? amt(...P.cost(p)) : 'لم تُكتب'], pr ? ['الربح بالقطعة', '<span class="' + (pr.v >= 0 ? 'go' : 'badt') + '">' + amt(pr.cur, pr.v) + '</span> <small>' + pr.pc + '%</small>'] : null, p.track ? ['حد التنبيه', U.num(p.min) > 0 ? U.qty(p.min) : 'عند النفاد'] : null]) +
    (S.storeOwner() && !o.quiet ? '<div class="two" data-k="ed">' + btn('تعديل الصنف', 'good-edit', { ...id, ic: 'pencil' }) + btn('إخفاء من البيع', 'good-hide', { ...id, cls: 'badl', ic: 'eyeOff' }) + '</div>' : '') +
    (p.track ? sec('حركة الصنف', '<small>آخر 45 يومًا</small>') + (h.length ? list(h.slice(0, 40).map((x, i) => { const w = WHY[x.k] || WHY.out; return row({ k: 'h' + i, lead: ico(w[1], w[2] + ' s'), t: w[0], s: P.when(x.at) + (x.note ? '، ' + esc(x.note) : ''), m: '<b class="' + (x.q > 0 ? 'go' : '') + '" dir="ltr">' + (x.q > 0 ? '+' : '−') + U.qty(Math.abs(x.q)) + '</b>' }); }), '', 'hist') : '<div class="card">' + UI.empty('history', 'لا حركة في هذه الفترة') + '</div>') : UI.note('', 'هذا الصنف يُباع دون عدّ. ابدأ العد لمعرفة المتوفر منه والتنبيه قبل نفاده.'));
};
UI.view('good', { tone: 'amber', render(p) { const x = O.product(p.id); return x ? P.bar('الصنف') + P.sc(P.goodBody(x)) : P.bar('الصنف') + P.sc(UI.empty('goods', 'هذا الصنف لم يعد موجودًا')); } });
P.countSheet = (id) => {
  const p = O.product(id), now = p.track ? G.left(p) : 0;
  const h = UI.sheet({ title: p.track ? 'تصحيح العدد' : 'كم قطعة متوفرة الآن؟', sub: U.words(p.name), tone: 'amber', state: { x: '' }, render: (s) => { const v = U.num(s.x), d = U.round2(v - now); return '<div class="qbox"><div class="val' + (s.x ? '' : ' none') + '"><bdi dir="ltr">' + P.shown(s.x || String(now)) + '<u></u></bdi></div><small>' + (!p.track ? 'العدد الموجود على الرف' : !s.x ? 'المسجّل ' + U.qty(now) + '. اكتب العدد الحقيقي.' : d === 0 ? '<span class="go">مطابق للمسجّل</span>' : d > 0 ? '<span class="go">أكثر من المسجّل بـ ' + U.qty(d) + '</span>' : '<span class="waitt">أقل من المسجّل بـ ' + U.qty(-d) + '</span>') + '</small></div>' + P.keys(); }, foot: (s) => btn('حفظ العدد', 'sheet-yes', { cls: 'ink', ic: 'check', off: s.x === '' }), key: (k, x) => { if (k === 'Enter') { if (x.s.x !== '') x.close(true); return; } x.s.x = P.typeKey(x.s.x, k); x.update(); } });
  h.value.then((ok) => { if (ok !== true || h.s.x === '') return; const r = G.count(id, U.num(h.s.x)); UI.now(); D.native.haptic(r.ok ? 'ok' : 'bad'); UI.toast(r.ok ? p.name + ': المتوفر الآن ' + U.qty(r.now) : r.error, { good: r.ok, bad: !r.ok }); });
};
UI.on({
  'good-count': (d) => P.countSheet(d.id), 'good-edit': (d) => P.productForm({ id: d.id }),
  'good-hide': async (d) => { const p = O.product(d.id); if (!(await UI.confirm({ title: 'إخفاء ' + esc(p.name) + '؟', text: 'يختفي من البيع والبحث، وتبقى فواتيره القديمة كما هي.', ok: 'إخفاء', bad: true }))) return; const r = O.showProduct(d.id, false); if (r.ok && UI.top().name === 'good') UI.back2(); UI.now(); UI.toast(r.ok ? 'أُخفي ' + p.name : r.error, { bad: !r.ok, action: r.ok ? 'تراجع' : '', run: () => { O.showProduct(d.id, true); UI.now(); } }); }
});

/* ---- add or edit a product: what every shop needs first, the rest behind one button ---- */
P.productForm = (o) => {
  o = o || {}; const p = o.id ? O.product(o.id) : null, own = S.storeOwner(), had = p && S.past(p.price, p.currency), hadC = p && U.num(p.cost) > 0 ? S.past(p.cost, p.costCur || p.currency) : null, cur = had?.cur || (p && p.currency !== 'TRY' ? p.currency : L.mainCurrency() === 'USD' ? 'USD' : 'SYP');
  const h = UI.sheet({
    title: p ? 'تعديل الصنف' : 'صنف جديد', tone: 'amber', focus: p ? '' : o.barcode || o.name ? (o.name ? '[name=price]' : '[name=name]') : '[name=name]',
    state: { more: !!(p && (U.num(p.cost) > 0 || U.num(p.min) > 0 || p.cat)), v: { name: p?.name || o.name || '', price: had ? U.qty(had.amount) : '', barcode: p?.barcode || o.barcode || '', cost: hadC ? U.qty(hadC.amount) : '', min: p && U.num(p.min) > 0 ? U.qty(p.min) : '', cat: p?.cat || '', left: '' }, cur, ccur: hadC?.cur || (p?.costCur && p.costCur !== 'TRY' ? p.costCur : cur), err: null },
    /* A code read while the form is open is the code of this product, unless another one already has it. */
    scan: (code, x) => { const other = G.byCode(code); if (other && other !== p) { UI.toast('هذا باركود «' + other.name + '»، وهو مسجل من قبل', { bad: true }); return; } if (p && S.linked()) return; x.keep(); x.s.v.barcode = code; x.redo(); UI.$('[name=name]', x.el)?.focus(); },
    render: (s) => '<form class="form" data-form="product" id="prform">' +
      fld('name', { ic: 'box', ph: 'اسم الصنف', v: s.v.name, bad: s.err?.field === 'name', off: !own, max: 120, enter: 'next' }) +
      '<div class="rowf">' + fld('price', { ic: 'tag', ph: 'سعر البيع', v: s.v.price, mode: 'decimal', bad: s.err?.field === 'price', off: !own }) + P.curSeg('pf-cur', s.cur) + '</div>' +
      fld('barcode', { ic: 'barcode', ph: 'الباركود، أو اتركه فارغًا', v: s.v.barcode, dir: 'ltr', off: !!p && S.linked(), bad: s.err?.field === 'barcode', max: 60, end: (p && S.linked()) || !D.native.canScan() ? '' : '<button type="button" class="sq mini" data-act="pf-scan" aria-label="مسح الباركود">' + ic('camera') + '</button>' }) +
      (s.more ? (p ? '' : fld('left', { pre: 'المتوفر الآن', ph: 'كم قطعة؟', v: s.v.left, mode: 'decimal' })) + '<div class="rowf">' + fld('cost', { pre: 'التكلفة', ph: '—', v: s.v.cost, mode: 'decimal' }) + P.curSeg('pf-ccur', s.ccur) + '</div>' + fld('min', { pre: 'حد التنبيه', ph: '—', v: s.v.min, mode: 'decimal', after: 'قطعة' }) + fld('cat', { ic: 'list', ph: 'القسم، مثل: مشروبات', v: s.v.cat, max: 30 }) + (G.cats().length ? '<div class="chips" data-k="cc">' + G.cats().slice(0, 12).map((c) => '<button type="button" class="chip dotted k-' + G.tone(c) + '" data-act="pf-cat" data-v="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' : '') : btn('الكمية والتكلفة والقسم', 'pf-more', { cls: 'text', ic: 'down' })) +
      (s.err ? '<p class="err" role="alert">' + s.err.error + '</p>' : '') + '</form>',
    foot: !own ? null : () => btn(p ? 'حفظ التعديل' : o.then ? 'حفظ وإضافة للفاتورة' : 'حفظ الصنف', '', { submit: true, form: 'prform', cls: 'ink', ic: 'check' })
  });
  h.keep = () => { const f = UI.$('form', h.el); if (f) for (const x of f.elements) if (x.name) h.s.v[x.name] = x.value; };
  h.redo = () => { h.html = ''; h.update(); const f = UI.$('form', h.el); if (f) for (const x of f.elements) if (x.name && h.s.v[x.name] !== undefined) x.value = h.s.v[x.name]; };
  h.save = () => {
    h.keep(); const s = h.s, d = { name: s.v.name, price: s.v.price, currency: s.cur, barcode: s.v.barcode, ...(s.more ? { cost: s.v.cost, costCur: s.ccur, min: s.v.min, cat: s.v.cat } : {}) }, r = p ? O.editProduct(p.id, d) : O.addProduct(d);
    if (!r.ok) { s.err = r; h.update(); D.native.haptic('bad'); if (r.field) UI.$('[name=' + r.field + ']', h.el)?.focus(); return; }
    if (!p && s.more && String(s.v.left).trim() !== '' && U.num(s.v.left) >= 0) G.count(r.product.id, U.num(s.v.left));
    h.close(); D.native.haptic('ok'); UI.glow(r.product.id); if (o.then) o.then(r.product); else { UI.now(); UI.toast(p ? 'حُفظ التعديل' : 'سُجّل ' + r.product.name, { good: true }); }
  };
  return h;
};
UI.form({ product: () => topSheet().save() });
UI.on({
  product: (d) => UI.go('good', { id: d.id }), 'product-new': () => P.productForm({}),
  'pf-cur': (d) => { const h = topSheet(); if (!S.storeOwner()) return; h.keep(); if (h.s.ccur === h.s.cur && !h.s.v.cost) h.s.ccur = d.v; h.s.cur = d.v; h.update(); }, 'pf-ccur': (d) => { const h = topSheet(); h.keep(); h.s.ccur = d.v; h.update(); },
  'pf-more': () => { const h = topSheet(); h.keep(); h.s.more = true; h.update(); }, 'pf-cat': (d) => { const h = topSheet(); h.keep(); h.s.v.cat = d.v; h.redo(); },
  'pf-scan': async () => { const h = topSheet(), c = await D.native.scan(); if (c && !h.closed) h.o.scan(c, h); }
});

/* ---- goods coming in: scan each box, write how many, save once ---- */
const I = (D.intake = { items: [], note: '', paid: false });
I.start = (id) => { if (!I.items.length) { I.items = []; I.note = ''; I.paid = false; } if (id) I.add(O.product(id), 1); };
I.add = (p, n) => { const x = I.items.find((i) => i.id === p.id); if (x) x.qty = U.round2(x.qty + (n || 1)); else { const v = S.past(p.cost, p.costCur || p.currency); I.items.unshift({ id: p.id, qty: n || 1, cost: U.num(p.cost) > 0 && v ? v.amount : 0, cur: v?.cur || 'SYP' }); } UI.glow('in' + p.id); };
I.total = () => { const t = L.blank(); for (const i of I.items) if (U.num(i.cost) > 0) t[i.cur] = U.round2(t[i.cur] + i.cost * i.qty); return t; };
P.intakeLine = (i) => { const p = O.product(i.id); return '<div class="it' + (UI.isNewest('in' + i.id) ? ' fresh' : '') + '" data-k="' + i.id + '"><button type="button" class="nm1" data-act="in-line" data-id="' + i.id + '"><b>' + esc(p?.name || '') + '</b><small>' + (U.num(i.cost) > 0 ? 'التكلفة ' + amt(i.cur, i.cost) : 'بدون تكلفة') + '</small></button><div class="qt"><button type="button" data-act="in-less" data-id="' + i.id + '" aria-label="إنقاص">' + ic(i.qty > 1 ? 'minus' : 'trash') + '</button><button type="button" class="n" data-act="in-line" data-id="' + i.id + '" aria-label="تغيير الكمية">' + U.qty(i.qty) + '</button><button type="button" data-act="in-more" data-id="' + i.id + '" aria-label="زيادة">' + ic('plus') + '</button></div><span class="sum1">' + (U.num(i.cost) > 0 ? amt(i.cur, i.cost * i.qty) : '<span class="no">—</span>') + '</span></div>'; };
UI.view('intake', {
  tone: 'amber', foot: true, enter: () => D.scan.enter(), leave: () => D.scan.leave(),
  scan: (code) => { const p = G.byCode(code); if (p) { I.add(p, 1); UI.now(); return true; } if (S.storeOwner()) P.productForm({ barcode: code, then: (x) => { I.add(x, 1); UI.now(); } }); else UI.toast('هذا الباركود غير مسجل', { bad: true }); return false; },
  render() {
    const a = I.items, t = I.total(), has = U.CURS.some((c) => t[c] > 0), cam = D.scan.on, n = a.reduce((x, i) => x + i.qty, 0);
    return P.bar('استلام بضاعة', { end: a.length ? ib('trash', 'in-clear', 'تفريغ') : '' }) +
      '<div class="tools" data-k="tools">' + (cam ? '<div class="cam" data-k="cam" id="cam" data-own="1"></div>' : '') + (D.native.canScan() ? '<div class="two">' + btn(cam ? 'إيقاف الكاميرا' : 'مسح باركود', 'in-cam', { cls: 'tint', ic: 'barcode' }) + btn('من القائمة', 'in-pick', { ic: 'list' }) + '</div>' : btn('اختيار صنف من القائمة', 'in-pick', { cls: 'tint', ic: 'list' })) + '</div>' +
      P.sc(a.length ? list(a.map(P.intakeLine), 'basket', 'items') + fld('note', { id: 'in-note', ic: 'truck', ph: 'اسم المورّد أو ملاحظة (اختياري)', v: I.note, on: 'in-note', max: 100 }) + (has ? list([UI.toggle('in-paid', I.paid, 'دُفعت من الصندوق', 'يُسجّل ' + pair(t, { sep: ' و ' }) + ' كمصروف اليوم', null, 'cashOut')]) : '') : '<div class="card">' + UI.empty('truck', 'امسح أول صنف مستلم', 'كل مسحة تضيف قطعة. اضغط العدد لتعديله، والاسم لكتابة التكلفة.') + '</div>', 'tight') +
      P.foot((has ? '<div class="grand"><span>التكلفة</span><b>' + pair(t, { sep: '&nbsp;&nbsp;&nbsp;' }) + '</b></div>' : '') + btn(a.length ? 'إضافة ' + U.count(Math.round(n), 'قطعة واحدة', 'قطعتين', 'قطع', 'قطعة') + ' إلى البضاعة' : 'إضافة إلى البضاعة', 'in-save', { cls: 'ink', ic: 'check', off: !a.length }));
  }
});
const inItem = (id) => I.items.find((i) => i.id === id);
UI.input({ 'in-note': (v) => { I.note = v; } });
UI.on({
  'in-cam': () => { if (D.scan.on) D.scan.stop(); else D.scan.start(); UI.now(); D.scan.place(); }, 'in-pick': () => P.pickGood({ title: 'اختر الصنف المستلم', onPick: (p) => { I.add(p, 1); UI.now(); P.intakeSheet(p.id); } }),
  'in-more': (d) => { const i = inItem(d.id); i.qty = U.round2(i.qty + 1); D.native.haptic('tick'); UI.now(); }, 'in-less': (d) => { const i = inItem(d.id); if (i.qty > 1) i.qty = U.round2(i.qty - 1); else I.items.splice(I.items.indexOf(i), 1); D.native.haptic('tick'); UI.now(); }, 'in-line': (d) => P.intakeSheet(d.id),
  'in-clear': () => { const was = I.items; I.items = []; UI.now(); UI.toast('فُرّغت القائمة', { action: 'تراجع', run: () => { I.items = was; UI.now(); } }); }, 'in-paid': () => { I.paid = !I.paid; UI.now(); },
  'in-save': () => { const r = G.receive(I.items, { note: I.note.trim(), paid: I.paid }); if (!r.ok) { UI.toast(r.error, { bad: true }); return; } for (const i of I.items) UI.glow(i.id); I.items = []; I.note = ''; I.paid = false; D.native.haptic('ok'); D.scan.ding('done'); if (UI.top().name === 'intake') UI.back2(); UI.now(); UI.toast('أُضيف ' + U.count(r.n, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا') + ' إلى البضاعة', { good: true }); }
});
/* How many came, and what one of them costs. */
P.intakeSheet = (id) => {
  const i = inItem(id), p = O.product(id); if (!i) return;
  const h = UI.sheet({ title: U.words(p.name), tone: 'amber', state: { x: '', what: 'qty', cur: i.cur }, render: (s) => UI.seg('is-what', [['qty', 'كم قطعة وصلت'], ['cost', 'تكلفة القطعة']], s.what) + '<div class="qbox' + (s.what === 'cost' ? ' withcur' : '') + '"><div class="val' + (s.x ? '' : ' none') + '"><bdi dir="ltr">' + P.shown(s.x || String(s.what === 'qty' ? i.qty : i.cost || 0)) + '<u></u></bdi></div>' + (s.what === 'cost' ? P.curSeg('is-cur', s.cur) : '') + '</div>' + P.keys(), foot: () => btn('حفظ', 'is-save', { cls: 'ink', ic: 'check' }), key: (k, x) => { if (k === 'Enter') { UI.acts['is-save'](); return; } x.s.x = P.typeKey(x.s.x, k); x.update(); } }); h.item = i;
};
UI.on({ 'is-what': (d) => { const h = topSheet(); take(h); h.s.what = d.v; h.update(); }, 'is-cur': (d) => { const h = topSheet(); h.s.cur = d.v; h.item.cur = d.v; h.update(); }, 'is-save': () => { const h = topSheet(); take(h); h.close(); UI.now(); } });
const take = (h) => { if (h.s.x !== '') { const v = U.num(h.s.x); if (h.s.what === 'qty') { if (v > 0) h.item.qty = U.round2(v); } else { h.item.cost = U.round2(v); h.item.cur = h.s.cur; } h.s.x = ''; } };

/* ---- one invoice written on a person ---- */
D.invoice = { start: (id) => UI.acts.sell({ id: id || '' }) };
P.invoiceBody = (v) => { const c = O.client(v.clientId), dead = v.status === 'void', t = v.totals || O.totalsOf(v.items); return (dead ? UI.note('bad', 'هذه الفاتورة ملغاة ولا تدخل في دين العميل.') : '') + P.slip({ tone: 'blue', t: esc(c?.name || 'عميل محذوف'), s: P.when(v.createdAt) + (v.createdBy ? '، ' + esc(v.createdBy) : ''), tag: 'على الحساب', items: v.items.map((i) => P.itemLine({ k: i.id, name: i.name, qty: i.qty, price: i.unitPrice, cur: i.currency, barcode: i.barcode })), n: U.count(v.items.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا'), sum: pair(t), more: ['رقم الفاتورة', '<bdi dir="ltr">' + esc(v.number) + '</bdi>'] }) + (v.note ? P.facts([['ملاحظة', esc(v.note)]]) : ''); };
P.invoiceFoot = (v) => '<div class="two">' + btn('فاتورة PDF', 'inv-pdf', { cls: 'ink', ic: 'file', d: { id: v.id } }) + btn('سجل العميل', 'inv-client-page', { ic: 'user', d: { id: v.clientId }, off: !O.client(v.clientId) }) + '</div>';
UI.view('invoice', {
  tone: 'blue', foot: true,
  render(p) { const v = O.invoice(p.id); if (!v) return P.bar('الفاتورة') + P.sc(UI.empty('receipt', 'هذه الفاتورة لم تعد موجودة')); return P.bar('فاتورة على الحساب', { end: v.status !== 'void' && S.can('deletePurchase') ? ib('trash', 'inv-void', 'إلغاء الفاتورة', { d: { id: v.id } }) : '' }) + P.sc(P.invoiceBody(v)) + P.foot(P.invoiceFoot(v)); }
});
UI.on({
  'inv-pdf': (d) => D.exports.invoice(d.id), 'inv-client-page': (d) => { const s = UI.stack(), under = s[s.length - 2]; if (under?.name === 'client' && under.p.id === d.id) UI.back(); else UI.go('client', { id: d.id }, { replace: true }); },
  'inv-void': async (d) => { const v = O.invoice(d.id); if (!(await UI.confirm({ title: 'إلغاء الفاتورة؟', text: 'يُخصم ' + pair(v.totals, { sep: ' و ' }) + ' من دين ' + esc(O.client(v.clientId)?.name || '') + '، وتُعاد الأصناف المعدودة إلى البضاعة. تبقى الفاتورة محفوظة كملغاة.', ok: 'إلغاء الفاتورة', bad: true }))) return; const r = O.voidInvoice(d.id); UI.now(); UI.toast(r.ok ? 'أُلغيت الفاتورة' : r.error, { good: r.ok, bad: !r.ok }); }
});
})();
