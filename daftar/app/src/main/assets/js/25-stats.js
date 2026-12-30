/* Daftar 2.0 — statistics: what was bought and paid in a period, slot by slot. All worked out from the ledger on this phone. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, UI = D.ui, P = D.parts, T = D.periods, C = D.chart;
const { ic, ico, ib, btn, amt, sec } = UI;
const HOURS = ['12 ليلًا', '4 صباحًا', '8 صباحًا', '12 ظهرًا', '4 عصرًا', '8 مساءً'], H2 = ['12 ل', '4 ص', '8 ص', '12 ظ', '4 م', '8 م'], M2 = ['ك2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت1', 'ت2', 'ك1'];
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function slots(per, at) {
  const d = new Date(at), out = [], push = (a, b, label, full) => out.push({ from: +a, to: +b, label, full }), day = (a, label) => push(a, add(a, 1), label, U.DAYS[a.getDay()] + ' ' + a.getDate() + ' ' + U.MONTHS[a.getMonth()]);
  if (per === 'day') { const s = day0(d); for (let h = 0; h < 24; h += 4) { const a = new Date(s), b = new Date(s); a.setHours(h); b.setHours(h + 4); push(a, b, H2[h / 4], 'من ' + HOURS[h / 4] + ' إلى ' + HOURS[(h / 4 + 1) % 6]); } }
  else if (per === 'week') { const e = day0(d); for (let i = 6; i >= 0; i--) { const a = add(e, -i); day(a, U.DAYS[a.getDay()].replace(/^ال/, '')); } }
  else if (per === 'year') for (let m = 0; m < 12; m++) push(new Date(d.getFullYear(), m, 1), new Date(d.getFullYear(), m + 1, 1), M2[m], U.MONTHS[m] + ' ' + d.getFullYear());
  else { const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); for (let i = 1; i <= n; i++) day(new Date(d.getFullYear(), d.getMonth(), i), String(i)); }
  return T.fill(out);
}
const title = (per, at) => { const d = new Date(at); return per === 'day' ? U.DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + U.MONTHS[d.getMonth()] : per === 'week' ? 'سبعة أيام حتى ' + d.getDate() + ' ' + U.MONTHS[d.getMonth()] : per === 'year' ? 'سنة ' + d.getFullYear() : U.MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
const usd = (v) => amt('USD', U.round2(v));
UI.view('stats', {
  state: () => ({ per: 'month', at: Date.now(), sel: -1, n: 8 }),
  render(_p, s) {
    const all = slots(s.per, s.at), t = T.sum(all), last = all[all.length - 1].to > Date.now(), sel = s.sel >= 0 ? all[s.sel] : null, net = U.round2(t.b - t.p), rate = t.b ? Math.round(t.p / t.b * 100) : 0;
    const top = S.data.clients.map((c) => ({ c, v: L.toUsd(L.of(c.id).due) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.c), picked = sel ? sel.rows.slice().sort((a, b) => L.compare(b, a)) : [];
    return P.bar('الإحصائيات', { main: true }) +
      P.sc(UI.seg('st-per', [['day', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر'], ['year', 'السنة']], s.per, { k: 'per' }) +
        '<div class="stepper" data-k="step">' + ib('right', 'st-move', 'الفترة السابقة', { d: { n: -1 } }) + '<b class="card">' + title(s.per, s.at) + '</b>' + ib('left', 'st-move', 'الفترة التالية', { d: { n: 1 }, off: last }) + '</div>' +
        '<section class="card hero" data-k="net"><div class="hh">' + ico(net > 0 ? 'up' : 'dn', net > 0 ? '' : 'g') + '<div class="tx"><small>' + (net > 0 ? 'زاد الدين خلال الفترة' : net < 0 ? 'نقص الدين خلال الفترة' : 'لم يتغير الدين خلال الفترة') + '</small><b class="net" style="--n:' + (U.fmt(Math.abs(net)).length + 1) + '">' + usd(Math.abs(net)) + '</b></div><div class="rate" data-k="rate"><b class="' + (!t.b ? 'no' : rate >= 70 ? 'go' : rate < 35 ? 'badt' : 'waitt') + '">' + (t.b ? rate + '%' : '—') + '</b><small>نسبة التحصيل</small></div></div></section>' +
        P.sums([['مشتريات', t.buy, '', U.fmt(t.nb)], ['دفعات', t.pay, 'go', U.fmt(t.np)]], { k: 'tot' }) +
        '<section class="card pad" data-k="chart"><div class="ch"><b>' + { day: 'الحركة خلال اليوم', week: 'الحركة خلال الأسبوع', month: 'الحركة اليومية للشهر', year: 'الحركة الشهرية للسنة' }[s.per] + '</b><span><i class="kb"></i>مشتريات</span><span><i class="kp"></i>دفعات</span></div>' + C.bars(all, { name: 'stats', w: C.room(58), h: 176, sel: s.sel, alt: 'مشتريات ودفعات ' + title(s.per, s.at) }) + '<small class="cap">' + (t.nb + t.np ? 'الارتفاع بالدولار حسب السعر وقتها. اضغط على أي عمود لترى حركاته.' : 'لا حركات في هذه الفترة.') + '</small></section>' +
        (sel ? sec(sel.full, '<button type="button" class="lnk" data-act="st-clear">إخفاء</button>') + (picked.length ? P.sums([['مشتريات', sel.buy, '', U.fmt(sel.nb)], ['دفعات', sel.pay, 'go', U.fmt(sel.np)]], { k: 'selsum' }) + P.ops(picked.slice(0, s.n), { k: 'sel', date: s.per === 'year' }) + (picked.length > s.n ? btn('عرض الباقي، ' + U.fmt(picked.length - s.n), 'st-more') : '') : '<p class="hint">لا حركات فيه.</p>') : '') +
        (top.length ? sec('أعلى العملاء دينًا', '<button type="button" class="lnk" data-act="st-top">كل العملاء</button>') + P.clients(top, { k: 'top' }) : ''));
  }
});
C.on('stats', (i) => { const pg = UI.top(); if (pg?.name !== 'stats') return; pg.s.sel = i; pg.s.n = 8; UI.now(); });
UI.on({
  'st-per': (d) => { const s = UI.top().s; s.per = d.v; s.at = Date.now(); s.sel = -1; UI.now(); }, 'st-clear': () => { UI.top().s.sel = -1; UI.now(); }, 'st-more': () => { UI.top().s.n += 60; UI.now(); },
  'st-top': () => UI.tab('clients', { s: { f: 'due', q: '', by: 'all_desc' } }),
  'st-move': (d) => { const s = UI.top().s, n = Number(d.n), x = new Date(s.at); if (s.per === 'day') x.setDate(x.getDate() + n); else if (s.per === 'week') x.setDate(x.getDate() + 7 * n); else if (s.per === 'year') x.setFullYear(x.getFullYear() + n); else { x.setDate(1); x.setMonth(x.getMonth() + n); } s.at = Math.min(+x, Date.now()); s.sel = -1; UI.now(); }
});
void ic;
})();
