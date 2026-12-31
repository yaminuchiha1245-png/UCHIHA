/* Daftar 2.0 — parts that several screens share: bars, tables, balances, customer lines, the customer picker, PIN and fingerprint. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, esc = U.esc;
const { ic, ico, ib, btn, amt, pair, fld, row, list, strips, sec } = UI;
const P = (D.parts = {});

/* ---- bars ---- */
/* The title of a page and what can be done there. The menu and the way back are in the bar above it, but in the laptop view the way back is here. */
P.bar = (title, o) => { o = o || {}; return '<header class="bar" data-k="bar">' + (UI.desk && !o.main ? ib(o.x ? 'x' : 'arrowR', 'back', 'رجوع', { cls: 'goback' }) : '') + '<h1 class="ttl">' + title + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</h1>' + (o.end || '') + '</header>'; };
/* The head of a group: its name behind a short line of the shop's colour, how many, and a key at the other end. */
P.sech = (title, n, end) => '<div class="sech"><h2>' + title + '</h2>' + (n ? '<em>' + n + '</em>' : '') + (end || '<i></i>') + '</div>';
P.sc = (html, cls) => '<div class="sc' + (cls ? ' ' + cls : '') + '" data-k="sc"><div class="in">' + html + '</div></div>';
/* The banner of a page: a field of full colour, the thing itself large and white in two rings, what it is, and then the rest. With "act" its head
   opens a page. o: { t, s, pic, tone: a colour of its own instead of the shop's, lead, end, act, d, nm: a name that may take two lines, body, cls, k } */
P.hero = (o) => { const h = (o.lead || '') + '<span class="tx"><b' + (o.nm ? ' class="nm"' : '') + '>' + o.t + (o.act ? ic('left', 'chev') : '') + '</b>' + (o.s ? '<small>' + o.s + '</small>' : '') + '</span>' + (o.end || ''); return '<section class="card hero' + (o.tone ? ' k-' + o.tone : '') + (o.pic ? ' hasp' : '') + (o.cls ? ' ' + o.cls : '') + '" data-k="' + (o.k || 'hero') + '">' + (o.pic ? '<span class="hp">' + ic(o.pic) + '</span>' : '') + (o.act ? '<button type="button" class="hh" data-act="' + o.act + '"' + UI.data(o.d) + '>' + h + '</button>' : '<div class="hh">' + h + '</div>') + (o.body || '') + '</section>'; };
/* The wide banner of the store: a small name, what matters in large letters, and one white key with a word beside it. "l" is how many letters the large line has. */
P.banner = (o) => '<article class="bn' + (o.tone ? ' k-' + o.tone : '') + '" data-k="' + o.k + '"><i>' + ic(o.ic) + '</i><small>' + o.name + '</small><b style="--l:' + o.l + '">' + o.big + '</b><span>' + (o.act ? '<button type="button" data-act="' + o.act + '"' + UI.data(o.d) + '>' + o.label + '</button>' : '') + (o.em ? '<em>' + o.em + '</em>' : '') + '</span></article>';
/* Groups of a page that stand under each other on the phone, and in two columns where there is room. */
P.grp = (html) => '<section class="grp">' + html + '</section>'; P.cols2 = (a) => '<div class="cols2">' + a.filter(Boolean).map(P.grp).join('') + '</div>';
P.foot = (html) => '<footer class="foot" data-k="foot">' + html + '</footer>';
/* Facts, name on the right and value on the left. Empty ones are dropped. */
/* Records under the name of their day. at: the time of one, line: how it is drawn. */
P.byDay = (a, at, line) => { const days = []; for (const x of a) { const d = at(x), k = U.dayKey(d); let g = days[days.length - 1]; if (!g || g.k !== k) days.push((g = { k, d, rows: [] })); g.rows.push(line(x)); } return days.map((g) => '<div class="dayh" data-k="h' + g.k + '"><b>' + U.dayName(g.d) + '</b><bdi dir="ltr">' + U.dmy(g.d) + '</bdi></div>' + list(g.rows, '', 'd' + g.k)).join(''); };
P.facts = (rows) => '<div class="facts">' + rows.filter((r) => r && r[1] !== '' && r[1] !== null && r[1] !== undefined).map((r) => '<div' + (r[2] ? ' data-k="' + r[2] + '"' : '') + '><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') + '</div>';

/* ---- tables ----
   Every table of the book is built the same way: the date or the hour, the words, then the money. A digit is one "ch" wide,
   so a money column is exactly as wide as its longest number, and all numbers shrink together when a screen is too narrow. */
const wide = (t) => { let w = 0; for (const x of t) w += x === ',' || x === '.' ? .5 : 1; return w; };
/* A money column. It is given every amount it will hold, [currency, value], and then draws them one by one. "least" leaves room for its heading. */
P.col = (all, least) => {
  const dot = {}; let w = least || 2; for (const [c, v] of all) if (!Number.isInteger(U.round2(v))) dot[c] = true;
  for (const [c, v] of all) { const n = U.round2(v), x = wide(U.fmt(Math.abs(n))) + (c === 'SYP' ? 2.85 : 1.03) + (n < 0 ? 1 : 0) + (dot[c] && Number.isInteger(n) ? 2.5 : 0); if (x > w) w = x; }
  return { w, put: (c, v, cls) => amt(c, v, cls, dot[c]) };
};
/* How wide the column is that is being drawn: the phone's, or the part of the laptop view a page has set. */
P.room = () => UI.col || Math.min(UI.w, 560);
/* cols: { t: heading, col: a money column } or { t, px: fixed width }; the one without a width holds the words. */
P.table = (o) => {
  const room = P.room() - 56 - (o.cols.length - 1) * 12 - o.cols.reduce((s, c) => s + (c.px || 0) * UI.zoom, 0) - (o.words || 100), ch = o.cols.reduce((s, c) => s + (c.col ? c.col.w : 0), 0), fs = Math.max(11, Math.min(o.size || 15, room / (ch * .6 * UI.zoom || 1)));
  return '<div class="card tb' + (o.cls ? ' ' + o.cls : '') + '"' + (o.k ? ' data-k="' + o.k + '"' : '') + ' style="--c1:' + o.cols.map((c) => (c.col ? (c.col.w + .1).toFixed(2) + 'ch' : c.px ? Math.ceil(c.px * UI.zoom) + 'px' : 'minmax(0,1fr)')).join(' ') + ';--fs:' + fs.toFixed(1) + 'px">' + (o.head === false ? '' : '<div class="th" data-k="th">' + o.cols.map((c) => '<span' + (c.col ? ' class="n"' : '') + '>' + c.t + '</span>').join('') + '</div>') + o.rows.join('') + '</div>';
};
P.tr = (o) => { const b = o.act ? 'button' : 'div'; return '<' + b + (o.act ? ' type="button" data-act="' + o.act + '"' : '') + ' class="tr' + (o.cls ? ' ' + o.cls : '') + '"' + UI.data(o.d) + (o.k ? ' data-k="' + esc(o.k) + '"' : '') + '>' + o.cells.join('') + '</' + b + '>'; };
P.cell = (t, s) => '<span class="tx"><b>' + t + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</span>';
P.n = (html) => '<span class="n">' + html + '</span>';
/* The date column: today and yesterday by name, then day and month, and the year below it when it is not this one. */
P.date = (d) => { const k = U.daysBetween(d, new Date()); return '<span class="dt">' + (k === 0 ? 'اليوم' : k === 1 ? 'أمس' : '<bdi dir="ltr">' + U.dmy(d).slice(0, 5) + '</bdi>' + (d.getFullYear() === new Date().getFullYear() ? '' : '<small>' + d.getFullYear() + '</small>')) + '</span>'; };

/* Figures on full colour, side by side. a: [name, what stands there, colour, { act, d, l: how many letters its longest line has }].
   P.money makes the second and the last from an amount in each currency: the first currency large, the others under it. */
P.money = (b, o) => { const show = U.CURS.filter((c) => b[c]), a = show.length ? show : [o?.zero || L.mainCurrency()]; return [a.map((c, i) => amt(c, b[c] || 0, i ? 'second' : '')).join(''), Math.max(...a.map((c, i) => (wide(U.fmt(Math.abs(U.round2(b[c] || 0)))) + (c === 'SYP' ? 2.6 : 1)) * (i ? .72 : 1))).toFixed(1)]; };
P.ct = ([name, html, tone, o]) => { o = o || {}; const b = o.act ? 'button' : 'div'; return '<' + b + (o.act ? ' type="button" data-act="' + o.act + '"' + UI.data(o.d) : '') + ' class="ct k-' + tone + (o.cls ? ' ' + o.cls : '') + '"' + (o.l ? ' style="--l:' + o.l + '"' : '') + '><b>' + html + '</b><small>' + name + '</small></' + b + '>'; };
P.cts = (a, k, n) => '<div class="cts" style="--n:' + (n || a.length) + '"' + (k ? ' data-k="' + k + '"' : '') + '>' + a.map(P.ct).join('') + '</div>';
/* A whole and its parts: a name, then [what, its value, colour, what is written] for each. */
P.share = (name, a, k) => { const all = a.reduce((s, x) => s + Math.max(0, x[1]), 0); if (!all) return ''; const p = a.map((x) => Math.round(Math.max(0, x[1]) / all * 100)); return '<div class="card share"' + (k ? ' data-k="' + k + '"' : '') + '><div class="sh1"><b>' + name + '</b>' + a.map((x, i) => '<span class="k-' + x[2] + '">' + x[0] + ' <b>' + (x[3] || p[i] + '%') + '</b></span>').join('') + '</div><div class="meter">' + a.map((x, i) => (x[1] > 0 ? '<i class="k-' + x[2] + '" style="flex:' + Math.max(2, p[i]) + '"></i>' : '')).join('') + '</div></div>'; };
/* How far a list has come, as a ring, and what it comes to. */
P.tally = (part, all, words, sum, k) => { const p = all ? Math.round(part / all * 100) : 0; return '<div class="tally1" data-k="' + (k || 'tally') + '"><svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5"/><circle cx="18" cy="18" r="15.5" stroke-dasharray="' + (p * .974).toFixed(1) + ' 97.4"' + (p ? '' : ' stroke="none" opacity="0"') + '/></svg><b>' + p + '%</b><span>' + words + '</span>' + (sum ? '<span class="pillc">' + sum + '</span>' : '') + '</div>'; };

/* How many there are and what they come to, on one line. */
P.sumline = (words, sum, k) => '<div class="tally1" data-k="' + (k || 'sum') + '"><b>' + words + '</b>' + (sum ? '<span class="pillc"><b>' + sum + '</b></span>' : '') + '</div>';
/* What was bought and what was paid, side by side: a name, then each currency on a line of its own. rows: [label, amounts, class, small print] */
P.sums = (rows, o) => { o = o || {}; const none = '<span class="no">لا شيء</span>'; return '<div class="two"' + (o.k ? ' data-k="' + o.k + '"' : '') + '>' + rows.map((r) => '<div class="card sum"><small>' + r[0] + (r[3] ? '<em>' + r[3] + '</em>' : '') + '</small><b class="' + (r[2] || '') + '">' + (U.CURS.some((c) => r[1][c]) ? pair(r[1]) : none) + '</b></div>').join('') + '</div>'; };
/* Records outside their customer's page: whose, what, when and who wrote it, then the amount. */
P.signed = (e) => (e.type === 'payment' ? -1 : 1) * U.num(e.originalAmount);
P.opState = (e) => (e.paymentStatusV195 === 'pending' ? '<span class="tag wait">بانتظار التأكيد</span>' : e.paymentStatusV195 === 'rejected' ? '<span class="tag bad">غير محتسبة</span>' : e.syncError ? '<span class="tag bad">لم تُرفع</span>' : '');
P.opIcon = (e, s) => ico(e.type === 'payment' ? 'pay' : e.invoiceId ? 'receipt' : 'debt', (e.invoiceId && e.type !== 'payment' ? 'b' : '') + (s ? ' s' : ''));
/* The hour inside a line of words. */
P.at = (d) => '<span class="nu">' + U.time(d) + '</span>';
P.opLine = (e, o) => {
  o = o || {}; const d = U.entryDate(e), pay = e.type === 'payment', me = S.currentAccount()?.name, who = S.linked() && e.createdBy && e.createdBy !== me ? '، ' + esc(e.createdBy) : '';
  return row({ k: e.id, act: 'entry', d: { id: e.id }, cls: UI.isFresh(e.id) ? 'fresh' : '', lead: P.opIcon(e), t: esc(O.client(e.clientId)?.name || 'عميل محذوف'), s: P.opState(e) + (pay ? 'دفعة' : e.invoiceId ? 'فاتورة منتجات' : U.words(L.describe(e))) + '، ' + (o.date ? U.dayName(d) + '، ' + P.at(d) : P.at(d)) + who, m: amt(e.originalCurrency, e.originalAmount, (pay ? 'go' : '') + (o.off?.(e) ? ' dimm' : '')) });
};
P.ops = (a, o) => strips(a.map((e) => P.opLine(e, o)), o.k);

/* The state of the shared book, as a dot and a few words. */
P.dot = () => { const v = D.sync.statusView(); return '<i class="dot ' + ({ wait: 'wait', off: 'wait', auth: 'bad', local: 'off' }[v.state] || '') + '"></i>'; };
/* The balances side by side, each currency always in its own place and on its own colour. The numbers shrink before they are ever cut. o: { k, names: words instead of the names of the currencies } */
P.CUR3 = { SYP: ['ليرة سورية', 'cyan'], USD: ['دولار', 'violet'] };
P.balances = (b, o) => P.cts(['SYP', 'USD'].map((c) => { const [h, l] = P.money({ [c]: b[c] || 0 }, { zero: c }); return [P.CUR3[c][0], h, P.CUR3[c][1], { l, ...(o?.on ? o.on(c) : {}) }]; }), o?.k || 'bal');
/* An amount in a list of records. One in liras is shown as the dollars it was worth that day; its own page still says what was written. */
P.then = (cur, v, usd, cls) => { const [m, a] = L.sum1(cur, v, usd); return amt(m, a, cls); };
P.thens = (t) => { if (!(t.TRY > 0)) return t; const [m, a] = L.sum1('TRY', t.TRY), o = L.live(t); o[m] = U.round2(o[m] + a); return o; };
/* What somebody owes, at the end of his line. */
P.owe = (d) => (d.SYP > 0 || d.USD > 0 ? pair(L.live(d)) : d.TRY > 0 ? '<span class="tag wait">للتحويل</span>' : '<span class="tag good">لا دين</span>');
/* A balance in liras from before, and the one thing to do with it. */
P.oldLira = (c) => { const v = L.of(c.id).due.TRY; return v > 0 ? '<section class="card lira" data-k="lira"><span class="tx"><small>رصيد تركي قديم</small><b>' + amt('TRY', v) + '</b></span>' + (S.storeOwner() ? btn('تحويل إلى دولار', 'client-fx', { cls: 'ink', ic: 'exchange', d: { id: c.id } }) : '<small>يحوّله صاحب المحل إلى دولار</small>') + '</section>' : ''; };
/* The currency switch: pounds and dollars. Only an old record in liras that is being corrected still shows its own. */
P.curs = (cur) => U.CURS.filter((c) => c === cur || c !== 'TRY');
P.curSeg = (act, cur) => { const a = P.curs(cur); return UI.seg(act, a.map((c) => [c, U.CUR[c].sym]), cur, { cls: 'cur2' + (a.length > 2 ? ' three' : ''), label: 'العملة' }); };
P.when = (d) => U.dayName(d) + '، ' + U.time(d);
/* ---- customers ---- */
const coll = new Intl.Collator('ar');
P.byName = (a, b) => coll.compare(a.name, b.name);
const words = (q) => U.fold(q).split(' ').filter(Boolean);
const hay = new WeakMap();
function hayOf(c) { const k = c.name + '|' + c.phone + '|' + c.address; let h = hay.get(c); if (!h || h.k !== k) { h = { k, v: U.fold(c.name) + ' ' + U.latin(c.phone) + ' ' + U.fold(c.address) }; hay.set(c, h); } return h.v; }
P.match = (c, q) => { const w = Array.isArray(q) ? q : words(q), h = hayOf(c); return w.every((x) => h.includes(x)); };
P.words = words;
/* What needs attention about a customer, in a few words. */
P.warn = (f) => (f.over ? '<span class="tag bad">' + ic('alert') + 'فوق السقف</span>' : '') + (f.late ? '<span class="tag wait">' + ic('clock') + 'متأخر ' + U.nDays(f.days) + '</span>' : '');
/* A person keeps his colour everywhere. Red is left for whoever is over his limit. */
const FACES = ['blue', 'green', 'amber', 'violet', 'cyan'];
P.tone = (id) => { let h = 0; const s = String(id || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return FACES[h % FACES.length]; };
P.avatar = (c, f, cls) => UI.face(c.name, 'k-' + (f?.over ? 'red' : P.tone(c.id)) + (f === undefined || cls || L.owes(L.of(c.id).due) ? '' : ' none') + (cls ? ' ' + cls : ''));
/* A customer in a list: his letter, his name, what needs attention or his phone, and what he owes. */
P.clientLine = (c, o) => {
  o = o || {}; const d = L.of(c.id).due, f = L.flags(c), warn = P.warn(f);
  return row({ k: c.id, act: o.act || 'go', d: o.act ? { id: c.id } : { to: 'client', id: c.id }, cls: 'cl' + (o.sel === c.id ? ' sel' : '') + (UI.isFresh(c.id) ? ' fresh' : ''), lead: P.avatar(c, f), t: esc(c.name) + (c.pinned ? ic('pin', 'pin') : ''), s: warn || (c.phone ? '<bdi dir="ltr">' + esc(c.phone) + '</bdi>' : c.area === 'outside' ? 'من خارج القرية' : 'من القرية'), m: o.lira ? amt('TRY', d.TRY) : P.owe(d) });
};
P.clients = (a, o) => strips(a.map((c) => P.clientLine(c, o)), o?.k);
/* The customers served most in the last days come first when picking. */
P.frequent = (n) => { const m = new Map(), from = Date.now() - 12 * 864e5, a = S.data.entries; for (let i = a.length - 1; i >= 0 && a.length - i < 900; i--) { const e = a[i], t = L.at(e); if (t < from) continue; const w = 1 + Math.max(0, 1 - (Date.now() - t) / 432e5) * 2; m.set(e.clientId, (m.get(e.clientId) || 0) + w); } return [...m].sort((x, y) => y[1] - x[1]).slice(0, n).map(([id]) => O.client(id)).filter(Boolean); };

/* ---- choosing a customer ---- */
P.pick = (o) => {
  const h = UI.sheet({
    title: o.title || 'اختر العميل', cls: 'full', tone: 'blue', state: { q: o.q && S.data.clients.some((c) => (!o.filter || o.filter(c)) && P.match(c, words(o.q))) ? String(o.q).trim() : '' }, focus: UI.desk || S.data.clients.length > 7 ? 'input' : '',
    bar: (s) => '<div class="shs">' + fld('q', { id: 'pick-q', ic: 'search', ph: 'ابحث بالاسم أو رقم الهاتف', v: s.q, on: 'pick-q', clear: true, enter: 'search' }) + (S.can('clients') && !o.noAdd ? ib('userPlus', 'pick-new', 'عميل جديد') : '') + '</div>',
    render: (s) => {
      const w = words(s.q), all = S.data.clients.filter((c) => (!o.filter || o.filter(c)) && (!w.length || P.match(c, w))).sort(P.byName);
      if (!all.length && D.sync.first()) return UI.empty('cloud', D.sync.statusView().title, D.sync.statusView().sub);
      if (!all.length) return UI.empty(w.length ? 'search' : 'users', w.length ? 'لا يوجد عميل بهذا الاسم' : S.data.clients.length ? 'لا يوجد عميل عليه دين' : 'لا يوجد عملاء بعد', '', S.can('clients') && !o.noAdd ? btn(w.length ? 'إضافة «' + esc(s.q.trim()) + '»' : 'إضافة عميل', 'pick-new', { cls: 'ink', ic: 'userPlus' }) : '');
      if (w.length) return P.clients(all.slice(0, 60), { act: 'pick' });
      const top = all.length > 8 ? P.frequent(5).filter((c) => !o.filter || o.filter(c)) : [];
      return (top.length ? sec('الأكثر تعاملًا هذه الأيام') + P.clients(top, { act: 'pick', k: 'top' }) + sec('كل العملاء') : '') + P.clients(all, { act: 'pick', k: 'all' });
    }
  });
  h.pick = (id) => { h.close(); o.onPick(O.client(id)); }; h.add = () => { const t = (h.s.q || o.q || '').trim(), num = /\d{5}/.test(U.latin(t)); P.clientForm({ name: num ? '' : t, phone: num ? U.latin(t) : '', then: (c) => { h.close(); o.onPick(c); } }); }; return h;
};
const topSheet = () => UI.sheets[UI.sheets.length - 1];
UI.on({ pick: (d) => topSheet().pick(d.id), 'pick-new': () => topSheet().add() });
UI.input({ 'pick-q': (v) => { const h = topSheet(); h.s.q = v; h.update(); const b = UI.$('.shb', h.el); if (b) b.scrollTop = 0; } });

/* ---- add or edit a customer ---- */
P.clientForm = (o) => {
  const c = o.id ? O.client(o.id) : null, lim = O.usualLimit();
  const h = UI.sheet({
    title: c ? 'تعديل بيانات العميل' : 'إضافة عميل', tone: 'blue', focus: c ? '' : 'input',
    state: { more: !!(c && (c.address || c.whatsappOptIn)), area: c ? c.area : 'inside', pinned: !!c?.pinned, wa: !!c?.whatsappOptIn, err: null, v: c ? { ...c } : { name: o.name || '', phone: o.phone || '', debtLimit: lim || '', maxDays: 30 } },
    render: (s) => '<form class="form" data-form="client" id="cform">' + fld('name', { ic: 'user', ph: 'اسم العميل', v: s.v.name, bad: s.err?.field === 'name', enter: 'next', max: 80 }) +
      fld('phone', { ic: 'phone', ph: s.area === 'outside' ? 'رقم الهاتف' : 'رقم الهاتف، اختياري', v: s.v.phone, mode: 'tel', dir: 'ltr', bad: s.err?.field === 'phone', max: 24 }) +
      UI.seg('cf-area', [['inside', 'من القرية'], ['outside', 'من خارجها']], s.area, { label: 'مكان العميل' }) +
      '<div class="two free">' + fld('debtLimit', { pre: 'سقف الدين', ph: 'بدون', label: 'سقف الدين بالدولار', v: U.num(s.v.debtLimit) ? U.fmt(s.v.debtLimit) : '', mode: 'decimal', after: '$' }) + fld('maxDays', { pre: 'المهلة', ph: '30', label: 'مهلة السداد بالأيام', v: s.v.maxDays || 30, mode: 'numeric', after: 'يوم' }) + '</div>' +
      (s.more ? fld('address', { ic: 'map', ph: 'العنوان', v: s.v.address, max: 120 }) + UI.list([UI.toggle('cf-pin', s.pinned, 'تثبيت أعلى القائمة', '', null, 'pin'), UI.toggle('cf-wa', s.wa, 'رسائل واتساب التلقائية', 'فعّلها فقط إذا وافق العميل', null, 'chat')]) + (s.wa ? fld('whatsappNumber', { ic: 'chat', ph: 'رقم واتساب إذا كان مختلفًا', v: s.v.whatsappNumber, mode: 'tel', dir: 'ltr' }) : '') : btn('العنوان والتثبيت وواتساب', 'cf-more', { cls: 'text', ic: 'down' })) +
      (s.err ? '<p class="err" role="alert">' + s.err.error + '</p>' : '') + '</form>',
    foot: () => btn(c ? 'حفظ التعديل' : 'إضافة العميل', '', { submit: true, form: 'cform', cls: 'ink', ic: 'check' })
  });
  h.save = (v) => {
    Object.assign(h.s.v, v); const d = { ...(c || {}), ...h.s.v, area: h.s.area, pinned: h.s.pinned, whatsappOptIn: h.s.wa }, r = c ? O.editClient(c.id, d) : O.addClient(d);
    if (!r.ok) { h.s.err = r; h.update(); D.native.haptic('bad'); if (r.field) UI.$('[name=' + r.field + ']', h.el)?.focus(); return; }
    h.close(); D.native.haptic('ok'); if (o.then) o.then(r.client); else UI.toast(c ? 'حُفظ التعديل' : 'أُضيف ' + r.client.name, { good: true });
  };
};
const keepForm = (h) => { const f = UI.$('form', h.el); if (f) for (const x of f.elements) if (x.name) h.s.v[x.name] = x.value; };
UI.on({
  'cf-more': () => { const h = topSheet(); keepForm(h); h.s.more = true; h.update(); }, 'cf-area': (d) => { const h = topSheet(); keepForm(h); h.s.area = d.v; h.update(); },
  'cf-pin': () => { const h = topSheet(); keepForm(h); h.s.pinned = !h.s.pinned; h.update(); }, 'cf-wa': () => { const h = topSheet(); keepForm(h); h.s.wa = !h.s.wa; h.update(); }
});
UI.form({ client: (v) => topSheet().save(v) });

/* ---- PIN and fingerprint ---- */
P.dots = (n, len, bad) => '<div class="pins' + (bad ? ' no' : '') + '" role="img" aria-label="' + n + ' أرقام">' + Array.from({ length: Math.max(len || 4, n) }, (_x, i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('') + '</div>';
P.pinPad = (finger) => '<div class="keys" data-nodrag="1">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => '<button type="button" data-key="' + k + '">' + k + '</button>').join('') + (finger ? '<button type="button" class="op" data-key="finger" aria-label="البصمة">' + ic('finger') + '</button>' : '<span></span>') + '<button type="button" data-key="0">0</button><button type="button" class="op" data-key="del" aria-label="مسح">' + ic('back') + '</button></div>';
/* Asks for the current account's PIN. Resolves true or false. */
P.askPin = (title, o) => new Promise((done) => {
  const acc = S.currentAccount() || S.listedAccount(); let ok = false, tick = null;
  const h = UI.sheet({
    title, state: { v: '', bad: false }, onClose: () => { clearInterval(tick); done(ok); },
    render: (s) => { const w = S.pinWait(); return '<div class="pinbox">' + P.dots(s.v.length, acc?.pinLen, s.bad) + '<p class="err" role="alert">' + (w ? 'محاولات كثيرة. انتظر ' + U.count(w, 'ثانية', 'ثانيتين', 'ثوانٍ', 'ثانية') : s.bad ? 'الرمز غير صحيح' : '') + '</p>' + P.pinPad(false) + (acc?.pinLen ? '' : btn('تأكيد', 'pin-ok', { cls: 'ink', off: s.v.length < 4 || w > 0 })) + '</div>'; },
    key: (k, x) => { if (S.pinWait()) return; const s = x.s; s.bad = false; if (k === 'del') s.v = s.v.slice(0, -1); else if (k === 'clear') s.v = ''; else if (k === 'Enter') { test(); return; } else if (/^\d$/.test(k) && s.v.length < 8) s.v += k; x.update(); if (acc?.pinLen && s.v.length === acc.pinLen) setTimeout(test, 60); }
  });
  function test() { const s = h.s; if (s.v.length < 4) return; if (S.checkPin(acc, s.v)) { P.rememberLen(acc, s.v); ok = true; h.close(); return; } s.v = ''; s.bad = true; D.native.haptic('bad'); h.update(); clearInterval(tick); tick = setInterval(() => { h.update(); if (!S.pinWait()) clearInterval(tick); }, 500); }
  h.test = test; void o;
});
P.rememberLen = (acc, v) => { if (acc.pinLen !== v.length) { acc.pinLen = v.length; S.touch(); } };
UI.on({ 'pin-ok': () => topSheet().test() });
/* Fingerprint first, PIN when it is not available or cancelled. Resolves to how it was confirmed, or ''. */
P.auth = async (needed, title) => { if (!needed) return 'none'; if (D.native.has('requestBiometric') && (await D.native.biometric())) return 'biometric'; return (await P.askPin(title)) ? 'pin' : ''; };

/* What the account is in this shop. */
P.role = (a) => (S.linked() ? (S.member()?.role || a?.role) === 'owner' : a?.role === 'owner') ? 'صاحب المحل' : 'شريك';
})();
