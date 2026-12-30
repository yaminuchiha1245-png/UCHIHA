/* Daftar 2.1 — the rest of the laptop view: payments, missing goods, what waits, the log, receiving goods, and the company's codes. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, G = D.goods, I = D.intake, SV = D.service, esc = U.esc;
const { pic, art, ib, btn, amt, pair, fld } = UI, { set, head, panel, none, bare } = D.desk;
const day = (d) => (U.daysBetween(d, new Date()) < 2 ? U.dayName(d) : '<bdi dir="ltr">' + U.dmy(d) + '</bdi>');
/* A search box alone over a wide table; what is written stays with the page. */
const find = (s, ph, more) => '<div class="tline one" data-k="tools">' + fld('wq', { id: 'w-q', ic: 'search', ph, v: s.q || '', on: 'w-q', clear: true, enter: 'search' }) + (more || '') + '</div>';
UI.input({ 'w-q': (v) => { const s = UI.top().s; s.q = v; s.n = 60; UI.now(); } });
const hit = (w, text) => { const h = U.fold(text); return w.every((x) => h.includes(x)); };

/* ---- payments: every one in a table, and who paid most beside it ---- */
set('paylog', (_p, s, pg) => {
  const r = P.payments(s.tab), w = P.words(s.q || ''), n = s.n || 60, rows = w.length ? r.a.filter((e) => hit(w, (O.client(e.clientId)?.name || '') + ' ' + (e.createdBy || '') + ' ' + e.originalAmount)) : r.a, total = r.sum(rows), all = r.sum(r.a), by = new Map(); pg.mores = { pl: rows.length > n ? () => { s.n = n + 80; UI.now(); } : null };
  for (const e of r.a) if (r.good.has(e)) by.set(e.clientId, (by.get(e.clientId) || 0) + L.toUsd({ ...L.blank(), [e.originalCurrency]: U.num(e.originalAmount) })); const most = [...by].sort((a, b) => b[1] - a[1]).slice(0, 8), tight = UI.w < 1256 && !UI.xs, nPay = (k) => U.count(k, 'دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة');
  return head('سجل الدفعات', btn('تسجيل دفعة', 'record', { cls: 'go sm', ic: 'wallet', d: { kind: 'payment' } })) + find(s, 'اسم العميل أو المبلغ', UI.seg('pl-tab', [['recent', 'آخر 30 يومًا'], ['archive', 'الأرشيف']], s.tab, { label: 'الفترة' })) +
    '<div class="split r" data-k="split">' + P.wide({ k: 'pl', more: 'pl', cols: [['اليوم', tight ? '84px' : '92px'], ['الوقت', tight ? '62px' : '72px'], ['العميل', 'minmax(100px,1.4fr)'], ['الحالة', tight ? '88px' : '104px'], !tight && ['سجّلها', 'minmax(64px,.6fr)'], ['المبلغ', tight ? '96px' : '112px', 'n']], none: none('wallet', r.a.length ? 'لا توجد دفعة مطابقة' : s.tab === 'recent' ? 'لا دفعات في آخر 30 يومًا' : 'الأرشيف فارغ. تنتقل الدفعة إليه بعد 30 يومًا.'),
      rows: rows.slice(0, n).map((e) => ({ k: e.id, act: 'entry', d: { id: e.id }, cls: (UI.isFresh(e.id) ? 'fresh ' : '') + (r.good.has(e) ? '' : 'off'), cells: [day(U.entryDate(e)), U.time(U.entryDate(e)), '<b>' + esc(O.client(e.clientId)?.name || 'عميل محذوف') + '</b>', P.opState(e) || '<span class="tag good">محتسبة</span>', esc(e.createdBy || ''), amt(e.originalCurrency, e.originalAmount, r.good.has(e) ? 'go' : 'dimm')] })),
      foot: rows.length ? '<span>' + nPay(rows.length) + '</span><span>المجموع <b class="go">' + pair(total, { sep: ' و ' }) + '</b></span>' : '' }) +
    '<section class="rside sc" data-k="r">' + P.hero({ k: 'sum', pic: 'wallet', t: s.tab === 'recent' ? 'دفعات آخر 30 يومًا' : 'دفعات أقدم من شهر', s: r.a.length ? nPay(r.a.length) : 'لا دفعات', body: P.balances(all) }) +
      (most.length ? panel('أكثر من دفع', '<div class="tgs">' + most.map(([id, v]) => '<button type="button" class="tg k-green" data-k="' + esc(id) + '" data-act="go" data-to="client" data-id="' + esc(id) + '"><span class="tx"><b>' + esc(O.client(id)?.name || 'عميل محذوف') + '</b></span><span class="mn">' + P.inOne(v) + '</span><i style="--w:' + Math.max(3, Math.round(v / most[0][1] * 100)) + '%"></i></button>').join('') + '</div>', { k: 'most' }) : '') + '</section></div>';
});

