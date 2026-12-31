/* Daftar 2.2 — selling. Scan or tap the goods, then one of two buttons: the money was taken, or it goes on a person.
   One note belongs to every sale, and a name typed in it finds the person by itself. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, B = D.sale, G = D.goods, X = D.box, esc = U.esc;
const { ic, ico, ib, btn, amt, pair, fld, row, list, sec } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1], CUR2 = { SYP: 'ل.س', USD: '$' };
const nItems = (n) => U.count(n, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا');

/* ---- pieces both views share ---- */
/* One product to tap: its cover, its name, its price, what is left of it, and how many are already in the basket. */
P.goodTile = (p, n, o) => { const left = G.left(p), st = G.state(p); return '<button type="button" class="tile k-' + G.tone(p.cat) + (n ? ' got' : '') + '" data-act="' + (o?.act || 'sell-add') + '" data-id="' + p.id + '" data-k="' + p.id + '"><span class="tcov">' + ic('goods') + (left === null ? '' : '<small class="' + (st || 'in1') + '">' + (st === 'out' ? 'نفد' : 'متوفر ' + U.qty(left)) + '</small>') + '</span><b>' + U.words(p.name) + '</b><span class="pr">' + (o?.cost ? (U.num(p.cost) > 0 ? amt(...P.cost(p)) : '<span class="no">بدون تكلفة</span>') : amt(...P.price(p))) + '</span>' + (n ? '<em>' + U.qty(n) + '</em>' : '') + '</button>'; };
/* Which goods stand there to be tapped: the most sold, all of them, or one group. */
P.shelf = (s) => { const q = String(s.q || '').trim(); if (q) return G.search(q); if (s.cat === '*') return G.all(); if (s.cat) return G.all().filter((p) => p.cat === s.cat); return G.frequent(UI.desk ? 60 : 24); };
P.shelfChips = (s, act) => { const cats = G.cats(); return '<div class="chips" data-k="cats">' + [['', 'الأكثر بيعًا'], ['*', 'الكل'], ...cats.map((c) => [c, c])].map(([k, t]) => '<button type="button" class="chip' + (k && k !== '*' ? ' dotted k-' + G.tone(k) : '') + '" aria-pressed="' + ((s.cat || '') === k) + '" data-act="' + act + '" data-v="' + esc(k) + '">' + esc(t) + '</button>').join('') + '</div>'; };
P.tiles = (a, n) => { const m = new Map(); for (const i of B.now().items) if (i.id) m.set(i.id, (m.get(i.id) || 0) + i.qty); return '<div class="tiles" data-k="tiles">' + a.slice(0, n).map((p) => P.goodTile(p, m.get(p.id))).join('') + '</div>'; };
/* A line of the basket. */
P.basketLine = (i) => '<div class="it' + (UI.isNewest(i.k) ? ' fresh' : '') + '" data-k="' + i.k + '"><button type="button" class="nm1" data-act="line" data-k2="' + i.k + '"><b>' + U.words(i.name) + '</b><small>' + (i.id || i.qty !== 1 ? amt(i.cur, i.price) + ' للقطعة' : 'مبلغ بدون صنف') + '</small></button><div class="qt"><button type="button" data-act="line-less" data-k2="' + i.k + '" aria-label="إنقاص">' + ic(i.qty > 1 ? 'minus' : 'trash') + '</button><button type="button" class="n" data-act="line" data-k2="' + i.k + '" aria-label="تغيير الكمية">' + U.qty(i.qty) + '</button><button type="button" data-act="line-more" data-k2="' + i.k + '" aria-label="زيادة">' + ic('plus') + '</button></div><span class="sum1">' + amt(i.cur, i.price * i.qty) + '</span></div>';
/* The invoice being written. */
P.basket = (a) => '<section class="open1" data-k="open"><div class="slip open">' + list(a.map(P.basketLine), 'basket', 'items') + '</div></section>';
/* The note. A customer whose name is being typed is offered beside it. */
P.saleNote = () => {
  const c = B.now(), who = O.client(c.clientId), w = P.words(c.note), hits = !who && String(c.note || '').trim().length > 1 ? S.data.clients.filter((x) => P.match(x, w)).sort(P.byName).slice(0, 4) : [];
  return (hits.length ? '<div class="chips who" data-k="who">' + hits.map((x) => '<button type="button" class="chip" data-act="sell-who" data-id="' + x.id + '">' + ic('user') + esc(x.name) + '</button>').join('') + '</div>' : '') +
    '<div class="nline" data-k="note">' + (who ? '<button type="button" class="pill k-' + P.tone(who.id) + '" data-act="sell-nobody" aria-label="إزالة ' + esc(who.name) + '">' + P.avatar(who, null, 'xs') + '<span>' + esc(who.name) + '</span>' + ic('x') + '</button>' : '') + fld('note', { id: 'sell-note', ic: 'pencil', ph: who ? 'ملاحظة' : 'ملاحظة أو اسم العميل', v: c.note, on: 'sell-note', max: 160 }) + '</div>';
};
/* What it comes to, in the money the shop takes for it. */
P.saleTotal = (big) => {
  const c = B.now(), t = B.sum(c), cur = B.cur(c), v = B.total(c), mixed = U.CURS.filter((k) => t[k] > 0).length > 1, n = c.items.length, both = S.hasRate('SYP') && (mixed || t.USD > 0), other = v !== null && both ? S.convert(v, cur) : null;
  return '<div class="total' + (big ? ' big' : '') + '" data-k="total"><span class="tx"><small>' + (n ? nItems(n) : 'المجموع') + (c.paid !== null && c.paid !== undefined ? '، <span class="waitt">معدّل</span>' : '') + '</small>' + (mixed ? '<small class="mix">' + pair(t, { sep: ' + ' }) + '</small>' : other ? '<small class="mix">يساوي ' + (cur === 'USD' ? amt('SYP', Math.round(other.syp)) : amt('USD', other.usd)) + '</small>' : '') + '</span>' +
    (both ? UI.seg('sell-cur', [['SYP', CUR2.SYP], ['USD', CUR2.USD]], cur, { cls: 'mini2', label: 'العملة المقبوضة' }) : '') + '<button type="button" class="sumb" data-act="sell-total"' + (n ? '' : ' disabled') + ' aria-label="تعديل المبلغ المقبوض">' + (v === null ? '<span class="badt">بدون سعر</span>' : amt(cur, v)) + '</button></div>';
};
P.payButtons = (kb) => { const c = B.now(), who = O.client(c.clientId), off = !c.items.length; return '<div class="two pay2" data-k="pay">' + btn('مقبوض', 'sell-cash', { cls: 'go', ic: 'cash', off, kbd: kb ? 'F9' : '' }) + btn(who ? 'على ' + esc(who.name) : 'على الحساب', 'sell-debt', { cls: 'ink', ic: 'debt', off, kbd: kb ? 'F8' : '' }) + '</div>'; };

