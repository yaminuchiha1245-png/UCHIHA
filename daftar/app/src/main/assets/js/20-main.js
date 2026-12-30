/* Daftar 2.1 — home, customers, one customer's page. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, T = D.periods, esc = U.esc;
const { ic, mk, ico, ib, btn, amt, pair, fld, list, sec } = UI;

/* ---- home ---- */
/* Customers to follow up: over their limit, or late in paying. */
const owes = (c) => L.owes(L.of(c.id).due), follow = (c) => { const f = L.flags(c); return f.over || f.late; };
function attention() { let over = 0, late = 0, n = 0, owe = 0; for (const c of S.data.clients) { if (!owes(c)) continue; owe++; const f = L.flags(c); if (f.over) over++; if (f.late) late++; if (f.over || f.late) n++; } return { over, late, n, owe }; }
/* The state of the shared book, as one line that opens its page. Shown only while there is something to know. */
const CLOUD = { busy: ['refresh', ''], wait: ['cloudUp', 'a'], off: ['cloudOff', 'a'], auth: ['lock', 'r'] };
function strip(v) { const [i, tone] = CLOUD[v.state] || ['cloud', 'g']; return '<button type="button" class="card strip ' + v.state + '" data-k="strip" data-act="menu-go" data-to="sync">' + ico(i, tone + ' s') + '<span class="tx"><b>' + v.title + '</b><small>' + v.sub + '</small></span>' + ic('left', 'chev') + '</button>'; }
/* A corner of the home page: a picture in its section's colour, its name, and how many things wait there. */
const corner = (to, i, t, tone, n) => '<button type="button" class="card qk k-' + tone + '" data-act="menu-go" data-to="' + to + '"><i>' + mk(i) + (n ? '<em>' + U.fmt(n) + '</em>' : '') + '</i><span>' + t + '</span></button>';
/* Today, in two halves: what was written on people and what came into the hand, each with the button that adds to it. */
const half = (tone, i, t, b, kind, label, to) => '<section class="card half k-' + tone + '" data-k="' + kind + '"><button type="button" class="hf" data-act="menu-go" data-to="' + to + '">' + ico(i, 's') + '<small>' + t + '</small><b>' + pair(b) + '</b></button>' + btn(label, 'record', { cls: 'ink', ic: 'plus', d: { kind } }) + '</section>';
/* The day as it happened: sales, amounts written on people, and payments. */
P.feed = (k) => { const a = D.box.sold(k); for (const e of T.byDay().get(k) || []) if (e.type === 'payment') a.push({ at: e.createdAt, k: 'pay', e }); return a.sort((x, y) => (x.at < y.at ? 1 : -1)); };
P.attention = attention;
UI.view('home', {
  tone: 'violet', pull: true, state: () => ({ all: false }),
  render(_p, s) {
    const v = D.sync.statusView(), w = attention(), k = U.today(), day = D.box.day(k), feed = P.feed(k), shown = s.all ? feed : feed.slice(0, 10), held = S.data.deferred.length + D.sync.waitingPayments().length, need = S.data.shortages.filter((x) => x.status !== 'bought').length, tot = L.totals(), low = D.goods.short(), ok = v.state === 'ok' || v.state === 'local';
    return P.bar(esc(S.data.shop.name), { main: true, sub: v.state === 'ok' ? P.dot() + 'متصل' : '', end: UI.pc ? '' : ib('laptop', 'desk-on', 'وضع اللابتوب', { mk: true, cls: 'tint k-cyan' }) }) +
      P.sc('<section class="card hero k-red" data-k="hero"><div class="hh">' + ico('users') + '<div class="tx"><b>ديون العملاء</b><small>' + (v.first ? 'نجلب الدفتر' : w.owe ? U.nClients(w.owe) + ' عليهم دين' : 'لا يوجد دين على أحد') + '</small></div>' + (w.owe ? btn('عرضهم', 'show-clients', { cls: 'sm', d: { f: 'due' } }) : '') + '</div>' + P.balances(tot, { cls: v.first ? 'soon' : '', name: 'رصيد تركي على ' + U.nClients(S.data.clients.filter((c) => L.of(c.id).due.TRY > 0).length), end: btn('عرضهم', 'show-clients', { cls: 'sm', d: { f: 'due', by: 'try_desc' } }) }) + '</section>' +
        (ok ? '' : strip(v)) +
        '<div class="two" data-k="day">' + half('blue', 'users', 'دين اليوم', day.debt, 'purchase', 'تسجيل دين', 'sales') + half('green', 'cash', 'مقبوض اليوم', D.box.taken(day), 'payment', 'تسجيل دفعة', 'cash') + '</div>' +
        '<div class="quick" data-k="quick">' + corner('sales', 'receipt', 'المبيعات', 'red') + corner('deferred', 'clock', 'المؤجل', 'violet', held) + corner('shortages', 'clip', 'النواقص', 'amber', need) + corner('stats', 'chart', 'التقارير', 'cyan') + '</div>' +
        (w.n ? '<button type="button" class="card strip" data-k="follow" data-act="show-clients" data-f="follow">' + ico('alert', (w.over ? 'r' : 'a') + ' s') + '<span class="tx"><b>' + U.nClients(w.n) + ' للمتابعة</b><small>' + [w.over ? '<span class="badt">' + U.fmt(w.over) + ' فوق السقف</span>' : '', w.late ? '<span class="waitt">' + U.fmt(w.late) + ' تأخر سدادهم</span>' : ''].filter(Boolean).join('، ') + '</small></span>' + ic('left', 'chev') + '</button>' : '') +
        (low.length ? '<button type="button" class="card strip" data-k="low" data-act="goods-low">' + ico('goods', 'a s') + '<span class="tx"><b>' + U.count(low.length, 'صنف واحد قارب يخلص', 'صنفان قاربا يخلصان', 'أصناف قاربت تخلص', 'صنفًا قارب يخلص') + '</b><small>' + low.slice(0, 3).map((p) => esc(p.name)).join('، ') + '</small></span>' + ic('left', 'chev') + '</button>' : '') +
        sec('حركات اليوم', feed.length ? '<small>' + U.nOps(feed.length) + '</small>' : '') +
        (feed.length ? list(shown.map((x) => P.saleLine(x)), '', 'today') + (feed.length > shown.length ? btn('عرض كل حركات اليوم، ' + U.fmt(feed.length), 'today-all') : '') : v.first ? UI.skeleton(4) : '<div class="card">' + UI.empty('receipt', 'لا توجد حركات اليوم', 'أول بيع أو دين أو دفعة تسجلها اليوم تظهر هنا مباشرة.') + '</div>'));
  }
});
UI.on({ 'today-all': () => { UI.top().s.all = true; UI.now(); }, 'show-clients': (d) => UI.tab('clients', { s: { f: d.f, q: '', by: d.by || '' } }) });