/* ---- missing goods: from missing, to ordered, to bought, one column for each ---- */
const STEP = { needed: ['ordered', 'طلبته', 'k-blue'], ordered: ['bought', 'وصل', 'k-green'] };
set('shortages', (_p, s) => {
  const a = S.data.shortages, by = (k) => a.filter((x) => x.status === k), open = a.filter((x) => x.status !== 'bought').length, col = (k, tone, i, t, nil, o) => { const r = by(k), m = STEP[k]; return '<section class="card pan stepc k-' + tone + '" data-k="' + k + '"><header class="ph">' + pic(i, '', 'xs') + '<h2>' + t + ' <small>' + U.fmt(r.length) + '</small></h2>' + (o?.end && r.length ? o.end : '') + '</header>' + (o?.top || '') + '<div class="sc" data-k="sc' + k + '">' + (r.length ? r.map((x) => P.shortLine(x, m ? btn(m[1], 'sh-move', { cls: 'tint sm ' + m[2], d: { id: x.id, v: m[0] } }) : '')).join('') : none(i === 'goods' ? 'box' : i, nil)) + '</div></section>'; };
  return head('نواقص المحل', a.length ? btn('مشاركة القائمة', 'sh-share', { cls: 'sm', ic: 'share' }) + btn('تصدير PDF', 'sh-pdf', { cls: 'sm', ic: 'file' }) : '', open ? U.count(open, 'صنف واحد بحاجة للمتابعة', 'صنفان بحاجة للمتابعة', 'أصناف بحاجة للمتابعة', 'صنفًا بحاجة للمتابعة') : 'كل شيء متوفر') +
    '<div class="board" data-k="board">' + col('needed', 'amber', 'clip', 'ناقص', 'اكتب اسم البضاعة فوق أول ما تلاحظ أنها نقصت', { top: P.shortForm(s) }) + col('ordered', 'blue', 'truck', 'تم الطلب', 'لا شيء بالطريق') + col('bought', 'green', 'goods', 'تم الشراء', 'لم يُشترَ شيء بعد', { end: '<button type="button" class="lnk" data-act="sh-clear">مسحها</button>' }) + '</div>';
});