/* ---- the page on the phone ---- */
UI.view('sell', {
  tone: 'slate', foot: true, state: () => ({ q: '', cat: '', pane: B.now().items.length ? 'cart' : 'shelf', n: 45 }),
  enter: () => { D.scan.enter(); }, leave: () => { D.scan.leave(); },
  render(_p, s, pg) {
    const c = B.now(), n = c.items.length, held = B.held().length, q = String(s.q || '').trim(), a = s.pane === 'shelf' || q ? P.shelf(s) : [], cam = D.scan.on, any = G.all().length; pg.more = a.length > s.n ? () => { s.n += 45; UI.now(); } : null;
    const none = () => (q ? UI.empty('search', 'لا يوجد صنف بهذا الاسم', '', S.storeOwner() ? btn('إضافة «' + esc(q) + '»', 'sell-new', { cls: 'ink', ic: 'plus' }) : '') : UI.empty('goods', 'لا توجد بضاعة مسجلة بعد', S.storeOwner() ? 'سجّل الصنف مرة واحدة بسعره، أو بِع بمبلغ مباشرة.' : 'صاحب المحل يضيف الأصناف. يمكنك البيع بمبلغ مباشرة.', '<div class="two">' + btn('بيع بمبلغ', 'sell-free', { cls: 'ink', ic: 'pad' }) + (S.storeOwner() ? btn('صنف جديد', 'sell-new', { ic: 'plus' }) : '') + '</div>'));
    const pane = UI.seg('sell-pane', [['shelf', 'البضاعة'], ['cart', 'الفاتورة' + (n ? ' <b>' + U.fmt(n) + '</b>' : '')]], s.pane, { cls: 'inbar', label: 'ما يظهر' });
    return P.bar('بيع', { end: (held ? ib('clock', 'sell-hold', 'الفواتير المعلّقة', { n: held }) : '') + pane }) +
      '<div class="tools" data-k="tools">' + (cam ? '<div class="cam" data-k="cam" id="cam" data-own="1"></div>' : '') +
        '<div class="tl sell">' + fld('q', { id: 'sell-q', ic: 'search', ph: UI.w / UI.zoom < 345 ? 'صنف أو باركود' : 'اسم الصنف أو الباركود', v: s.q, on: 'sell-q', clear: true, enter: 'done' }) + (D.native.canScan() ? ib('barcode', 'sell-cam', cam ? 'إيقاف الكاميرا' : 'مسح بالكاميرا', { cls: cam ? 'lit' : 'tint' }) : '') + ib('pad', 'sell-free', 'بيع بمبلغ') + '</div></div>' +
      P.sc(s.pane === 'cart' && !q ? (n ? '<div class="sec" data-k="ch"><h2>' + nItems(n) + '</h2>' + btn('تعليق', 'sell-hold', { cls: 'sm', ic: 'clock' }) + btn('تفريغ', 'sell-clear', { cls: 'sm badl', ic: 'trash' }) + '</div>' + P.basket(c.items) : UI.empty('sell', 'الفاتورة فارغة', 'امسح باركود الصنف، أو اختره من البضاعة.', D.native.canScan() ? btn(cam ? 'إيقاف الكاميرا' : 'مسح بالكاميرا', 'sell-cam', { cls: cam ? '' : 'ink', ic: cam ? 'x' : 'barcode' }) : ''))
        : !any && !q ? none() : (q ? '' : P.shelfChips(s, 'sell-cat')) + (a.length ? P.tiles(a, s.n) : none()), 'tight') +
      P.foot(P.saleNote() + P.saleTotal() + P.payButtons());
  },
  back: (pg) => { if (pg.s.q) { pg.s.q = ''; UI.now(); return true; } return false; }
});
const page = () => UI.top(), redraw = () => UI.now();
UI.input({
  'sell-q': (v) => { const s = page().s; s.q = v; s.n = 45; redraw(); const sc = UI.$('.sc', page().el); if (sc) sc.scrollTop = 0; },
  'sell-note': (v) => { B.note(v); redraw(); }
});
/* Goods come in from everywhere: a tap, the camera, a hand scanner, or a code typed in the search box. */
const put = (p, n) => { const had = B.now().items.length, i = B.add(p, n); if (B.now().items.length > had) fed = true; UI.glow(i.k); return i; };
/* The paper moves with what happens: down by one line for every line added, and off the page when the sale is closed. Nothing waits for it. */
let fed = false; const paper = () => UI.$('.open1 .slip', UI.top()?.el), EASE = 'cubic-bezier(.2,.8,.2,1)';
const feed = () => { const s = paper(), r = s && UI.$('.it', s); fed = false; if (r && s.animate && !UI.calm()) s.animate([{ transform: 'translateY(-' + r.offsetHeight + 'px)' }, { transform: 'none' }], { duration: 200, easing: EASE }); };
UI.views.sell.after = () => { if (fed) feed(); };
const lifted = () => {
  const s = paper(), root = UI.$('#pages'); if (!s || !s.animate || UI.calm()) return () => {}; let x = 0, y = 0; for (let e = s; e && e !== root; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } for (let e = s.parentElement; e && e !== root; e = e.parentElement) y -= e.scrollTop;
  const c = s.cloneNode(true); c.setAttribute('aria-hidden', 'true'); c.classList.add('gone1'); c.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + s.offsetWidth + 'px'; for (const b of c.querySelectorAll('button')) b.tabIndex = -1;
  return () => { root.append(c); const a = c.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-16px)', opacity: 0 }], { duration: 200, easing: 'ease-in' }); a.onfinish = a.oncancel = () => c.remove(); setTimeout(() => c.remove(), 500); };
};
B.scanned = (code) => {
  const p = G.byCode(code); if (!p) return false; put(p); const st = G.state(p); if (st === 'out') UI.toast(p.name + ': نفدت الكمية المسجلة', { bad: true }); return true;
};
const newGood = (code, name) => P.productForm({ barcode: code || '', name: name || '', then: (p) => { put(p); const pg = page(); if (pg.name === 'sell') { pg.s.q = ''; pg.s.pane = 'cart'; } redraw(); UI.toast('أُضيف ' + p.name, { good: true }); } });
P.unknownCode = (code) => { if (S.storeOwner()) newGood(code); else UI.toast('الباركود ' + code + ' غير مسجل. اطلب من صاحب المحل إضافته.', { bad: true }); };
UI.on({
  sell: (d) => { if (d.id) B.person(d.id); if (UI.desk) UI.tab('sell'); else if (UI.top()?.name !== 'sell') UI.go('sell'); },
  'sell-add': (d) => { put(O.product(d.id)); D.native.haptic('tick'); redraw(); },
  'sell-new': () => { const q = String(page().s.q || '').trim(); newGood(/^\d{5,}$/.test(U.latin(q)) ? U.latin(q) : '', /^\d{5,}$/.test(U.latin(q)) ? '' : q); },
  'sell-pane': (d) => { page().s.pane = d.v; redraw(); const sc = UI.$('.sc', page().el); if (sc) sc.scrollTop = 0; }, 'sell-cat': (d) => { const s = page().s; s.cat = d.v; s.n = 45; s.q = ''; redraw(); },
  'sell-cam': () => { const pg = page(); if (D.scan.on) D.scan.stop(); else { pg.s.pane = 'cart'; D.scan.start(); } redraw(); D.scan.place(); },
  'sell-who': (d) => { const c = O.client(d.id); B.person(d.id); B.note(''); void c; redraw(); }, 'sell-nobody': () => { B.person(''); redraw(); },
  'sell-cur': (d) => { B.money(d.v); redraw(); },
  'sell-clear': () => { const back = B.clear(); page().s.pane = 'shelf'; redraw(); UI.toast('فُرّغت الفاتورة', { action: 'تراجع', run: () => { back(); page().s.pane = 'cart'; redraw(); } }); },
  'line-more': (d) => { const i = B.item(d.k2); if (i) B.set(d.k2, { qty: i.qty + 1 }); D.native.haptic('tick'); redraw(); },
  'line-less': (d) => { const i = B.item(d.k2); if (!i) return; D.native.haptic('tick'); if (i.qty > 1) { B.set(d.k2, { qty: i.qty - 1 }); redraw(); return; } const back = B.drop(d.k2); redraw(); UI.toast('حُذف ' + i.name, { action: 'تراجع', run: () => { back(); redraw(); } }); },
  line: (d) => P.lineSheet(d.k2), 'sell-free': () => P.freeSheet(), 'sell-total': () => P.totalSheet(), 'sell-hold': () => P.heldSheet(),
  'sell-cash': () => finishCash(), 'sell-debt': () => finishDebt()
});

