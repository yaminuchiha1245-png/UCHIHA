/* Daftar 2.1 — the cash box: what came into the hand today, what left it, and what should be in the drawer. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, X = D.box, esc = U.esc;
const { ico, ib, btn, amt, pair, fld, row, list, sec } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1], shift = (k, n) => { const d = U.toDate(k); d.setDate(d.getDate() + n); return U.dayKey(d); };
const KIND = { in: ['إضافة للصندوق', 'cashIn', 'c'], out: ['مصروف أو سحب', 'cashOut', 'r'], back: ['إرجاع بيع', 'undo', 'r'], open: ['رصيد أول اليوم', 'wallet', 'q'] };
/* One line of the box, whatever it was. */
P.boxLine = (x) => {
  if (x.k === 'sale') return P.saleLine({ at: x.at, k: 'cash', s: x.s });
  if (x.k === 'pay') return P.saleLine({ at: x.at, k: 'pay', e: x.e });
  if (x.k === 'undo') return row({ k: x.e.id, act: 'entry', d: { id: x.e.id }, lead: ico('undo', 'r'), t: esc(O.client(x.e.clientId)?.name || ''), s: 'إلغاء دفعة، ' + U.time(x.at), m: amt(x.e.originalCurrency, -U.num(x.e.originalAmount), 'badt') });
  const r = x.r, k = KIND[x.k] || KIND.out, minus = x.k === 'out' || x.k === 'back'; return row({ k: r.id, act: 'box-open', d: { id: r.id }, cls: UI.isFresh(r.id) ? 'fresh' : '', lead: ico(k[1], k[2]), t: esc(r.note || k[0]), s: (r.note ? k[0] + '، ' : '') + U.time(r.at) + (S.linked() && r.by ? '، ' + esc(r.by) : ''), m: amt(r.cur, minus ? -r.amount : r.amount, minus ? 'badt' : x.k === 'in' ? 'go' : '') });
};
P.boxSums = (t) => '<div class="facts ledger" data-k="sums">' + [['مبيعات مقبوضة', t.sales, 'go', t.ns], ['دفعات العملاء', t.pays, 'go', t.np], ['إضافات', t.in, 'go', 0], ['مصاريف وسحب', t.out, 'badt', t.no], ['رصيد أول اليوم', t.open, '', 0]].filter((r) => U.CURS.some((c) => r[1][c])).map((r) => '<div><span>' + r[0] + (r[3] ? ' <small>' + U.fmt(r[3]) + '</small>' : '') + '</span><b class="' + r[2] + '">' + pair(r[1], { sep: '&nbsp;&nbsp;' }) + '</b></div>').join('') + '</div>';
P.boxHero = (t, k) => '<section class="card hero k-green" data-k="hero"><div class="hh">' + ico('cash') + '<div class="tx"><b>' + (k === U.today() ? 'في الصندوق الآن' : 'صندوق ' + U.dayName(k)) + '</b><small>' + (U.CURS.some((c) => t.open[c]) ? 'مع رصيد أول اليوم' : 'ما دخل ناقص ما طلع') + '</small></div></div>' + P.balances(t.left) + '</section>';
P.dayStep = (k, act) => '<div class="stepper" data-k="step">' + ib('right', act, 'اليوم السابق', { d: { n: -1 } }) + '<b class="card">' + U.dayName(k) + (U.daysBetween(k, new Date()) < 2 ? '' : ' <small dir="ltr">' + U.dmy(k).slice(0, 5) + '</small>') + '</b>' + ib('left', act, 'اليوم التالي', { d: { n: 1 }, off: k >= U.today() }) + '</div>';
UI.view('cash', {
  tone: 'green', pull: true, state: () => ({ day: '', n: 40 }),
  render(_p, s, pg) {
    const k = s.day || U.today(), t = X.day(k), now = k === U.today(), any = U.CURS.some((c) => t.debt[c]); pg.more = t.rows.length > s.n ? () => { s.n += 60; UI.now(); } : null;
    return P.bar('الصندوق', { main: true, end: ib('dots', 'box-menu', 'المزيد') }) +
      P.sc(P.dayStep(k, 'box-day') + P.boxHero(t, k) + (now ? '<div class="two" data-k="acts">' + btn('مصروف أو سحب', 'box-out', { cls: 'tint k-red', ic: 'cashOut' }) + btn('إضافة مبلغ', 'box-in', { cls: 'tint', ic: 'cashIn' }) + '</div>' : '') +
        (t.rows.length ? P.boxSums(t) : '') + (any ? '<button type="button" class="card strip" data-k="debt" data-act="menu-go" data-to="sales">' + ico('users', 'b s') + '<span class="tx"><b>انسجّل دين ' + pair(t.debt, { sep: ' و ' }) + '</b><small>لا يدخل في الصندوق حتى يندفع</small></span>' + UI.ic('left', 'chev') + '</button>' : '') +
        sec('حركة الصندوق', t.rows.length ? '<small>' + U.nOps(t.rows.length) + '</small>' : '') + (t.rows.length ? list(t.rows.slice(0, s.n).map(P.boxLine), '', 'rows') : '<div class="card">' + UI.empty('cash', now ? 'الصندوق فاضي اليوم' : 'لا حركة في هذا اليوم', now ? 'كل بيع مقبوض وكل دفعة من عميل تدخل هنا وحدها.' : '') + '</div>'));
  }
});
UI.on({
  'box-day': (d) => { const s = UI.top().s, k = shift(s.day || U.today(), Number(d.n)); s.day = k >= U.today() ? '' : k; s.n = 40; UI.now(); },
  'box-out': () => P.boxForm('out'), 'box-in': () => P.boxForm('in'),
  'box-menu': async () => { const v = await UI.choose({ title: 'الصندوق', list: [{ v: 'open', t: 'رصيد أول اليوم', s: 'المبلغ الموجود قبل أول بيع', ic: 'wallet' }, { v: 'sales', t: 'سجل المبيعات', ic: 'receipt', box: 'r' }, { v: 'pays', t: 'سجل دفعات العملاء', ic: 'history', box: 'g' }] }); if (v === 'open') P.boxForm('open'); else if (v === 'sales') UI.acts['menu-go']({ to: 'sales' }); else if (v === 'pays') UI.acts['menu-go']({ to: 'paylog' }); },
  'box-open': async (d) => { const r = D.journal.find('cash', d.id), k = KIND[r.k] || KIND.out; const h = UI.sheet({ title: k[0], render: () => '<div class="big">' + ico(k[1], k[2]) + amt(r.cur, r.amount) + '</div>' + P.facts([['البيان', esc(r.note)], ['الوقت', P.when(r.at)], ['سجّلها', esc(r.by || '')]]) + (r.ref ? '<p class="hint">تسجّلت من عملية أخرى وتتغيّر معها.</p>' : btn('حذف الحركة', 'sheet-pick', { cls: 'badl', ic: 'trash', d: { v: 'del' } })) }); if ((await h.value) === 'del') { const x = X.drop(d.id); UI.now(); UI.toast(x.ok ? 'حُذفت الحركة' : x.error, { bad: !x.ok, action: x.undo ? 'تراجع' : '', run: () => { x.undo(); UI.now(); } }); } }
});
/* Words this shop used before for what leaves the box. */
const usual = (k) => { const m = new Map(); for (const [, d] of D.journal.span(shift(U.today(), -60), '9999')) for (const r of d.cash) if (r.k === k && !r.ref && r.note) m.set(r.note, (m.get(r.note) || 0) + 1); const a = [...m].sort((x, y) => y[1] - x[1]).map((x) => x[0]).slice(0, 5); return a.length ? a : k === 'out' ? ['كهربا', 'أجرة عامل', 'مواصلات', 'سحب شخصي'] : k === 'in' ? ['فراطة', 'من البيت'] : []; };
P.boxForm = (k) => {
  const title = { in: 'إضافة للصندوق', out: 'مصروف أو سحب', open: 'رصيد أول اليوم' }[k], tone = { in: 'green', out: 'red', open: 'green' }[k], t = X.day(U.today()), words = usual(k);
  const h = UI.sheet({
    title, tone, state: { x: '', cur: 'SYP', note: '', err: '' },
    render: (s) => { const v = U.num(s.x), left = t.left[s.cur]; return '<div class="card amtbox"><small>المبلغ</small><div class="av1"><div class="val' + (s.x ? '' : ' none') + '" style="--n:' + Math.max(5, P.shown(s.x).length) + '"><bdi dir="ltr">' + P.shown(s.x) + '<u></u></bdi></div>' + UI.seg('bx-cur', [['SYP', 'ل.س'], ['USD', '$']], s.cur, { cls: 'cur2', label: 'العملة' }) + '</div><p class="info">' + (k === 'open' ? 'المبلغ الموجود قبل أول بيع اليوم' : 'في الصندوق ' + amt(s.cur, left) + (v ? '، ويصير <b>' + amt(s.cur, U.round2(left + (k === 'in' ? v : -v))) + '</b>' : '')) + '</p></div>' + (k === 'open' ? '' : fld('note', { id: 'bx-note', ic: 'pencil', ph: k === 'out' ? 'على شو؟ مثل: كهربا' : 'من وين؟ (اختياري)', v: s.note, on: 'bx-note', max: 80 }) + '<div class="chips" data-k="w">' + words.map((w) => '<button type="button" class="chip" data-act="bx-word" data-v="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div>') + P.keys() + (s.err ? '<p class="err">' + s.err + '</p>' : ''); },
    foot: (s) => btn({ in: 'إضافة', out: 'تسجيل المصروف', open: 'حفظ الرصيد' }[k], 'bx-save', { cls: 'ink', ic: 'check', off: k !== 'open' && !(U.num(s.x) > 0) }),
    key: (q, x) => { if (q === 'Enter') { UI.acts['bx-save'](); return; } x.s.x = P.typeKey(x.s.x, q); x.update(); }
  });
  h.kind = k; return h;
};
UI.input({ 'bx-note': (v) => { topSheet().s.note = v; } });
UI.on({
  'bx-cur': (d) => { const h = topSheet(); h.s.cur = d.v; h.update(); }, 'bx-word': (d) => { const h = topSheet(); h.s.note = d.v; const i = UI.$('#bx-note', h.el); if (i) i.value = d.v; h.update(); },
  'bx-save': () => { const h = topSheet(), r = X.put(h.kind, h.s.cur, U.num(h.s.x), h.s.note); if (!r.ok) { h.s.err = r.error; h.update(); D.native.haptic('bad'); return; } h.close(); UI.glow(r.row.id); D.native.haptic('ok'); UI.now(); UI.toast({ in: 'أُضيف ', out: 'طلع من الصندوق ', open: 'رصيد أول اليوم ' }[h.kind] + U.moneyText(r.row.cur, r.row.amount), { good: true, action: h.kind === 'open' ? '' : 'تراجع', run: () => { X.drop(r.row.id); UI.now(); } }); }
});
void L;
})();
