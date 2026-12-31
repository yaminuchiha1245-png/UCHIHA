/* Daftar 2.2 — reports: what was sold, what came into the hand, what was written on people, and what was earned, slot by slot. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, UI = D.ui, P = D.parts, T = D.periods, C = D.chart, G = D.goods;
const { ib, btn, amt, pair, list, row, sec } = UI;
const HOURS = ['12 ليلًا', '4 صباحًا', '8 صباحًا', '12 ظهرًا', '4 عصرًا', '8 مساءً'], H2 = ['12 ل', '4 ص', '8 ص', '12 ظ', '4 م', '8 م'], M2 = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function slots(per, at) {
  const d = new Date(at), out = [], push = (a, b, label, full) => out.push({ from: +a, to: +b, label, full }), day = (a, label) => push(a, add(a, 1), label, U.DAYS[a.getDay()] + ' ' + a.getDate() + ' ' + U.MONTHS[a.getMonth()]);
  if (per === 'day') { const s = day0(d); for (let h = 0; h < 24; h += 4) { const a = new Date(s), b = new Date(s); a.setHours(h); b.setHours(h + 4); push(a, b, H2[h / 4], 'من ' + HOURS[h / 4] + ' إلى ' + HOURS[(h / 4 + 1) % 6]); } }
  else if (per === 'week') { const e = day0(d); for (let i = 6; i >= 0; i--) { const a = add(e, -i); day(a, U.DAYS[a.getDay()].replace(/^ال/, '')); } }
  else if (per === 'year') for (let m = 0; m < 12; m++) push(new Date(d.getFullYear(), m, 1), new Date(d.getFullYear(), m + 1, 1), M2[m], U.MONTHS[m] + ' ' + d.getFullYear());
  else { const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); for (let i = 1; i <= n; i++) day(new Date(d.getFullYear(), d.getMonth(), i), String(i)); }
  return out;
}
const title = (per, at) => { const d = new Date(at); return per === 'day' ? U.DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + U.MONTHS[d.getMonth()] : per === 'week' ? 'سبعة أيام حتى ' + d.getDate() + ' ' + U.MONTHS[d.getMonth()] : per === 'year' ? 'سنة ' + d.getFullYear() : U.MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
/* One amount for sums that mix currencies: in pounds when the shop has a rate for them, else in dollars. */
P.inOne = (usd, cls) => (S.hasRate('SYP') ? amt('SYP', Math.round(usd * S.rate('SYP')), cls) : amt('USD', U.round2(usd), cls));
/* Everything the page shows, worked out once for its period. */
let kept = null; const read = (s) => {
  const key = [s.per, U.dayKey(new Date(s.at)), S.rev].join(); if (kept?.key === key) return kept; const base = slots(s.per, s.at), here = D.journal.near(U.dayKey(new Date(base[0].from)), U.dayKey(new Date(base[base.length - 1].to - 1))), all = T.book(base), t = T.total(all);
  return (kept = { key, all, t, here, last: all[all.length - 1].to > Date.now(), sold: L.blank() && Object.fromEntries(U.CURS.map((c) => [c, U.round2(t.sale[c] + t.buy[c])])) });
};
D.report = { read, title, slots };
const val = (r) => [r.b, r.c + r.p];
P.reportSeg = (s) => UI.seg('st-per', [['day', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر'], ['year', 'السنة']], s.per, { k: 'per', line: true });
P.reportStep = (s, last) => '<div class="stepper" data-k="step">' + ib('right', 'st-move', 'الفترة السابقة', { d: { n: -1 } }) + '<b class="card">' + title(s.per, s.at) + '</b>' + ib('left', 'st-move', 'الفترة التالية', { d: { n: 1 }, off: last }) + '</div>';
P.reportChart = (r, s, w, h, tip) => C.bars(r.all, { name: 'stats', w, h, sel: s.sel, tip, val, max: w > 700 ? 18 : 14, alt: 'المقبوض والدين، ' + title(s.per, s.at) });
P.reportKeys = '<span><i class="kp"></i>مقبوض</span><span><i class="kb"></i>دين</span>';
/* What is earned, and how much of the sales it is known for. */
P.gain = (t) => { const pc = t.worth > 0 ? Math.round(t.known / t.worth * 100) : 0; return { v: t.gain, pc, any: t.known > 0, note: !t.known ? 'اكتب تكلفة الأصناف ليظهر الربح' : pc > 97 ? 'سعر البيع ناقص التكلفة' : 'محسوب على ' + pc + '% من المبيعات' }; };
/* Goods by what they brought in, each with a bar as long as its share. */
P.topGoods = (a, n) => { const top = a.slice(0, n), max = top[0]?.usd || 1; return list(top.map((g) => '<button type="button" class="tg k-' + G.tone(g.cat) + '" data-k="' + g.id + '" data-act="good" data-id="' + g.id + '"><span class="tx"><b>' + U.words(g.name) + '</b><small>' + U.qty(g.qty) + ' قطعة</small></span><span class="mn">' + P.inOne(g.usd) + '</span><i style="--w:' + Math.max(3, Math.round(g.usd / max * 100)) + '%"></i></button>'), 'tgs', 'tg'); };
/* The figures of a period, each on its own colour: what was sold, then what came into the hand, what was written on people, and what was earned. */
P.reportTiles = (r) => { const t = r.t, g = P.gain(t), one = (b) => P.money(b, { zero: S.hasRate('SYP') ? 'SYP' : 'USD' }), [h, l] = one({ ...r.sold }), [h1, l1] = one(t.taken), [h2, l2] = one(t.buy), v = S.hasRate('SYP') ? { SYP: Math.round(g.v * S.rate('SYP')) } : { USD: U.round2(g.v) }, [h3, l3] = one(v);
  return P.cts([['المبيعات (' + U.fmt(t.ns + t.nb) + ')', h, 'blue', { l, cls: 'w' }]], 'net', 1) + P.cts([['مقبوض (' + U.fmt(t.ns + t.np) + ')', h1, 'green', { l: l1 }], ['دين جديد (' + U.fmt(t.nb) + ')', h2, 'amber', { l: l2 }], ['ربح تقريبي', g.any ? h3 : '—', g.any && g.v < 0 ? 'red' : 'violet', { l: g.any ? l3 : 3 }]], 'tot'); };
/* What was written on people against what they paid. */
P.collect = (t) => P.share('الدين والسداد', [['دين جديد', t.b, 'amber', amt('USD', t.b)], ['دفعات', t.p, 'green', amt('USD', t.p)]], 'col');
const slotList = (sel) => [...sel.list.map((x) => ({ at: x.at, k: 'cash', s: x })), ...sel.rows.filter((e) => !e.invoiceId).map((e) => ({ at: e.createdAt, k: e.type === 'payment' ? 'pay' : 'debt', e })), ...[...new Set(sel.rows.map((e) => e.invoiceId).filter(Boolean))].map((id) => D.ops.invoice(id)).filter(Boolean).map((v) => ({ at: v.createdAt, k: 'invoice', v }))].sort((a, b) => (a.at < b.at ? 1 : -1));
P.slotList = slotList;
UI.view('stats', {
  tone: 'cyan', state: () => ({ per: 'month', at: Date.now(), sel: -1, n: 8 }),
  render(_p, s) {
    const r = read(s), t = r.t, sel = s.sel >= 0 ? r.all[s.sel] : null, net = U.round2(t.b - t.p), rate = t.b ? Math.round(t.p / t.b * 100) : 0, g = P.gain(t), picked = sel ? slotList(sel) : [];
    const top = S.data.clients.map((c) => ({ c, v: L.toUsd(L.of(c.id).due) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.c);
    return P.bar('التقارير') +
      P.sc(P.reportSeg(s) + P.reportStep(s, r.last) + (r.here ? '' : UI.note('', 'جارٍ جمع أرقام الأشهر السابقة.')) +
        P.reportTiles(r) + P.collect(t) +
        '<section class="card pad" data-k="chart"><div class="ch"><b>' + { day: 'خلال اليوم', week: 'خلال الأسبوع', month: 'يومًا بيوم', year: 'شهرًا بشهر' }[s.per] + '</b>' + P.reportKeys + '</div>' + P.reportChart(r, s, C.room(58), 176) + '<small class="cap">' + (t.nb + t.np + t.ns ? 'الارتفاع حسب القيمة بالدولار. اضغط أي عمود لعرض حركاته.' : 'لا حركات في هذه الفترة.') + '</small></section>' +
        P.facts([['تحصيل الدين', t.b ? '<span class="' + (rate >= 70 ? 'go' : rate < 35 ? 'badt' : 'waitt') + '">' + rate + '%</span>' : '—', 'rate'], [net > 0 ? 'زاد الدين' : net < 0 ? 'نقص الدين' : 'الدين', net ? amt('USD', Math.abs(net), net > 0 ? 'waitt' : 'go') : 'دون تغيير'], ['الربح', '<span class="no">' + g.note + '</span>']]) +
        (sel ? sec(sel.full, '<button type="button" class="lnk" data-act="st-clear">إخفاء</button>') + (picked.length ? '<div data-k="selsum">' + P.facts([['مقبوض (' + U.fmt(sel.ns + sel.np) + ')', '<span class="go">' + pair(sel.taken, { sep: '&nbsp;&nbsp;' }) + '</span>'], ['دين جديد (' + U.fmt(sel.nb) + ')', pair(sel.buy, { sep: '&nbsp;&nbsp;' })]]) + '</div>' + UI.strips(picked.slice(0, s.n).map((x) => P.saleLine(x)), 'sel') + (picked.length > s.n ? btn('عرض الباقي، ' + U.fmt(picked.length - s.n), 'st-more') : '') : '<p class="hint">لا حركات فيه.</p>') : '') +
        (r.all.goods.length ? sec('الأكثر بيعًا') + P.topGoods(r.all.goods, 6) : '') +
        (top.length ? sec('أعلى العملاء دينًا', '<button type="button" class="lnk" data-act="st-top">كل العملاء</button>') + P.clients(top, { k: 'top' }) : ''));
  }
});
C.on('stats', (i) => { const pg = UI.top(); if (pg?.name !== 'stats') return; pg.s.sel = pg.s.sel === i && UI.desk ? -1 : i; pg.s.n = 8; UI.now(); });
UI.on({
  'st-per': (d) => { const s = UI.top().s; s.per = d.v; s.at = Date.now(); s.sel = -1; UI.now(); }, 'st-clear': () => { UI.top().s.sel = -1; UI.now(); }, 'st-more': () => { UI.top().s.n += 60; UI.now(); },
  'st-top': () => UI.tab('clients', { s: { f: 'due', q: '', by: 'all_desc' } }),
  'st-move': (d) => { const s = UI.top().s, n = Number(d.n), x = new Date(s.at); if (s.per === 'day') x.setDate(x.getDate() + n); else if (s.per === 'week') x.setDate(x.getDate() + 7 * n); else if (s.per === 'year') x.setFullYear(x.getFullYear() + n); else { x.setDate(1); x.setMonth(x.getMonth() + n); } s.at = Math.min(+x, Date.now()); s.sel = -1; UI.now(); }
});
void row;
})();