/* ---- customers ---- */
const SORTS = [['pinned_name', 'المثبتون أولًا', 'ثم باقي العملاء حسب الاسم', 'pin'], ['name', 'الاسم', 'ترتيب أبجدي', 'أ'], ['last', 'آخر حركة', 'الأحدث أولًا', 'clock'], ['syp_desc', 'الأعلى دينًا', 'بالسوري', 'ل.س', 'v'], ['syp_asc', 'الأقل دينًا', 'بالسوري', 'ل.س', 'v'], ['usd_desc', 'الأعلى دينًا', 'بالدولار', '$'], ['usd_asc', 'الأقل دينًا', 'بالدولار', '$'], ['try_desc', 'الأعلى دينًا', 'بالتركي', '₺', 'q'], ['try_asc', 'الأقل دينًا', 'بالتركي', '₺', 'q'], ['newest', 'الجدد أولًا', 'حسب الإضافة', 'userPlus'], ['oldest', 'القدامى أولًا', 'حسب الإضافة', 'calendar']];
/* The Turkish pair is offered while someone still owes in it. */
const sorts = () => { const t = L.totals().TRY > 0; return SORTS.filter((x) => t || !/^try/.test(x[0])); };
const OLD = { debt_desc: 'usd_desc', debt_asc: 'usd_asc', purchase_desc: 'usd_desc', purchase_asc: 'usd_asc' };
const sortKey = () => { const k = OLD[S.data.settings.clientSort] || S.data.settings.clientSort; return sorts().some((x) => x[0] === k) ? k : 'pinned_name'; };
function sorted(a, k) {
  const born = (c) => Date.parse(c.createdAt || 0) || 0, m = /^(syp|usd|try|all)_(asc|desc)$/.exec(k);
  if (m) { const cur = m[1].toUpperCase(), g = m[2] === 'desc' ? -1 : 1, v = new Map(a.map((c) => [c, cur === 'ALL' ? L.toUsd(L.of(c.id).due) : L.of(c.id).due[cur]])); return a.sort((x, y) => g * (v.get(x) - v.get(y)) || P.byName(x, y)); }
  if (k === 'last') return a.sort((x, y) => L.lastAt(y.id) - L.lastAt(x.id) || P.byName(x, y));
  if (k === 'newest') return a.sort((x, y) => born(y) - born(x)); if (k === 'oldest') return a.sort((x, y) => born(x) - born(y));
  return a.sort((x, y) => (k === 'pinned_name' ? (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0) : 0) || P.byName(x, y));
}
const FILTERS = { due: owes, follow };
/* The customers a search, a filter and an order leave, and the filter itself with its numbers. Both views use them. */
P.clientList = (s) => {
  const all = S.data.clients, w = P.words(s.q), f = s.f && FILTERS[s.f] ? s.f : '', a = sorted(all.filter((c) => (!f || FILTERS[f](c)) && (!w.length || P.match(c, w))), s.by || sortKey());
  /* Over the limit first, then whoever has waited longest. */
  if (f === 'follow') a.sort((x, y) => { const p = L.flags(x), q = L.flags(y); return (q.over ? 1 : 0) - (p.over ? 1 : 0) || q.days - p.days; }); return a;
};
P.clientFilter = (s) => { const n = { '': S.data.clients.length, due: 0, follow: 0 }; for (const c of S.data.clients) for (const x in FILTERS) if (FILTERS[x](c)) n[x]++; if (s.f && !n[s.f]) s.f = ''; return S.data.clients.length ? UI.seg('cl-filter', [['', 'الكل'], ['due', 'عليهم دين'], ['follow', 'للمتابعة']].map(([f, t]) => [f, t + ' <b>' + U.fmt(n[f]) + '</b>', f && !n[f]]), s.f, { label: 'أي العملاء' }) : ''; };
UI.view('clients', {
  tone: 'blue',
  /* by: an order asked for from another page, until one is chosen here. */
  pull: true, state: () => ({ q: '', f: '', by: '' }),
  render(_p, s) {
    const all = S.data.clients, w = P.words(s.q), flt = P.clientFilter(s), a = P.clientList(s), card = (html) => '<div class="card">' + html + '</div>';
    return P.bar('العملاء', { main: true, sub: D.sync.first() ? 'نجلب دفتر المتجر' : w.length ? U.nClients(a.length) + ' من ' + U.fmt(all.length) : s.by ? 'من الأعلى دينًا' + (s.by === 'try_desc' ? ' بالتركي' : '') : '', end: S.can('clients') ? btn('عميل جديد', 'client-new', { cls: 'ink sm', ic: 'userPlus' }) : '' }) +
      '<div class="tools" data-k="tools"><div class="tl">' + fld('q', { id: 'cl-q', ic: 'search', ph: 'ابحث بالاسم أو الهاتف', v: s.q, on: 'cl-q', clear: true, enter: 'search' }) + btn('ترتيب', 'cl-sort', { ic: 'sort', cls: 'sort' }) + '</div>' + flt + '</div>' +
      P.sc(!all.length && D.sync.first() ? UI.skeleton(8) : !all.length ? card(UI.empty('users', 'لا يوجد عملاء بعد', 'أضف أول عميل، وبعدها سجّل عليه الدين والدفعات.', btn('إضافة عميل', 'client-new', { cls: 'ink', ic: 'userPlus' })))
        : !a.length ? card(UI.empty('search', 'لا يوجد عميل بهذا الاسم', '', S.can('clients') ? btn('إضافة «' + esc(s.q.trim()) + '»', 'client-new', { cls: 'ink', ic: 'userPlus', d: { name: s.q.trim() } }) : '')) : P.clients(a, { k: 'cl' }), 'tight');
  }
});
UI.input({ 'cl-q': (v) => { const pg = UI.top(); pg.s.q = v; UI.now(); const sc = UI.$('.sc', pg.el); if (sc) sc.scrollTop = 0; } });
UI.on({
  'cl-filter': (d) => { const pg = UI.top(); pg.s.f = d.v; pg.s.by = ''; UI.now(); UI.$('.sc', pg.el).scrollTop = 0; },
  'cl-sort': async () => { const v = await UI.choose({ title: 'ترتيب العملاء', sub: 'اختر الطريقة المناسبة لعرض القائمة', duo: true, cur: UI.top().s.by || sortKey(), list: sorts().map(([k, t, x, i, box]) => ({ v: k, t, s: x, ic: i, box })) }); if (!v) return; UI.top().s.by = ''; S.data.settings.clientSort = v; S.touch(); UI.now(); const sc = UI.$('.sc', UI.top().el); if (sc) sc.scrollTop = 0; },
  'client-new': (d) => P.clientForm({ name: d.name, then: (c) => { UI.glow(c.id); UI.toast('أُضيف ' + c.name, { good: true }); UI.go('client', { id: c.id }); } })
});

