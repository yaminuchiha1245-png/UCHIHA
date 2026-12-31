/* Daftar 2.2 — home, what asks for a look, customers, one customer's page. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, T = D.periods, esc = U.esc;
const { ic, ico, ib, btn, amt, pair, fld, sec } = UI, sech = P.sech;

/* ---- home ---- */
/* Customers to follow up: over their limit, or late in paying. */
const owes = (c) => L.owes(L.of(c.id).due), follow = (c) => { const f = L.flags(c); return f.over || f.late; };
function attention() { let over = 0, late = 0, n = 0, owe = 0; for (const c of S.data.clients) { if (!owes(c)) continue; owe++; const f = L.flags(c); if (f.over) over++; if (f.late) late++; if (f.over || f.late) n++; } return { over, late, n, owe }; }
P.attention = attention;
/* Everything that asks for a look, the most pressing first: [key, what it opens, its data, icon, tone, title, words, a short form]. */
const CLOUD = { busy: ['refresh', 'b'], wait: ['cloudUp', 'a'], off: ['cloudOff', 'a'], auth: ['lock', 'r'] };
P.alerts = () => {
  const w = attention(), v = D.sync.statusView(), low = D.goods.short(), a = [], held = S.data.deferred.length + D.sync.waitingPayments().length, need = S.data.shortages.filter((x) => x.status !== 'bought').length, age = D.native.rateAge?.() || 0;
  if (v.state !== 'ok' && v.state !== 'local' && v.state !== 'busy') a.push(['sync', 'menu-go', { to: 'sync' }, ...(CLOUD[v.state] || ['cloud', 'b']), v.title, v.sub, v.title]);
  if (w.over) a.push(['over', 'show-clients', { f: 'follow' }, 'alert', 'r', U.nClients(w.over) + ' فوق سقف الدين', 'راجعهم قبل تسجيل دين جديد عليهم', U.nClients(w.over) + ' فوق السقف']);
  if (w.late) a.push(['late', 'show-clients', { f: 'follow' }, 'clock', 'a', U.nClients(w.late) + ' تأخر سدادهم', 'مرّت مهلة السداد على أقدم دين عليهم', U.nClients(w.late) + ' تأخر سدادهم']);
  if (low.length) { const t = U.count(low.length, 'صنف واحد على وشك النفاد', 'صنفان على وشك النفاد', 'أصناف على وشك النفاد', 'صنفًا على وشك النفاد'); a.push(['low', 'goods-low', null, 'goods', 'a', t, low.slice(0, 3).map((x) => U.words(x.name)).join('، '), t]); }
  if (need) { const t = U.count(need, 'غرض واحد', 'غرضان', 'أغراض', 'غرضًا') + ' في قائمة النواقص'; a.push(['need', 'menu-go', { to: 'shortages' }, 'clip', 'r', t, 'المطلوب شراؤه للمحل', t]); }
  if (held) { const t = U.count(held, 'عملية مؤجلة واحدة', 'عمليتان مؤجلتان', 'عمليات مؤجلة', 'عملية مؤجلة'); a.push(['held', 'menu-go', { to: 'deferred' }, 'history', 'b', t, 'تنتظر التسجيل أو التأكيد', t]); }
  if (S.hasRate('SYP') && S.data.rates.manual !== true && age > 48) a.push(['rate', 'menu-go', { to: 'rates' }, 'exchange', 'c', 'سعر الدولار قديم', 'لم يتحدّث منذ أكثر من يومين', 'سعر الدولار قديم']);
  return a;
};
UI.alerts = P.alerts;
P.alertRow = ([k, act, d, i, tone, t, x]) => UI.row({ k, act, d, lead: ico(i, tone), t, s: x, end: ic('left', 'chev') });
UI.view('alerts', { tone: 'amber', pull: true, render: () => { const a = P.alerts(); return P.bar('التنبيهات') + P.sc(a.length ? UI.strips(a.map(P.alertRow), 'al') : '<div class="card">' + UI.empty('bell', 'لا توجد تنبيهات', 'العملاء المتأخرون، والأصناف التي قاربت النفاد، وما ينتظر منك شيئًا يظهر هنا.') + '</div>'); } });
/* The banners: what people owe, what came into the hand today, and what was written on people today. The finger moves from one to the next. */
const banner = (k, tone, i, name, b, em, label, act, d) => { const [big, l] = P.money(b); return P.banner({ k, tone, ic: i, name, big, l, em, label, act, d }); };
/* The sections, each on a cover of the shop's colour with its own icon in a ring. */
const SECT = ['sales', 'stats', 'deferred', 'shortages', 'paylog', 'rates', 'sync', 'backup', 'settings'], SHORT = { sales: 'المبيعات', sync: 'الشركاء', shortages: 'النواقص', paylog: 'الدفعات', settings: 'الإعدادات', backup: 'النسخ الاحتياطي' };
const section = (k) => { const [i, t, c] = D.places[k], w = D.waiting(k); return '<button type="button" class="sct" data-k="' + k + '" data-act="menu-go" data-to="' + k + '"><span class="cv k-' + c + '"><i>' + ic(i) + '</i>' + (w && k !== 'rates' ? '<em class="' + w[1] + '">' + w[0] + '</em>' : '') + '</span><b>' + (SHORT[k] || t) + '</b></button>'; };
/* The day as it happened: sales, amounts written on people, and payments. */
P.feed = (k) => { const a = D.box.sold(k); for (const e of T.byDay().get(k) || []) if (e.type === 'payment') a.push({ at: e.createdAt, k: 'pay', e }); return a.sort((x, y) => (x.at < y.at ? 1 : -1)); };
UI.view('home', {
  tone: 'blue', pull: true, state: () => ({ all: false, q: '' }),
  render(_p, s) {
    const v = D.sync.statusView(), w = attention(), k = U.today(), day = D.box.day(k), feed = P.feed(k), shown = s.all ? feed : feed.slice(0, 6), al = P.alerts().filter((x) => x[0] !== 'need' && x[0] !== 'held').slice(0, 2), q = String(s.q || '').trim(), words = P.words(q), c = S.hasRate('SYP') ? 'SYP' : S.hasRate('TRY') ? 'TRY' : '';
    const search = fld('q', { id: 'home-q', ic: 'search', ph: 'ابحث عن عميل أو صنف…', v: s.q, on: 'home-q', clear: true, enter: 'search', cls: 'big1' });
    if (words.length) {
      const who = S.data.clients.filter((x) => P.match(x, words)).sort(P.byName), what = D.goods.search(q);
      return P.sc(search + (who.length ? sech('العملاء', who.length) + P.clients(who.slice(0, 8), { k: 'hq1' }) : '') + (what.length ? sech('البضاعة', what.length) + UI.strips(what.slice(0, 8).map((x) => P.goodLine(x)), 'hq2') : '') + (who.length || what.length ? '' : '<div class="card">' + UI.empty('search', 'لا توجد نتيجة', 'جرّب جزءًا من الاسم، أو رقم الهاتف، أو الباركود.') + '</div>'));
    }
    return P.sc('<div class="bans" data-k="bans"><div class="banr">' +
          banner('due', '', 'ledger', 'ديون العملاء', L.totals(), v.first ? 'نجلب الدفتر' : w.owe ? U.nClients(w.owe) + ' عليهم دين' : 'لا يوجد دين على أحد', 'عرض العملاء', 'show-clients', { f: w.owe ? 'due' : '' }) +
          banner('in', 'green', 'cash', 'مقبوض اليوم', D.box.taken(day), day.ns + day.np ? U.nOps(day.ns + day.np) : 'لا شيء بعد', 'فتح الصندوق', 'menu-go', { to: 'cash' }) +
          banner('debt', 'violet', 'receipt', 'دين اليوم', day.debt, feed.length ? U.nOps(feed.length) + ' اليوم' : 'لا حركات اليوم', 'سجل المبيعات', 'menu-go', { to: 'sales' }) + '</div><div class="bdots"><i class="on"></i><i></i><i></i></div></div>' +
        (al.length ? '<button type="button" class="tick" data-k="tick" data-act="menu-go" data-to="alerts">' + al.map((x, i) => '<span>' + (i ? ic('spark') : '') + x[7] + '</span>').join('') + '</button>' : '') +
        search +
        '<div class="two rec2" data-k="rec">' + btn('تسجيل دين', 'record', { cls: 'ink', ic: 'debt', d: { kind: 'purchase' } }) + btn('تسجيل دفعة', 'record', { cls: 'go', ic: 'pay', d: { kind: 'payment' } }) + '</div>' +
        sech('الأقسام', SECT.length, '<button type="button" class="coin" data-act="menu-go" data-to="rates">' + (c ? '<span><bdi dir="ltr">1$</bdi> = ' + amt(c, S.rate(c)) + '</span>' : 'سعر الدولار') + ic('refresh') + '</button>') +
        '<div class="scts" data-k="scts">' + SECT.map(section).join('') + '</div>' +
        sec('حركات اليوم', feed.length > 6 && !s.all ? btn('عرض الكل', 'today-all', { cls: 'sm' }) : feed.length ? '<small>' + U.nOps(feed.length) + '</small>' : '') +
        (feed.length ? UI.strips(shown.map((x) => P.saleLine(x)), 'today') : v.first ? UI.skeleton(4) : '<div class="card">' + UI.empty('receipt', 'لا توجد حركات اليوم', 'أول بيع أو دين أو دفعة تسجلها اليوم تظهر هنا مباشرة.') + '</div>'));
  },
  after(pg) { const r = UI.$('.banr', pg.el); if (!r || r.dataset.on) return; r.dataset.on = '1'; r.addEventListener('scroll', () => { const n = Math.round(Math.abs(r.scrollLeft) / Math.max(1, r.clientWidth)); [...r.nextElementSibling.children].forEach((x, i) => x.classList.toggle('on', i === n)); }, { passive: true }); },
  back: (pg) => { if (pg.s.q) { pg.s.q = ''; UI.now(); return true; } return false; }
});
UI.input({ 'home-q': (v) => { const pg = UI.top(); pg.s.q = v; UI.now(); const sc = UI.$('.sc', pg.el); if (sc) sc.scrollTop = 0; } });
UI.on({ 'today-all': () => { UI.top().s.all = true; UI.now(); }, 'show-clients': (d) => UI.tab('clients', { s: { f: d.f || '', q: '', by: d.by || '' } }) });

