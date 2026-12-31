/* Daftar 2.2 — the cash box: what came into the hand today, what left it, and what should be in the drawer. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, X = D.box, esc = U.esc;
const { ico, ib, btn, amt, pair, fld, row, sec } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1], shift = (k, n) => { const d = U.toDate(k); d.setDate(d.getDate() + n); return U.dayKey(d); };
const KIND = { in: ['إضافة للصندوق', 'cashIn', 'g', 'good', 'إضافة'], out: ['مصروف أو سحب', 'cashOut', 'r', 'bad', 'مصروف'], back: ['إرجاع بيع', 'undo', 'r', 'bad', 'إرجاع'], open: ['رصيد أول اليوم', 'wallet', 'q', '', 'رصيد'] };
const mark = (tone, i, t) => '<span class="tag ' + tone + '">' + UI.ic(i) + t + '</span>';
/* One line of the box, whatever it was. */
P.boxLine = (x) => {
  if (x.k === 'sale') return P.saleLine({ at: x.at, k: 'cash', s: x.s });
  if (x.k === 'pay') return P.saleLine({ at: x.at, k: 'pay', e: x.e });
  if (x.k === 'undo') return row({ k: x.e.id, act: 'entry', d: { id: x.e.id }, t: esc(O.client(x.e.clientId)?.name || ''), s: 'إلغاء دفعة', md: mark('bad', 'undo', 'إرجاع') + '<small>' + P.at(x.at) + '</small>', m: amt(x.e.originalCurrency, -U.num(x.e.originalAmount), 'badt') });
  const r = x.r, k = KIND[x.k] || KIND.out, minus = x.k === 'out' || x.k === 'back'; return row({ k: r.id, act: 'box-open', d: { id: r.id }, cls: UI.isFresh(r.id) ? 'fresh' : '', t: esc(r.note || k[0]), s: r.note ? k[0] : 'بدون بيان', md: mark(k[3], k[1], k[4]) + '<small>' + P.at(r.at) + (S.linked() && r.by && r.by !== S.currentAccount()?.name ? '، ' + esc(r.by) : '') + '</small>', m: amt(r.cur, minus ? -r.amount : r.amount, minus ? 'badt' : x.k === 'in' ? 'go' : '') });
};
/* As the store shows a wallet: what is in it on one wide field, then what came in and what went out, each on its own colour. */
P.boxHero = (t, k) => { const one = (name, b, tone, n) => { const [h, l] = P.money(b, { zero: 'SYP' }); return [name + (n ? ' (' + U.fmt(n) + ')' : ''), h, tone, { l }]; }, [h, l] = P.money(t.left, { zero: 'SYP' }); return P.cts([[(k === U.today() ? 'في الصندوق الآن' : 'صندوق ' + U.dayName(k)) + (U.CURS.some((c) => t.open[c]) ? '، مع رصيد أول اليوم' : ''), h, 'blue', { l, cls: 'w' }]], 'box', 1) + P.cts([one('مبيعات', t.sales, 'green', t.ns), one('دفعات', t.pays, 'violet', t.np), one('مصروف', t.out, 'red', t.no)], 'sums'); };
const usd = (b) => U.CURS.reduce((n, c) => { const x = b[c] ? S.convert(b[c], c) : null; return n + (x ? x.usd : 0); }, 0);
P.dayStep = (k, act) => '<div class="stepper" data-k="step">' + ib('right', act, 'اليوم السابق', { d: { n: -1 } }) + '<b class="card">' + U.dayName(k) + (U.daysBetween(k, new Date()) < 2 ? '' : ' <small dir="ltr">' + U.dmy(k).slice(0, 5) + '</small>') + '</b>' + ib('left', act, 'اليوم التالي', { d: { n: 1 }, off: k >= U.today() }) + '</div>';
P.boxRest = (t) => { const a = [['رصيد أول اليوم', t.open], ['إضافات للصندوق', t.in], ['دين اليوم، لا يدخل الصندوق', t.debt]].filter((r) => U.CURS.some((c) => r[1][c])); return a.length ? P.facts(a.map((r) => [r[0], pair(r[1], { sep: '&nbsp;&nbsp;' })])) : ''; };
UI.view('cash', {
  tone: 'green', pull: true, state: () => ({ day: '', n: 40 }),
  render(_p, s, pg) {
    const k = s.day || U.today(), t = X.day(k), now = k === U.today(); pg.more = t.rows.length > s.n ? () => { s.n += 60; UI.now(); } : null;
    return P.bar('الصندوق', { main: true, end: ib('dots', 'box-menu', 'المزيد') }) +
      P.sc(P.dayStep(k, 'box-day') + P.boxHero(t, k) + P.share('من أين المقبوض', [['مبيعات', usd(t.sales), 'green'], ['دفعات العملاء', usd(t.pays), 'violet'], ...(usd(t.in) > 0 ? [['إضافات', usd(t.in), 'cyan']] : [])], 'from') +
        (now ? '<div class="two" data-k="acts">' + btn('إضافة مبلغ', 'box-in', { cls: 'ink', ic: 'cashIn' }) + btn('مصروف أو سحب', 'box-out', { cls: 'badl', ic: 'cashOut' }) + '</div>' : '') +
        P.boxRest(t) +
        sec('حركة الصندوق', t.rows.length ? '<small>' + U.nOps(t.rows.length) + '</small>' : '') + (t.rows.length ? UI.strips(t.rows.slice(0, s.n).map(P.boxLine), 'rows') : '<div class="card">' + UI.empty('cash', now ? 'لا حركة في الصندوق اليوم' : 'لا حركة في هذا اليوم', now ? 'كل بيع مقبوض وكل دفعة من عميل تُضاف هنا تلقائيًا.' : '') + '</div>'));
  }
});
UI.on({
  'box-day': (d) => { const s = UI.top().s, k = shift(s.day || U.today(), Number(d.n)); s.day = k >= U.today() ? '' : k; s.n = 40; UI.now(); },
  'box-out': () => P.boxForm('out'), 'box-in': () => P.boxForm('in'),
  'box-menu': async () => { const v = await UI.choose({ title: 'الصندوق', list: [{ v: 'open', t: 'رصيد أول اليوم', s: 'المبلغ الموجود قبل أول بيع', ic: 'wallet' }, { v: 'sales', t: 'سجل المبيعات', ic: 'receipt', box: 'r' }, { v: 'pays', t: 'سجل دفعات العملاء', ic: 'history', box: 'g' }] }); if (v === 'open') P.boxForm('open'); else if (v === 'sales') UI.acts['menu-go']({ to: 'sales' }); else if (v === 'pays') UI.acts['menu-go']({ to: 'paylog' }); },
  'box-open': async (d) => { const r = D.journal.find('cash', d.id), k = KIND[r.k] || KIND.out; const h = UI.sheet({ title: k[0], render: () => '<div class="big">' + ico(k[1], k[2]) + amt(r.cur, r.amount) + '</div>' + P.facts([['البيان', esc(r.note)], ['الوقت', P.when(r.at)], ['سجّلها', esc(r.by || '')]]) + (r.ref ? '<p class="hint">سُجّلت من عملية أخرى وتتغيّر معها.</p>' : btn('حذف الحركة', 'sheet-pick', { cls: 'badl', ic: 'trash', d: { v: 'del' } })) }); if ((await h.value) === 'del') { const x = X.drop(d.id); UI.now(); UI.toast(x.ok ? 'حُذفت الحركة' : x.error, { bad: !x.ok, action: x.undo ? 'تراجع' : '', run: () => { x.undo(); UI.now(); } }); } }
});
/* Words this shop used before for what leaves the box. */
const usual = (k) => { const m = new Map(); for (const [, d] of D.journal.span(shift(U.today(), -60), '9999')) for (const r of d.cash) if (r.k === k && !r.ref && r.note) m.set(r.note, (m.get(r.note) || 0) + 1); const a = [...m].sort((x, y) => y[1] - x[1]).map((x) => x[0]).slice(0, 5); return a.length ? a : k === 'out' ? ['كهرباء', 'أجرة عامل', 'مواصلات', 'سحب شخصي'] : k === 'in' ? ['فكة', 'إيداع شخصي'] : []; };
P.boxForm = (k) => {
  const title = { in: 'إضافة للصندوق', out: 'مصروف أو سحب', open: 'رصيد أول اليوم' }[k], tone = { in: 'green', out: 'red', open: 'green' }[k], t = X.day(U.today()), words = usual(k);
  const h = UI.sheet({
    title, tone, state: { x: '', cur: 'SYP', note: '', err: '' },
    render: (s) => { const v = U.num(s.x), left = t.left[s.cur]; return '<div class="card amtbox"><small>المبلغ</small><div class="av1"><div class="val' + (s.x ? '' : ' none') + '" style="--n:' + Math.max(5, P.shown(s.x).length) + '"><bdi dir="ltr">' + P.shown(s.x) + '<u></u></bdi></div>' + UI.seg('bx-cur', [['SYP', 'ل.س'], ['USD', '$']], s.cur, { cls: 'cur2', label: 'العملة' }) + '</div><p class="info">' + (k === 'open' ? 'المبلغ الموجود قبل أول بيع اليوم' : (v ? 'يصبح في الصندوق <b>' + amt(s.cur, U.round2(left + (k === 'in' ? v : -v))) + '</b>' : 'في الصندوق <b>' + amt(s.cur, left) + '</b>')) + '</p></div>' + (k === 'open' ? '' : fld('note', { id: 'bx-note', ic: 'pencil', ph: k === 'out' ? 'البيان، مثل: كهرباء' : 'المصدر (اختياري)', v: s.note, on: 'bx-note', max: 80 }) + '<div class="chips" data-k="w">' + words.map((w) => '<button type="button" class="chip" data-act="bx-word" data-v="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div>') + P.keys() + (s.err ? '<p class="err">' + s.err + '</p>' : ''); },
    foot: (s) => btn({ in: 'إضافة', out: 'تسجيل المصروف', open: 'حفظ الرصيد' }[k], 'bx-save', { cls: 'ink', ic: 'check', off: k !== 'open' && !(U.num(s.x) > 0) }),
    key: (q, x) => { if (q === 'Enter') { UI.acts['bx-save'](); return; } x.s.x = P.typeKey(x.s.x, q); x.update(); }
  });
  h.kind = k; return h;
};
UI.input({ 'bx-note': (v) => { topSheet().s.note = v; } });
UI.on({
  'bx-cur': (d) => { const h = topSheet(); h.s.cur = d.v; h.update(); }, 'bx-word': (d) => { const h = topSheet(); h.s.note = d.v; const i = UI.$('#bx-note', h.el); if (i) i.value = d.v; h.update(); },
  'bx-save': () => { const h = topSheet(), r = X.put(h.kind, h.s.cur, U.num(h.s.x), h.s.note); if (!r.ok) { h.s.err = r.error; h.update(); D.native.haptic('bad'); return; } h.close(); UI.glow(r.row.id); D.native.haptic('ok'); UI.now(); UI.toast({ in: 'أُضيف ', out: 'صُرف من الصندوق ', open: 'رصيد أول اليوم ' }[h.kind] + U.moneyText(r.row.cur, r.row.amount), { good: true, action: h.kind === 'open' ? '' : 'تراجع', run: () => { X.drop(r.row.id); UI.now(); } }); }
});
void L;
})();