/* ---- one customer ---- */
/* Ledger lines newest first; the halves of an invoice, and of a conversion, become one line. */
function ledgerLines(c) {
  const out = [], inv = new Map();
  for (const x of L.of(c.id).lines) {
    if (x.e.invoiceId) { let g = inv.get(x.e.invoiceId); if (!g) { g = { e: x.e, status: 'ok', invoice: O.invoice(x.e.invoiceId), parts: [] }; inv.set(x.e.invoiceId, g); out.push(g); } g.parts.push(x); continue; }
    if (L.isFx(x.e) && x.status === 'ok') { const k = L.fxKey(x.e); let g = inv.get(k); if (!g) { g = { e: x.e, status: 'ok', fx: true, parts: [] }; inv.set(k, g); out.push(g); } g.parts.push(x); g.parts.sort((a, b) => (a.cur === 'TRY' ? 0 : 1) - (b.cur === 'TRY' ? 0 : 1)); continue; }
    out.push(x);
  }
  return out.reverse();
}
P.ledgerLines = ledgerLines;
/* The statement: date, what happened, the amount, and the balance it left. */
const kindTag = P.kindTag = (e, x) => '<span class="kind' + (x.fx ? ' q' : e.type === 'payment' ? ' g' : e.type === 'opening' ? ' q' : '') + '">' + (x.fx ? 'تحويل' : x.parts ? 'فاتورة' : e.type === 'payment' ? 'دفعة' : e.type === 'opening' ? 'رصيد سابق' : 'دين') + '</span>';
function statement(rows, n) {
  const val = (q, fx) => (fx && q.cur === 'TRY' ? -1 : 1) * (q.amt === undefined ? U.num(q.e.originalAmount) : q.amt / 100), paid = [], left = []; for (const x of rows) for (const q of x.parts || [x]) { paid.push([q.cur, val(q, x.fx)]); if (q.status === 'ok') left.push([q.cur, q.after]); }
  const A = P.col(paid), B = P.col(left, 8.3);
  return P.table({
    k: 'led', cls: 'led', words: 66, cols: [{ t: 'التاريخ', px: 44 }, { t: 'العملية' }, { t: 'المبلغ', col: A }, { t: 'الرصيد بعدها', col: B }],
    rows: rows.slice(0, n).map((x) => {
      const e = x.e, pay = e.type === 'payment', parts = x.parts || [x], t = L.describe(e), plain = t === 'شراء' || t === 'دفعة';
      const state = x.status === 'review' ? '<span class="badt">غير محتسبة</span>' : x.status === 'pending' ? '<span class="waitt">بانتظار التأكيد</span>' : x.status === 'archive' ? 'أرشيف' : e.syncError ? '<span class="badt">لم تُرفع</span>' : S.linked() && !e.cloudId && e.paymentStatusV195 !== 'rejected' ? '<span class="waitt">تُرفع عند الاتصال</span>' : '';
      const what = state || (x.fx ? 'على ' + amt('TRY', e.rateUsdTry) : x.parts ? (x.invoice ? U.count(x.invoice.items.length, 'منتج واحد', 'منتجان', 'منتجات', 'منتجًا') : '') : plain || e.type === 'opening' ? '' : esc(t));
      return P.tr({ k: e.id, act: x.invoice || (x.parts && !x.fx) ? 'go' : 'entry', d: x.parts && !x.fx ? { to: 'invoice', id: e.invoiceId } : { id: e.id }, cls: (UI.isFresh(e.id) ? 'fresh' : '') + (x.status === 'ok' ? '' : ' off'), cells: [P.date(U.entryDate(e)), '<span class="tx">' + kindTag(e, x) + (what ? '<small' + (x.fx ? ' class="w"' : '') + '>' + what + '</small>' : '') + '</span>', P.n(parts.map((q) => A.put(q.cur, val(q, x.fx), pay && !x.fx ? 'go' : '')).join('')), P.n(x.status === 'ok' ? parts.map((q) => B.put(q.cur, q.after)).join('') : '<span class="no">—</span>')] });
    })
  });
}
UI.view('client', {
  tone: 'blue',
  pull: true, foot: true, foldAt: 84, state: () => ({ q: '', find: false, n: 70 }),
  render(p, s, pg) {
    const c = O.client(p.id); if (!c) return P.bar('سجل العميل') + P.sc(UI.empty('users', 'هذا العميل لم يعد موجودًا'));
    const l = L.of(c.id), f = L.flags(c), w = P.words(s.q); let rows = ledgerLines(c); const total = rows.length;
    if (w.length) rows = rows.filter((x) => { const h = U.fold(L.describe(x.e) + ' ' + (x.fx ? 'تحويل' : x.e.type === 'payment' ? 'دفعة' : 'دين شراء') + ' ' + U.dmy(U.entryDate(x.e)) + ' ' + (x.e.createdBy || '') + ' ' + (x.invoice ? x.invoice.number + ' ' + x.invoice.items.map((i) => i.name + ' ' + i.barcode).join(' ') : '')) + ' ' + x.e.originalAmount; return w.every((q) => h.includes(q)); });
    pg.more = rows.length > s.n ? () => { s.n += 80; UI.now(); } : null; const has = owes(c), wait = D.sync.waitingPayments(c.id), id = { d: { id: c.id } };
    const place = c.area === 'outside' ? 'من خارج القرية' : 'من القرية';
    return '<header class="bar" data-k="bar">' + ib('arrowR', 'back', 'رجوع') + '<h1 class="ttl"><span class="fa">سجل العميل</span><span class="fo">' + esc(c.name) + '<small>' + pair(l.due, { sep: '&nbsp;&nbsp;&nbsp;' }) + '</small></span></h1>' + ib('file', 'client-pdf', 'كشف PDF', { ...id, off: !total }) + ib('dots', 'client-more', 'المزيد', id) + '</header>' +
      P.sc('<section class="card hero" data-k="hero"><div class="hh">' + P.avatar(c, f, 'lg') + '<div class="tx"><b class="nm">' + esc(c.name) + '</b><small>' + (c.phone ? '<bdi dir="ltr">' + esc(c.phone) + '</bdi>' : place) + '</small></div>' +
        (c.phone ? '<div class="calls">' + ib('phone', 'client-call', 'اتصال', id) + ib('chat', 'client-chat', 'واتساب', id) + '</div>' : S.can('clients') ? btn('إضافة رقم', 'client-edit', { ...id, cls: 'sm', ic: 'phone' }) : '') + '</div>' + P.balances(l.due, { name: 'رصيد تركي', end: S.storeOwner() ? btn('تحويل إلى دولار', 'client-fx', { ...id, cls: 'sm', ic: 'exchange' }) : '' }) +
        (has && (f.over || f.late) ? '<p class="flag">' + (f.over ? '<span class="tag bad">فوق السقف</span><span>عليه ' + amt('USD', f.usd) + ' والسقف ' + amt('USD', f.limit) + '</span>' : '<span class="tag wait">متأخر ' + U.nDays(f.days) + '</span><span>أقدم دين لم يُسدد</span>') + '</p>' : '') + '</section>' +
        P.sums([['إجمالي الدين المسجل', l.buy], ['إجمالي الدفعات', l.paid, 'go']], { k: 'tot' }) +
        (wait.length || l.invalid.length ? '<div class="stackv" data-k="notes">' + wait.map((a) => UI.note('wait', 'دفعة ' + amt(a.currency, a.amount) + ' لم يؤكدها السيرفر بعد. تُحتسب تلقائيًا عند عودة الاتصال.', '<button type="button" data-act="pay-cancel" data-key2="' + esc(a.key) + '">إلغاء</button>')).join('') + (l.invalid.length ? UI.note('bad', U.count(l.invalid.length, 'دفعة واحدة غير محتسبة', 'دفعتان غير محتسبتين', 'دفعات غير محتسبة', 'دفعة غير محتسبة') + ' لأنها أكبر من الدين وقتها. راجعها في السجل.') : '') + '</div>' : '') +
        sec('كشف الحركات', (total ? '<small>' + U.nOps(total) + '</small>' : '') + (total > 8 ? ib(s.find ? 'x' : 'search', 'led-find', s.find ? 'إغلاق البحث' : 'بحث داخل السجل') : '')) +
        (s.find ? '<div data-k="find">' + fld('q', { id: 'led-q', ic: 'search', ph: 'مبلغ أو تاريخ أو بيان', v: s.q, on: 'led-q', enter: 'search' }) + '</div>' : '') +
        (rows.length ? statement(rows, s.n) : '<div class="card">' + (total ? UI.empty('search', 'لا توجد حركة مطابقة') : UI.empty('receipt', 'لا توجد حركات بعد', 'سجّل أول دين من الزر بالأسفل.')) + '</div>')) +
      P.foot('<div class="two">' + btn('دين جديد', 'record', { cls: 'ink', ic: 'plus', d: { kind: 'purchase', id: c.id } }) + btn('دفعة', 'record', { cls: 'go', ic: 'cash', d: { kind: 'payment', id: c.id }, off: !has }) + '</div>');
  }
});
UI.input({ 'led-q': (v) => { const pg = UI.top(); pg.s.q = v; pg.s.n = 70; UI.now(); } });
UI.on({
  'led-find': () => { const pg = UI.top(); pg.s.find = !pg.s.find; pg.s.q = ''; pg.s.n = 70; UI.now(); if (pg.s.find) UI.$('#led-q', pg.el)?.focus(); },
  'client-edit': (d) => P.clientForm({ id: d.id }),
  'client-pdf': (d) => D.exports.statement(d.id), 'client-fx': (d) => P.fx(d.id),
  'client-call': (d) => D.native.dial(O.client(d.id).phone),
  'client-chat': (d) => { const c = O.client(d.id); D.native.whatsapp(c.whatsappNumber || c.phone, O.balanceMessage(c)); },
  'pay-cancel': async (d) => { if (!(await UI.confirm({ title: 'إلغاء هذه الدفعة؟', text: 'نتأكد أولًا من السيرفر أنها لم تُسجّل.', ok: 'إلغاء الدفعة', bad: true }))) return; const r = await D.sync.cancelPayment(d.key2); UI.toast(r.ok ? 'أُلغيت الدفعة' : r.error, { good: r.ok, bad: !r.ok }); UI.now(); },
  'client-more': async (d) => {
    const c = O.client(d.id), rows = L.rows(c.id).length;
    const top = P.facts([['الهاتف', c.phone ? '<bdi dir="ltr">' + esc(c.phone) + '</bdi>' : ''], ['العنوان', esc(c.address || '') || (c.area === 'outside' ? 'من خارج القرية' : 'من القرية')], ['سقف الدين', U.num(c.debtLimit) > 0 ? amt('USD', c.debtLimit) : 'بدون سقف'], ['مهلة السداد', U.nDays(U.num(c.maxDays) || 30)]]);
    const v = await UI.choose({ title: esc(c.name), top, list: [{ v: 'edit', t: 'تعديل البيانات', ic: 'pencil' }, { v: 'pin', t: c.pinned ? 'إلغاء التثبيت' : 'تثبيت أعلى القائمة', ic: 'pin' }, { v: 'share', t: 'إرسال الرصيد للعميل', ic: 'share' }, rows ? { v: 'csv', t: 'تصدير جدول CSV', ic: 'sheet' } : null, !rows && S.can('deleteCustomer') ? { v: 'del', t: 'حذف العميل', tone: 'badt', ic: 'trash' } : null].filter(Boolean) });
    if (v === 'edit') P.clientForm({ id: c.id }); else if (v === 'pin') { const r = O.editClient(c.id, { ...c, pinned: !c.pinned }); UI.toast(r.ok ? (c.pinned ? 'ثُبّت ' : 'أُلغي تثبيت ') + c.name : r.error, { good: r.ok, bad: !r.ok }); UI.now(); }
    else if (v === 'csv') D.exports.csv(c.id); else if (v === 'share') D.native.share('رصيد ' + c.name, O.balanceMessage(c));
    else if (v === 'del' && (await UI.confirm({ title: 'حذف ' + esc(c.name) + '؟', text: 'ليس له حركات مسجلة، وسيُحذف من كل الأجهزة.', ok: 'حذف', bad: true }))) { const r = O.deleteClient(c.id); if (r.ok) { UI.back2(); UI.toast('حُذف ' + c.name); } else UI.toast(r.error, { bad: true }); }
  }
});
})();