/* ---- what waits to be written properly ---- */
set('deferred', (_p, s) => {
  const a = S.data.deferred, w = D.sync.waitingPayments(), x = a.find((q) => q.id === s.sel), tight = UI.w < 1256;
  return head('المؤجل', btn('إضافة', 'deferred-new', { cls: 'ink sm', ic: 'plus' }), 'محفوظ لتسجّله لاحقًا، ولا يدخل في الحسابات قبل اعتماده') +
    (a.length || w.length ? '<div class="split r top" data-k="split">' + P.wide({ k: 'df', cols: [['النوع', '84px'], ['العميل', 'minmax(110px,1fr)'], ['البيان', 'minmax(110px,1.5fr)'], ['حُفظ', '92px'], !tight && ['سجّله', '92px'], ['المبلغ', '104px', 'n']], rows: [
      ...w.map((q) => ({ k: q.key, cells: ['<span class="tag wait">بانتظار الاتصال</span>', '<b>' + esc(O.client(q.clientId)?.name || '') + '</b>', 'دفعة تُخصم تلقائيًا، لا تسجّلها مرة ثانية', day(new Date(q.startedAt)), '', amt(q.currency, q.amount)] })),
      ...a.map((q) => { const who = O.client(q.clientId)?.name || q.clientName; return { k: q.id, act: 'deferred-open', d: { id: q.id }, cls: (x === q ? 'sel ' : '') + (UI.isFresh(q.id) ? 'fresh' : ''), cells: ['<span class="tag ' + (q.type === 'payment' ? 'good' : q.type === 'note' ? 'tint' : 'blue') + '">' + P.deferredKind(q)[0] + '</span>', who ? '<b>' + esc(who) + '</b>' : '<i class="no">بدون عميل</i>', esc(q.note || ''), day(U.toDate(q.createdAt)), esc(q.createdBy || ''), q.amount ? amt(q.currency, U.num(q.amount)) : ''] }; })] }) +
      '<section class="rside sc' + (x ? ' open' : '') + '" data-k="r">' + D.desk.shut + (x ? '<div class="card pad stackv" data-k="' + x.id + '">' + P.deferredBody(x) + '<div class="two">' + (x.type === 'note' ? '' : btn('اعتماد', 'deferred-do', { cls: 'ink', ic: 'check', d: { id: x.id, v: 'go' } })) + btn('حذف', 'deferred-do', { cls: 'badl', ic: 'trash', d: { id: x.id, v: 'del' } }) + '</div></div>' : '<div class="card nilc">' + none('clock', 'اضغط على سطر لتعتمده أو تحذفه') + '</div>') + '</section></div>' : bare(UI.empty('clock', 'لا يوجد شيء مؤجل', 'وقت الزحمة احفظ المبلغ هنا بسرعة، وسجّله على العميل عندما تفرغ.', btn('إضافة مؤجل', 'deferred-new', { cls: 'ink', ic: 'plus' }))));
});

/* ---- the log of everything done on this device ---- */
set('audit', (_p, s, pg) => {
  const w = P.words(s.q || ''), all = S.data.audit, a = w.length ? all.filter((x) => hit(w, [x.action, x.details, x.by].join(' '))) : all, n = s.n || 60; pg.mores = { log: a.length > n ? () => { s.n = n + 80; UI.now(); } : null };
  return P.bar('سجل النشاط', { sub: 'آخر 500 عملية على هذا الجهاز' }) + find(s, 'ابحث في العمليات') +
    '<div class="full1" data-k="full">' + P.wide({ k: 'log', more: 'log', cols: [['اليوم', '100px'], ['الوقت', '76px'], ['العملية', 'minmax(190px,1fr)'], ['التفاصيل', 'minmax(200px,2fr)'], ['من', '120px']], none: none('history', all.length ? 'لا توجد عملية مطابقة' : 'لا يوجد نشاط مسجل بعد'), rows: a.slice(0, n).map((x) => ({ k: x.id, cells: [day(U.toDate(x.at)), U.time(x.at), '<span class="deed">' + pic(P.deed(x.action), '', 'xs') + '<b>' + esc(x.action) + '</b></span>', esc(x.details || ''), esc(x.by || '')] })) }) + '</div>';
});