/* ---- small sheets of the sale ---- */
const typed = (s, base) => '<div class="qbox"><div class="val' + (s.x ? '' : ' none') + '" style="--n:' + Math.max(5, String(s.x || base).length) + '"><bdi dir="ltr">' + P.shown(s.x || String(base)) + '<u></u></bdi></div></div>';
/* How many, or for how much this once. */
P.lineSheet = (k) => {
  const i = B.item(k); if (!i) return;
  const h = UI.sheet({
    title: U.words(i.name), sub: 'المجموع ' + amt(i.cur, i.price * i.qty), state: { x: '', what: i.id ? 'qty' : 'price' },
    render: (s) => UI.seg('ln-what', [['qty', 'الكمية'], ['price', 'السعر']], s.what) + typed(s, s.what === 'qty' ? i.qty : i.price) + P.keys(),
    foot: (s) => '<div class="two">' + btn('حذف', 'ln-drop', { cls: 'badl', ic: 'trash' }) + btn('حفظ', 'sheet-yes', { cls: 'ink', ic: 'check', off: s.x !== '' && !(U.num(s.x) > 0) }) + '</div>',
    key: (q, x) => { if (q === 'Enter') { x.close(true); return; } x.s.x = P.typeKey(x.s.x, q); x.update(); }
  });
  h.item = k; h.value.then((ok) => { if (ok === true && U.num(h.s.x) > 0) B.set(k, h.s.what === 'qty' ? { qty: U.num(h.s.x) } : { price: U.num(h.s.x) }); redraw(); });
};
UI.on({ 'ln-what': (d) => { const h = topSheet(); h.s.what = d.v; h.s.x = ''; h.update(); }, 'ln-drop': () => { const h = topSheet(), i = B.item(h.item), back = B.drop(h.item); h.close(); redraw(); UI.toast('حُذف ' + i.name, { action: 'تراجع', run: () => { back(); redraw(); } }); } });
/* A bare amount: no product, a word about it if wanted. */
P.freeSheet = () => {
  const h = UI.sheet({
    title: 'بيع بمبلغ', tone: 'amber', state: { x: '', cur: L.mainCurrency() === 'USD' ? 'USD' : 'SYP', name: '' },
    render: (s) => '<div class="card amtbox"><small>المبلغ</small><div class="av1"><div class="val' + (s.x ? '' : ' none') + '" style="--n:' + Math.max(5, P.shown(s.x).length) + '"><bdi dir="ltr">' + P.shown(s.x) + '<u></u></bdi></div>' + P.curSeg('fr-cur', s.cur) + '</div></div>' + fld('name', { id: 'fr-name', ic: 'pencil', ph: 'البيان، مثل: خبز أو خضار (اختياري)', v: s.name, on: 'fr-name', max: 40 }) + P.keys(),
    foot: (s) => btn('إضافة للفاتورة', 'sheet-yes', { cls: 'ink', ic: 'plus', off: !(U.num(s.x) > 0) }),
    key: (q, x) => { if (q === 'Enter') { if (U.num(x.s.x) > 0) x.close(true); return; } x.s.x = P.typeKey(x.s.x, q); x.update(); }
  });
  h.value.then((ok) => { if (ok !== true || !(U.num(h.s.x) > 0)) return; const i = B.free(U.num(h.s.x), h.s.cur, h.s.name); UI.glow(i.k); const pg = page(); if (pg.name === 'sell') pg.s.pane = 'cart'; D.native.haptic('ok'); redraw(); });
};
UI.input({ 'fr-name': (v) => { topSheet().s.name = v; } }); UI.on({ 'fr-cur': (d) => { const h = topSheet(); h.s.cur = d.v; h.update(); } });
/* The amount really taken: rounded, or less than the sum. And what to give back from a large note. */
P.totalSheet = () => {
  const c = B.now(), cur = B.cur(c), due = B.due(c, cur); if (due === null) { P.rateForm({ cur: 'SYP', text: 'سعر الدولار مطلوب لحساب المجموع.' }).then(redraw); return; }
  const h = UI.sheet({
    title: 'المبلغ المقبوض', tone: 'green', sub: 'مجموع الفاتورة ' + amt(cur, due), state: { x: c.paid !== null && c.paid !== undefined ? String(c.paid) : '', what: 'pay' },
    render: (s) => { const v = U.num(s.x); return UI.seg('tt-what', [['pay', 'تعديل المجموع'], ['back', 'حساب الباقي']], s.what) + typed(s, s.what === 'pay' ? due : 0) + '<p class="info mid">' + (s.what === 'pay' ? (s.x && v !== due ? (v < due ? 'خصم ' + amt(cur, U.round2(due - v)) : 'زيادة ' + amt(cur, U.round2(v - due))) : 'اكتب المبلغ بعد التقريب أو الخصم') : s.x ? (v >= B.total(c) ? 'الباقي للعميل <b class="go">' + amt(cur, U.round2(v - B.total(c))) + '</b>' : '<span class="badt">ناقص ' + amt(cur, U.round2(B.total(c) - v)) + '</span>') : 'اكتب المبلغ المستلم من العميل') + '</p>' + P.keys(); },
    foot: (s) => btn(s.what === 'pay' ? 'اعتماد' : 'تم', 'sheet-yes', { cls: 'ink', ic: 'check' }),
    key: (q, x) => { if (q === 'Enter') { x.close(true); return; } x.s.x = P.typeKey(x.s.x, q); x.update(); }
  });
  h.value.then((ok) => { if (ok === true && h.s.what === 'pay') B.pay(h.s.x === '' || U.num(h.s.x) === due ? null : U.num(h.s.x)); redraw(); });
};
UI.on({ 'tt-what': (d) => { const h = topSheet(); h.s.what = d.v; h.s.x = ''; h.update(); } });
/* Baskets put aside while their owner fetches something else. */
const heldName = (x) => O.client(x.clientId)?.name || x.note || x.items[x.items.length - 1]?.name || 'فاتورة';
P.heldSheet = () => {
  const now = B.now().items.length; if (!B.held().length) { if (B.hold()) { page().s.pane = 'shelf'; redraw(); UI.toast('عُلّقت الفاتورة. استعدها من زر الساعة.', { good: true }); } return; }
  UI.sheet({ title: 'الفواتير المعلّقة', render: () => (now && B.now().items.length ? btn('تعليق الفاتورة الحالية', 'held-now', { cls: 'tint', ic: 'clock' }) : '') + (B.held().length ? list(B.held().map((x) => '<div class="row" data-k="' + x.id + '">' + ico('receipt', 's') + '<button type="button" class="tx" data-act="held-open" data-id="' + x.id + '"><b>' + esc(heldName(x)) + '</b><small>' + nItems(x.items.length) + '، ' + U.time(x.at) + '</small></button><span class="end"><b>' + pair(B.sum(x), { sep: ' ' }) + '</b>' + ib('trash', 'held-drop', 'حذف', { d: { id: x.id }, cls: 'mini' }) + '</span></div>')) : UI.empty('clock', 'لا توجد فواتير معلّقة')) });
};
UI.on({
  'held-now': () => { B.hold(); const pg = page(); if (pg.name === 'sell') pg.s.pane = 'shelf'; topSheet()?.close(); redraw(); UI.toast('عُلّقت الفاتورة', { good: true }); }, 'held-open': (d) => { B.resume(d.id); const pg = page(); if (pg.name === 'sell') pg.s.pane = 'cart'; topSheet()?.close(); redraw(); },
  'held-drop': (d) => { const back = B.dropHeld(d.id); topSheet()?.update(); UI.toast('حُذفت الفاتورة المعلّقة', { action: 'تراجع', run: () => { back(); redraw(); topSheet()?.update(); } }); }
});