/* ---- customers ---- */
const SORTS = [['pinned_name', 'المثبتون أولًا', 'ثم باقي العملاء حسب الاسم', 'pin'], ['name', 'الاسم', 'ترتيب أبجدي', 'أ'], ['last', 'آخر حركة', 'الأحدث أولًا', 'clock'], ['syp_desc', 'الأعلى دينًا', 'بالسوري', 'ل.س', 'sy'], ['syp_asc', 'الأقل دينًا', 'بالسوري', 'ل.س', 'sy'], ['usd_desc', 'الأعلى دينًا', 'بالدولار', '$'], ['usd_asc', 'الأقل دينًا', 'بالدولار', '$'], ['try_desc', 'الأعلى دينًا', 'بالتركي', '₺'], ['try_asc', 'الأقل دينًا', 'بالتركي', '₺'], ['newest', 'الأحدث إضافة', 'الجدد أولًا', 'userPlus'], ['oldest', 'الأقدم إضافة', 'القدامى أولًا', 'calendar']];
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
const FILTERS = { due: owes, follow, clear: (c) => !owes(c) };
/* The customers a search, a filter and an order leave, and the filter itself with its numbers. Both views use them. */
P.clientList = (s) => {
  const all = S.data.clients, w = P.words(s.q), f = s.f && FILTERS[s.f] ? s.f : '', a = sorted(all.filter((c) => (!f || FILTERS[f](c)) && (!w.length || P.match(c, w))), s.by || sortKey());
  /* Over the limit first, then whoever has waited longest. */
  if (f === 'follow') a.sort((x, y) => { const p = L.flags(x), q = L.flags(y); return (q.over ? 1 : 0) - (p.over ? 1 : 0) || q.days - p.days; }); return a;
};
P.clientFilter = (s) => { const n = { '': S.data.clients.length, due: 0, follow: 0, clear: 0 }; for (const c of S.data.clients) for (const x in FILTERS) if (FILTERS[x](c)) n[x]++; if (s.f && !n[s.f]) s.f = ''; return S.data.clients.length ? UI.seg('cl-filter', [['', 'الكل', ''], ['due', 'عليهم دين', 'red'], ['follow', 'للمتابعة', 'amber'], ['clear', 'بلا دين', 'green']].map(([f, t, c]) => [f, t + ' <b' + (c ? ' class="k-' + c + '"' : '') + '>' + U.fmt(n[f]) + '</b>', f && !n[f]]), s.f, { label: 'أي العملاء' }) : ''; };
UI.view('clients', {
  tone: 'blue',
  /* by: an order asked for from another page, until one is chosen here. */
  pull: true, state: () => ({ q: '', f: '', by: '' }),
  render(_p, s) {
    const all = S.data.clients, w = P.words(s.q), flt = P.clientFilter(s), a = P.clientList(s), owe = all.some(owes), card = (html) => '<div class="card">' + html + '</div>', sum = pair(L.totals(), { sep: '&nbsp;&nbsp;' });
    return P.bar('العملاء', { main: true, end: S.can('clients') ? btn('عميل جديد', 'client-new', { cls: 'ink sm', ic: 'userPlus' }) : '' }) +
      P.sc((all.length ? '<div class="tl" data-k="tools">' + fld('q', { id: 'cl-q', ph: 'ابحث بالاسم أو الهاتف', v: s.q, on: 'cl-q', clear: true, enter: 'search', srch: true }) + ib('sort', 'cl-sort', 'ترتيب العملاء', { cls: 'sort' }) + '</div>' + flt : '') +
        (!all.length && D.sync.first() ? UI.skeleton(8) : !all.length ? card(UI.empty('users', 'لا يوجد عملاء بعد', 'أضف أول عميل، وبعدها سجّل عليه الدين والدفعات.', btn('إضافة عميل', 'client-new', { cls: 'ink', ic: 'userPlus' })))
        : (w.length || s.f ? '<p class="hint" data-k="found">' + U.nClients(a.length) + (s.by ? '، الأعلى دينًا أولًا' : '') + '</p>' : owe ? P.sumline('إجمالي الديون', sum, 'tally') : '') +
          (a.length ? P.clients(a, { k: 'cl' }) : card(UI.empty('search', 'لا يوجد عميل بهذا الاسم', '', S.can('clients') ? btn('إضافة «' + esc(s.q.trim()) + '»', 'client-new', { cls: 'ink', ic: 'userPlus', d: { name: s.q.trim() } }) : '')))));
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
/* The statement: what happened and when, the amount, and the balance it left. */
const kindName = (e, x) => (x.fx ? 'تحويل إلى دولار' : x.parts ? 'فاتورة' : e.type === 'payment' ? 'دفعة' : e.type === 'opening' ? 'رصيد سابق' : 'دين');
P.kindTag = (e, x) => '<span class="tag ' + (x.fx || e.type === 'opening' ? '' : e.type === 'payment' ? 'good' : 'blue') + '">' + kindName(e, x) + '</span>';
P.ledState = (x) => { const e = x.e; return x.status === 'review' ? '<span class="tag bad">غير محتسبة</span>' : x.status === 'pending' ? '<span class="tag wait">بانتظار التأكيد</span>' : x.status === 'archive' ? '<span class="tag">أرشيف</span>' : e.syncError ? '<span class="tag bad">لم تُرفع</span>' : S.linked() && !e.cloudId && e.paymentStatusV195 !== 'rejected' ? '<span class="tag wait">تُرفع عند الاتصال</span>' : ''; };
function statement(rows, n) {
  const val = (q, fx) => (fx && q.cur === 'TRY' ? -1 : 1) * (q.amt === undefined ? U.num(q.e.originalAmount) : q.amt / 100);
  return UI.list(rows.slice(0, n).map((x) => {
    const e = x.e, pay = e.type === 'payment', parts = x.parts || [x], t = L.describe(e), plain = t === 'شراء' || t === 'دفعة', state = P.ledState(x), d = U.entryDate(e);
    const what = x.fx ? 'على ' + amt('TRY', e.rateUsdTry) : x.parts ? (x.invoice ? U.count(x.invoice.items.length, 'منتج واحد', 'منتجان', 'منتجات', 'منتجًا') : '') : plain || e.type === 'opening' ? '' : U.words(t);
    return UI.row({
      k: e.id, act: x.invoice || (x.parts && !x.fx) ? 'go' : 'entry', d: x.parts && !x.fx ? { to: 'invoice', id: e.invoiceId } : { id: e.id }, cls: 'lr' + (UI.isFresh(e.id) ? ' fresh' : '') + (x.status === 'ok' ? '' : ' off'),
      lead: ico(x.fx ? 'exchange' : pay ? 'pay' : x.parts ? 'receipt' : e.type === 'opening' ? 'ledger' : 'debt', x.fx ? 'c' : pay ? 'g' : e.type === 'opening' ? 'q' : 'b'), t: kindName(e, x) + (what ? '<small>، ' + what + '</small>' : ''), s: state + U.dayName(d) + '، ' + P.at(d),
      m: parts.map((q) => amt(q.cur, val(q, x.fx), pay && !x.fx ? 'go' : '')).join('') + (x.status === 'ok' ? '<span class="aft">الرصيد ' + parts.map((q) => amt(q.cur, q.after)).join(' ') + '</span>' : '')
    });
  }), 'led', 'led');
}
UI.view('client', {
  tone: 'blue',
  pull: true, foot: true, foldAt: 150, state: () => ({ q: '', find: false, n: 70 }),
  render(p, s, pg) {
    const c = O.client(p.id); if (!c) return P.bar('سجل العميل') + P.sc(UI.empty('users', 'هذا العميل لم يعد موجودًا'));
    const l = L.of(c.id), f = L.flags(c), w = P.words(s.q); let rows = ledgerLines(c); const total = rows.length;
    if (w.length) rows = rows.filter((x) => { const h = U.fold(L.describe(x.e) + ' ' + (x.fx ? 'تحويل' : x.e.type === 'payment' ? 'دفعة' : 'دين شراء') + ' ' + U.dmy(U.entryDate(x.e)) + ' ' + (x.e.createdBy || '') + ' ' + (x.invoice ? x.invoice.number + ' ' + x.invoice.items.map((i) => i.name + ' ' + i.barcode).join(' ') : '')) + ' ' + x.e.originalAmount; return w.every((q) => h.includes(q)); });
    pg.more = rows.length > s.n ? () => { s.n += 80; UI.now(); } : null; const has = owes(c), wait = D.sync.waitingPayments(c.id), id = { d: { id: c.id } };
    const place = c.area === 'outside' ? 'من خارج القرية' : 'من القرية';
    const act = (i, tone, a, t, off) => '<button type="button" class="ra" data-act="' + a + '" data-id="' + c.id + '"' + (off ? ' disabled' : '') + '>' + ico(i, tone) + '<span>' + t + '</span></button>';
    return '<header class="bar" data-k="bar"><h1 class="ttl"><span class="fa">سجل العميل</span><span class="fo">' + esc(c.name) + '<small>' + pair(l.due, { sep: '&nbsp;&nbsp;&nbsp;' }) + '</small></span></h1>' + ib('dots', 'client-more', 'المزيد', id) + '</header>' +
      P.sc('<section class="ident" data-k="hero">' + P.avatar(c, f, 'lg') + '<b class="nm">' + esc(c.name) + (c.pinned ? ic('pin', 'pin') : '') + '</b><span class="pills"><span class="pillc">' + (c.phone ? '<bdi dir="ltr">' + esc(c.phone) + '</bdi>' : place) + '</span>' + (has && f.over ? '<span class="tag bad">' + ic('alert') + 'فوق السقف</span>' : has && f.late ? '<span class="tag wait">' + ic('clock') + 'متأخر ' + U.nDays(f.days) + '</span>' : '') + '</span></section>' +
        P.balances(l.due) +
        '<div class="card acts4" data-k="acts">' + (c.phone ? act('phone', 'b', 'client-call', 'اتصال') + act('chat', 'g', 'client-chat', 'واتساب') : act('phone', 'b', 'client-edit', 'إضافة رقم', !S.can('clients'))) + act('file', 'r', 'client-pdf', 'كشف PDF', !total) + (l.due.TRY > 0 && S.storeOwner() ? act('exchange', 'c', 'client-fx', 'إلى دولار') : act('pencil', 'v', 'client-edit', 'تعديل', !S.can('clients'))) + '</div>' +
        (has && f.over ? UI.note('bad', 'عليه ' + amt('USD', f.usd) + ' والسقف ' + amt('USD', f.limit) + '.', '', 'lim') : '') +
        (wait.length || l.invalid.length ? '<div class="stackv" data-k="notes">' + wait.map((a) => UI.note('wait', 'دفعة ' + amt(a.currency, a.amount) + ' لم يؤكدها السيرفر بعد. تُحتسب تلقائيًا عند عودة الاتصال.', '<button type="button" data-act="pay-cancel" data-key2="' + esc(a.key) + '">إلغاء</button>')).join('') + (l.invalid.length ? UI.note('bad', U.count(l.invalid.length, 'دفعة واحدة غير محتسبة', 'دفعتان غير محتسبتين', 'دفعات غير محتسبة', 'دفعة غير محتسبة') + ' لأنها أكبر من الدين وقتها. راجعها في السجل.') : '') + '</div>' : '') +
        (total ? P.facts([['إجمالي الدين المسجل', pair(l.buy, { sep: '&nbsp;&nbsp;' })], ['إجمالي الدفعات', '<span class="go">' + (U.CURS.some((x) => l.paid[x]) ? pair(l.paid, { sep: '&nbsp;&nbsp;' }) : 'لا شيء') + '</span>']]) : '') +
        sec('كشف الحركات', (total ? '<small>' + U.nOps(total) + '</small>' : '') + (total > 8 ? ib(s.find ? 'x' : 'search', 'led-find', s.find ? 'إغلاق البحث' : 'بحث داخل السجل') : '')) +
        (s.find ? '<div data-k="find">' + fld('q', { id: 'led-q', ph: 'مبلغ أو تاريخ أو بيان', v: s.q, on: 'led-q', enter: 'search', srch: true }) + '</div>' : '') +
        (rows.length ? statement(rows, s.n) : '<div class="card">' + (total ? UI.empty('search', 'لا توجد حركة مطابقة') : UI.empty('receipt', 'لا توجد حركات بعد', 'سجّل أول دين من الزر في الأسفل.')) + '</div>')) +
      P.foot('<div class="two">' + btn('دين جديد', 'record', { cls: 'ink', ic: 'debt', d: { kind: 'purchase', id: c.id } }) + btn('دفعة', 'record', { cls: 'go', ic: 'pay', d: { kind: 'payment', id: c.id }, off: !has }) + '</div>');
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