/* ---- goods coming in: the shelf on one side, what arrived on the other ---- */
set('intake', (_p, s, pg) => {
  const a = I.items, t = I.total(), has = U.CURS.some((c) => t[c] > 0), n = a.reduce((x, i) => x + i.qty, 0), cam = D.scan.on, q = String(s.q || '').trim(), low = G.short(), at = s.cat === undefined ? (low.length ? 'low' : '*') : s.cat, goods = q ? G.search(q) : at === 'low' ? low : at === '*' ? G.all() : G.all().filter((p) => p.cat === at), have = new Map(a.map((i) => [i.id, i.qty])), m = s.n || 60; pg.mores = { tiles: goods.length > m ? () => { s.n = m + 60; UI.now(); } : null };
  return '<div class="pos"><section class="shelf" data-k="shelf"><div class="ptop" data-k="ptop">' + ib('arrowR', 'back', 'رجوع') + fld('q', { id: 'in-q', ic: 'barcode', ph: UI.w < 1436 ? 'امسح أو اكتب الصنف' : 'امسح ما وصل، أو اكتب اسم الصنف', v: s.q || '', on: 'in-q', clear: true, enter: 'done', cls: 'large' }) + (D.native.has('scanShow') ? ib('barcode', 'in-cam', cam ? 'إيقاف الكاميرا' : 'مسح بالكاميرا', { mk: true, cls: cam ? 'lit' : '' }) : '') + (S.storeOwner() ? btn('صنف جديد', 'in-new', { ic: 'plus' }) : '') + '</div>' + (cam ? '<div class="cam" data-k="cam" id="cam" data-own="1"></div>' : '') +
      (q ? '' : '<div class="chips" data-k="cats">' + [...(low.length ? [['low', 'قاربت تخلص']] : []), ['*', 'الكل'], ...G.cats().map((c) => [c, c])].map(([k, x]) => '<button type="button" class="chip' + (k !== '*' && k !== 'low' ? ' dotted k-' + G.tone(k) : '') + '" aria-pressed="' + (at === k) + '" data-act="in-cat" data-v="' + esc(k) + '">' + esc(x) + '</button>').join('') + '</div>') +
      '<div class="sc" data-k="sc" data-more="tiles">' + (goods.length ? '<div class="tiles" data-k="tiles">' + goods.slice(0, m).map((p) => P.goodTile(p, have.get(p.id), { act: 'in-add', cost: true })).join('') + '</div>' : '<div class="card">' + UI.empty('search', 'لا يوجد صنف بهذا الاسم') + '</div>') + '</div></section>' +
    '<section class="till" data-k="till"><header class="ph"><h2>استلام بضاعة' + (a.length ? ' <small>' + U.count(a.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا') + '</small>' : '') + '</h2>' + ib('trash', 'in-clear', 'تفريغ القائمة', { off: !a.length }) + '</header><div class="sc basket" data-k="bsc">' + (a.length ? '<section class="slip paper open lone k-amber" data-k="open">' + UI.list(a.map(P.intakeLine), 'basket', 'items') + '</section>' : '<div class="ready">' + art('truck', 'now') + '<b>امسح أول صنف وصل</b><p>كل مسحة تزيد واحدة. اضغط على العدد لتكتبه، وعلى الاسم لتكتب التكلفة.</p></div>') + '</div>' +
      '<footer class="tf" data-k="tf">' + fld('note', { id: 'in-note', ic: 'truck', ph: 'من أي تاجر؟ أو ملاحظة', v: I.note, on: 'in-note', max: 100 }) + (has ? '<div class="card list paidt" data-k="paid">' + UI.toggle('in-paid', I.paid, 'دُفعت من الصندوق', 'تُسجّل كمصروف اليوم', null, 'cashOut') + '</div>' : '') + '<div class="total big" data-k="total"><span class="tx"><small>' + (n ? U.count(Math.round(n), 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة') : 'التكلفة') + '</small></span><span class="sumb">' + (has ? pair(t, { sep: ' + ' }) : amt(L.mainCurrency(), 0)) + '</span></div>' + btn('إضافة إلى البضاعة', 'in-save', { cls: 'ink k-amber', ic: 'check', off: !a.length }) + '</footer></section></div>';
});
UI.input({ 'in-q': (v) => { const s = UI.top().s; s.q = v; s.n = 60; UI.now(); } });
UI.on({ 'in-add': (d) => { I.add(O.product(d.id), 1); D.native.haptic('tick'); UI.now(); }, 'in-cat': (d) => { const s = UI.top().s; s.cat = d.v; s.n = 60; UI.now(); }, 'in-new': () => P.productForm({ name: String(UI.top().s.q || '').trim(), then: (p) => { I.add(p, 1); UI.top().s.q = ''; UI.now(); } }) });
/* Enter in the search box takes the first thing found, as when selling. */
document.addEventListener('keydown', (e) => {
  const pg = UI.top(); if (!UI.desk || D.gate?.open || UI.sheets.length || pg?.name !== 'intake' || document.activeElement?.id !== 'in-q' || e.key !== 'Enter') return; e.preventDefault(); e.stopImmediatePropagation(); const q = String(pg.s.q || '').trim(), p = G.byCode(q) || (q ? G.search(q)[0] : null);
  if (p) { I.add(p, 1); D.scan.ding('ok'); pg.s.q = ''; UI.$('#in-q').value = ''; UI.now(); } else if (q) { D.scan.ding('bad'); if (/^\d{5,}$/.test(U.latin(q))) pg.v.scan(U.latin(q)); }
}, true);

/* ---- the company's codes ---- */
const phoneCompany = UI.views.company.render;
set('company', (p, s, pg) => {
  if (!SV.company()) return phoneCompany(p, s, pg); const a = s.a || [], used = a.filter((l) => l.active && l.activated_at).length; pg.mores = { co: s.full || s.busy ? null : () => UI.acts['co-more']() };
  return head('لوحة شركة أوتشيها', btn('كود جديد', 'code-new', { cls: 'ink sm', ic: 'plus' }) + btn('سجل الإدارة', 'go', { cls: 'sm', ic: 'history', d: { to: 'companylog' } }), s.a ? U.count(a.length, 'عميل واحد', 'عميلان', 'عملاء', 'عميلًا') + '، ' + U.fmt(used) + ' يستخدمون التطبيق' : 'أكواد العملاء والنسخ الاحتياطية') +
    '<div class="tline one" data-k="tools">' + fld('q', { id: 'co-q', ic: 'search', ph: 'اسم العميل أو رقمه', v: s.q, on: 'co-q', clear: true, enter: 'search' }) + '</div><div class="full1" data-k="full">' +
    (s.err ? '<div class="card">' + UI.empty('cloudOff', s.err, '', btn('إعادة المحاولة', 'co-reload', { ic: 'refresh' })) + '</div>' : !s.a ? UI.skeleton(7) : P.wide({ k: 'co', more: 'co', cols: [['العميل', 'minmax(170px,1.5fr)'], ['الهاتف', '132px'], ['الأجهزة', '86px'], !UI.xs && ['الصلاحية', '118px'], ['آخر نسخة', '132px'], ['الحالة', '76px']], none: a.length ? '' : none(s.q ? 'search' : 'key', s.q ? 'لا يوجد عميل مطابق' : 'لم تُنشئ أكوادًا بعد'),
      rows: a.map((l) => { const t = P.codeState(l); return { k: l.id, act: 'code-open', d: { id: l.id }, cls: l.active ? '' : 'off', cells: ['<span class="deed">' + P.codeFace(l).replace('class="av', 'class="av xs') + '<b>' + esc(l.label) + '</b></span>', l.phone ? '<bdi dir="ltr">' + esc(l.phone) + '</bdi>' : '<i class="no">—</i>', U.fmt(l.devices) + ' من ' + U.fmt(l.max_devices), l.expires_at ? '<bdi dir="ltr">' + U.dmy(l.expires_at) + '</bdi>' : 'دائمة', l.last_backup_at ? P.when(l.last_backup_at) : l.backup_consent ? 'لم تصل بعد' : '<i class="no">بلا موافقة</i>', '<span class="tag ' + t[2] + '">' + t[0] + '</span>'] }; }) })) + '</div>';
});
})();