/* ---- done ---- */
const next = () => { const pg = page(), drop = lifted(); if (pg?.name === 'sell') { pg.s.q = ''; pg.s.pane = D.scan.on ? 'cart' : 'shelf'; pg.s.n = 45; } redraw(); drop(); UI.focusScan?.(); };
async function rateFirst(r) { if (!r.needRate) { UI.toast(r.error, { bad: true }); return false; } return !!(await P.rateForm({ cur: r.needRate, text: 'سعر الدولار مطلوب لحساب المجموع.' })); }
const undoable = (r, text, bad) => UI.toast(text, { good: !bad, bad, action: 'تراجع', run: () => { const x = B.undo(r); if (!x.ok) { UI.toast(x.error, { bad: true }); return; } const pg = page(); if (pg.name === 'sell') pg.s.pane = 'cart'; redraw(); UI.toast('استُعيدت الفاتورة'); } });
async function finishCash() {
  document.activeElement?.blur?.(); let r = B.cash(); if (!r.ok && (await rateFirst(r))) r = B.cash(); if (!r.ok) { if (!r.needRate) D.native.haptic('bad'); redraw(); return; }
  UI.glow(r.sale.id); D.native.haptic('ok'); D.scan.ding('done'); next(); undoable(r, 'قُبض ' + U.moneyText(r.sale.cur, r.sale.amount) + (r.sale.person || r.sale.note ? '، ' + (r.sale.person || r.sale.note) : '')); UI.sold?.(r);
}
async function finishDebt(id) {
  const c = B.now(); if (!c.items.length) return; if (!id && !O.client(c.clientId)) { P.pick({ title: 'على حساب أي عميل؟', q: c.note, onPick: (x) => { if (U.fold(c.note) && U.fold(x.name).includes(U.fold(c.note))) B.note(''); finishDebt(x.id); } }); return; }
  const t = B.sum(c); for (const cur of U.CURS) if (t[cur] > 0 && !S.hasRate(cur) && !(await P.rateForm({ cur, text: 'سعر الصرف مطلوب لحساب السقف والتقارير.' }))) return;
  const how = await P.auth(S.data.settings.requireBiometricPurchase, 'تأكيد التسجيل'); if (!how) return;
  const r = B.debt(id, how); if (!r.ok) { UI.toast(r.error, { bad: true }); return; }
  for (const e of r.entries) UI.glow(e.id); UI.glow(r.client.id); D.native.haptic(r.over ? 'bad' : 'ok'); D.scan.ding('done'); next();
  undoable(r, U.CURS.filter((k) => r.total[k] > 0).map((k) => U.moneyText(k, r.total[k])).join(' و ') + ' على ' + r.client.name + (r.over ? '، وتجاوز سقف الدين' : ''), r.over); UI.sold?.(r);
}
Object.assign(B, { finishCash, finishDebt, unknown: P.unknownCode });

/* ---- the log of sales ---- */
const short = (a) => { const n = a.map((i) => i.name).filter((x) => x !== 'مبلغ'); return n.length ? n.slice(0, 2).join('، ') + (n.length > 2 ? ' و' + U.fmt(n.length - 2) + ' غيرها' : '') : 'بيع بمبلغ'; };
P.saleWords = short;
/* One sale, of any kind, as a line: who or what, how it was settled, and the amount. */
P.saleLine = (x, o) => {
  o = o || {}; const me = S.currentAccount()?.name, t = P.at(x.at), by = (n) => '<small>' + t + (S.linked() && n && n !== me ? '، ' + esc(n) : '') + '</small>', st = (dead, good, words) => (dead ? '<span class="tag bad">' + ic('wrong') + 'ملغاة</span>' : '<span class="tag ' + (good ? 'wait' : 'blue') + '">' + ic(good ? 'sell' : 'debt') + words + '</span>'), cls = (fresh, dead, id) => (fresh ? 'fresh' : '') + (dead ? ' gone' : '') + (o.sel === id ? ' sel' : '');
  if (x.k === 'cash' || x.k === 'sale') { const s = x.s, who = s.person || s.note; return row({ k: s.id, act: o.act || 'sale', d: { id: s.id }, cls: cls(UI.isFresh(s.id), s.void, s.id) + ' kin k-amber', t: U.words(who || short(s.items)), s: who ? U.words(short(s.items)) : nItems(s.items.length), md: st(s.void, true, 'مقبوض') + by(s.by), m: amt(s.cur, s.amount, s.void ? 'dimm' : '') }); }
  if (x.k === 'invoice') { const v = x.v, c = O.client(v.clientId), dead = v.status === 'void'; return row({ k: v.id, act: o.act || 'go', d: o.act ? { id: v.id } : { to: 'invoice', id: v.id }, cls: cls(S.data.entries.some((e) => e.invoiceId === v.id && UI.isFresh(e.id)), dead, v.id) + ' kin k-blue', t: esc(c?.name || 'عميل محذوف'), s: U.words(short(v.items)), md: st(dead, false, 'على الحساب') + by(v.createdBy), m: pair(P.thens(v.totals || O.totalsOf(v.items)), dead ? { cls: 'dimm' } : null) }); }
  const e = x.e, pay = e.type === 'payment'; return row({ k: e.id, act: 'entry', d: { id: e.id }, cls: cls(UI.isFresh(e.id), false, e.id) + ' kin k-' + (pay ? 'green' : 'blue'), t: esc(O.client(e.clientId)?.name || 'عميل محذوف'), s: pay ? 'دفعة من حسابه' : L.describe(e) === 'شراء' ? 'دين' : U.words(L.describe(e)), md: (P.opState(e) || (pay ? '<span class="tag good">' + ic('done') + 'دفعة</span>' : '<span class="tag blue">' + ic('debt') + 'على الحساب</span>')) + by(e.createdBy), m: P.then(e.originalCurrency, e.originalAmount, e.usdAmount, pay ? 'go' : '') });
};
/* Days with something sold, newest first; each is read only when the list reaches it. */
P.saleDays = () => [...new Set([...J.days(), ...D.periods.byDay().keys()])].sort().reverse(); const J = D.journal;
const off = (x) => !!(x.s?.void || x.v?.status === 'void'), KIND = { cash: (x) => x.k === 'cash' && !off(x), debt: (x) => x.k !== 'cash' && !off(x), void: off };
/* How many of each kind there are in the whole log. Counted once for every state of the book. */
let counted = null; P.saleCount = () => { if (counted?.rev === S.rev && counted.days === J.days().length) return counted; const c = { rev: S.rev, days: J.days().length, n: 0, cash: 0, debt: 0, off: 0 }; for (const k of P.saleDays()) for (const x of X.sold(k)) { c.n++; if (off(x)) c.off++; else if (x.k === 'cash') c.cash++; else c.debt++; } return (counted = c); };
P.saleMatch = (x, w) => { if (!w.length) return true; const s = x.s, v = x.v, e = x.e, h = U.fold([s?.person, s?.note, s && 'رقم ' + s.no, s?.by, v?.number, v?.note, v?.createdBy, e?.description, e?.createdBy, (v || e) && O.client((v || e).clientId)?.name, ...((s || v)?.items || []).map((i) => i.name + ' ' + (i.barcode || ''))].filter(Boolean).join(' ')) + ' ' + (s?.amount ?? e?.originalAmount ?? ''); return w.every((q) => h.includes(q)); };
/* Lines of the log, day by day, until n of them are found. */
P.saleLog = (s, n) => {
  const w = P.words(s.q || ''), out = []; let left = n; for (const k of P.saleDays()) { if (left <= 0) return { days: out, more: true }; if (s.from && k < s.from) break; const a = X.sold(k).filter((x) => (!s.kind || KIND[s.kind](x)) && P.saleMatch(x, w)); if (!a.length) continue; out.push([k, a.slice(0, left), a]); left -= a.length; } return { days: out, more: false };
};
P.dayTotal = (a) => { const t = L.blank(); for (const x of a) { if (x.off) continue; if (x.s) t[x.s.cur] = U.round2(t[x.s.cur] + x.s.amount); else if (x.v) { if (x.v.status !== 'void') for (const c of U.CURS) t[c] = U.round2(t[c] + U.num((x.v.totals || {})[c])); } else t[x.e.originalCurrency] = U.round2(t[x.e.originalCurrency] + U.num(x.e.originalAmount)); } return t; };
UI.view('sales', {
  tone: 'violet', state: () => ({ kind: '', q: '', n: 50 }),
  render(_p, s, pg) {
    const r = P.saleLog(s, s.n); pg.more = r.more ? () => { s.n += 60; UI.now(); } : null;
    const all = P.saleCount();
    return P.bar('سجل المبيعات', { end: ib('sell', 'sell', 'بيع جديد', { cls: 'ink' }) }) +
      P.sc('<div data-k="find">' + fld('q', { id: 'sales-q', ph: 'اسم أو ملاحظة أو صنف أو مبلغ', v: s.q, on: 'sales-q', clear: true, enter: 'search', srch: true }) + '</div>' +
        UI.seg('sales-kind', [['', 'الكل <b>' + U.fmt(all.n) + '</b>'], ['cash', 'مقبوض <b class="k-amber">' + U.fmt(all.cash) + '</b>'], ['debt', 'على الحساب <b class="k-blue">' + U.fmt(all.debt) + '</b>'], ['void', 'ملغاة <b class="k-red">' + U.fmt(all.off) + '</b>', !all.off]], s.kind, { label: 'نوع البيع' }) +
        (r.days.length ?
          r.days.map(([k, x, whole]) => '<div class="dayh" data-k="h' + k + '"><b>' + U.dayName(k) + '</b><span>' + pair(P.dayTotal(whole), { sep: ' و ' }) + '</span></div>' + UI.strips(x.map((y) => P.saleLine(y)), 'd' + k)).join('')
          : '<div class="card">' + (s.q || s.kind ? UI.empty('search', 'لا توجد عملية مطابقة') : UI.empty('receipt', 'لا توجد مبيعات بعد', 'كل بيع تسجله يظهر هنا، مقبوضًا كان أو على الحساب.', btn('بيع جديد', 'sell', { cls: 'ink', ic: 'sell' }))) + '</div>'));
  }
});
UI.input({ 'sales-q': (v) => { const s = page().s; s.q = v; s.n = 50; redraw(); } });
UI.on({ 'sales-kind': (d) => { const s = page().s; s.kind = d.v; s.n = 50; redraw(); const sc = UI.$('.sc', page().el); if (sc) sc.scrollTop = 0; }, sale: (d) => UI.go('sale', { id: d.id }) });

/* ---- one cash sale ---- */
P.itemLine = (i, cur) => row({ k: i.k || i.id + i.name, lead: '<span class="ico q num">' + U.qty(i.qty) + '</span>', t: U.words(i.name), s: i.qty === 1 ? (i.barcode ? '<bdi dir="ltr">' + esc(i.barcode) + '</bdi>' : '') : amt(i.cur || cur, i.price) + ' للقطعة', m: amt(i.cur || cur, U.num(i.price) * U.num(i.qty)) });
P.saleBody = (s) => { const sum = L.blank(); for (const i of s.items) sum[i.cur] = U.round2(sum[i.cur] + i.price * i.qty); const same = U.CURS.every((c) => c === s.cur ? sum[c] === s.amount : !sum[c]); return (s.void ? UI.note('bad', 'أُلغيت ' + P.when(s.void.at) + (s.void.by ? '، ' + esc(s.void.by) : '') + '. لا تدخل في الصندوق، وأُعيدت بضاعتها.') : '') +
  P.slip({ tone: 'green', t: esc(s.person || 'مقبوض'), s: P.when(s.at) + (s.by ? '، ' + esc(s.by) : ''), tag: 'رقم ' + U.fmt(s.no), items: s.items.map((i, n) => P.itemLine({ ...i, k: 'i' + n })), sum: amt(s.cur, s.amount), n: nItems(s.items.length), more: same ? '' : ['مجموع الأصناف', pair(sum, { sep: ' + ' })] }) +
  '<button type="button" class="fld noter" data-act="sale-note" data-id="' + s.id + '" data-k="note">' + ic('pencil') + '<span class="' + (s.note ? '' : 'ph') + '">' + (s.note ? esc(s.note) : 'إضافة ملاحظة أو اسم') + '</span></button>'; };
/* What was sold, as the slip that is given for it: on paper, in ink, its total on a double line. */
P.slip = (o) => '<section class="slip paper k-' + o.tone + '" data-k="slip"><div class="hh"><span class="tx"><b>' + o.t + '</b><small>' + o.s + '</small></span>' + (o.tag ? '<span class="tag">' + o.tag + '</span>' : '') + '</div>' + list(o.items, '', 'items') + '<div class="tl2"><span>' + (o.n || 'المجموع') + '</span><b>' + o.sum + '</b></div>' + (o.more ? '<p class="flag"><span>' + o.more[0] + '</span><b>' + o.more[1] + '</b></p>' : '') + '</section>';
P.saleFoot = (s) => '<div class="two">' + btn('إيصال للعميل', 'sale-slip', { cls: 'tint', ic: 'receipt', d: { id: s.id } }) + (s.void ? btn('ملغاة', '', { off: true }) : btn('إلغاء البيع', 'sale-void', { cls: 'badl', ic: 'undo', d: { id: s.id }, off: !S.can('deletePurchase') })) + '</div>';
UI.view('sale', {
  tone: 'green', foot: true,
  render(p) { const s = D.journal.find('sales', p.id); return s ? P.bar('تفاصيل البيع') + P.sc(P.saleBody(s)) + P.foot(P.saleFoot(s)) : P.bar('تفاصيل البيع') + P.sc(UI.empty('receipt', 'هذه العملية لم تعد موجودة')); }
});
/* The same slip in plain words, for WhatsApp. */
P.slipText = (v) => S.data.shop.name + '\n' + (v.debt ? 'على الحساب، ' : 'إيصال رقم ' + v.no + '، ') + U.dmy(v.at) + ' ' + U.time(v.at) + (v.who ? '\n' + v.who : '') + '\n\n' + v.items.map((i) => i.name + (i.qty === 1 ? '' : ' × ' + U.qty(i.qty)) + ': ' + U.moneyText(i.cur, U.round2(i.price * i.qty))).join('\n') + '\n\nالمجموع: ' + U.CURS.filter((c) => v.total[c] > 0).map((c) => U.moneyText(c, v.total[c])).join(' و ') + (S.data.shop.pdfFooter ? '\n' + S.data.shop.pdfFooter : '');
UI.on({
  'sale-note': (d) => { const s = D.journal.find('sales', d.id), h = UI.sheet({ title: 'ملاحظة أو اسم العميل', focus: 'input', state: { v: s.note }, render: (x) => '<form class="form" data-form="sale-note" id="snform">' + fld('note', { ic: 'pencil', ph: 'ملاحظة أو اسم العميل', v: x.v, max: 160 }) + '</form>', foot: () => btn('حفظ', '', { submit: true, form: 'snform', cls: 'ink', ic: 'check' }) }); h.id = d.id; },
  'sale-void': async (d) => { const s = D.journal.find('sales', d.id); if (!(await UI.confirm({ title: 'إلغاء هذا البيع؟', text: 'يُخصم ' + amt(s.cur, s.amount) + ' من الصندوق، وتُعاد الأصناف المعدودة إلى البضاعة. تبقى العملية في السجل كملغاة.', ok: 'إلغاء البيع', bad: true }))) return; const r = B.void(d.id); UI.now(); UI.toast(r.ok ? 'أُلغي البيع رقم ' + s.no : r.error, { good: r.ok, bad: !r.ok }); },
  'sale-slip': (d) => { const s = D.journal.find('sales', d.id); return s && D.exports.slipSheet(s); }
});
UI.form({ 'sale-note': (v) => { const h = topSheet(), r = B.rename(h.id, v.note); h.close(); UI.now(); UI.toast(r.ok ? 'حُفظت الملاحظة' : r.error, { good: r.ok, bad: !r.ok }); } });

/* On the sell button: what lies in the open basket, else how many invoices wait. */
UI.badges = () => { const n = B.now().items.length || B.held().length; return { sell: n ? U.fmt(n) : '' }; };
void sec;
})();
