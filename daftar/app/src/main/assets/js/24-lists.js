/* Daftar 2.2 — held records, shop shortages, the exchange rate, and the payment log. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, esc = U.esc;
const { ic, ico, ib, btn, amt, pair, fld, row, list, strips, sec } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1];

/* ---- held records ---- */
const KIND = { purchase: ['دين', 'debt', 'b'], payment: ['دفعة', 'pay', 'g'], note: ['ملاحظة', 'note', 'a'] };
UI.view('deferred', {
  tone: 'blue',
  render() {
    const a = S.data.deferred, w = D.sync.waitingPayments();
    return P.bar('المؤجل', { end: btn('إضافة', 'deferred-new', { cls: 'ink sm', ic: 'plus' }) }) +
      P.sc((w.length ? sec('دفعات بانتظار الاتصال') + strips(w.map((x) => row({ k: x.key, lead: ico('cloudUp', 'a'), t: esc(O.client(x.clientId)?.name || ''), s: P.when(x.startedAt), m: amt(x.currency, x.amount) })), 'w') + '<p class="hint">تُخصم من الدين تلقائيًا عند عودة الاتصال. لا تسجّلها مرة ثانية.</p>' + (a.length ? sec('محفوظ لوقت لاحق') : '') : '') +
        (a.length ? '<p class="hint" data-k="why">محفوظة لتسجّلها لاحقًا، ولا تدخل في الحسابات قبل اعتمادها.</p>' + strips(a.map((x) => { const k = KIND[x.type] || KIND.note, c = O.client(x.clientId), who = c?.name || x.clientName, only = x.type === 'note' && !who; return row({ k: x.id, act: 'deferred-open', d: { id: x.id }, cls: 'cl' + (UI.isFresh(x.id) ? ' fresh' : ''), lead: ico(k[1], k[2]), t: esc(only ? x.note : who || 'بدون عميل'), s: k[0] + '، ' + (x.note && !only ? esc(x.note) + '، ' : '') + U.dayName(x.createdAt), m: x.amount ? amt(x.currency, U.num(x.amount)) : '', end: ic('left', 'chev') }); }), 'a') : w.length ? '' : '<div class="card">' + UI.empty('clock', 'لا يوجد شيء مؤجل', 'عند الازدحام احفظ المبلغ هنا، ثم سجّله على العميل لاحقًا.', btn('إضافة مؤجل', 'deferred-new', { cls: 'ink', ic: 'plus' })) + '</div>'));
  }
});
P.deferredKind = (x) => KIND[x.type] || KIND.note;
P.deferredBody = (x) => { const c = O.client(x.clientId), k = P.deferredKind(x); return (x.amount ? '<div class="big">' + ico(k[1], k[2]) + amt(x.currency, x.amount) + '</div>' : '<p class="say strong">' + esc(x.note) + '</p>') + P.facts([x.amount ? ['العميل', esc(c?.name || x.clientName || 'لم يُحدد')] : null, x.amount && x.note ? ['البيان', esc(x.note)] : null, ['حُفظت', P.when(x.createdAt)], ['سجّلها', esc(x.createdBy || '')]]); };
P.deferredDo = (x, v) => {
  if (v === 'del') { const r = O.removeDeferred(x.id); UI.now(); if (r.ok) UI.toast('حُذف من المؤجل', { action: 'تراجع', run: () => { r.undo(); UI.now(); } }); }
  else if (v === 'go') P.record(x.type, { id: O.client(x.clientId)?.id, amount: x.amount, cur: U.CURS.includes(x.currency) ? x.currency : undefined, note: x.type === 'payment' ? '' : x.note, deferredId: x.id });
};
P.deferredForm = () => {
  const h = UI.sheet({
    title: 'إضافة مؤجل', state: { type: 'purchase', cur: L.mainCurrency(), v: { amount: '', note: '' }, client: '', err: '' },
    render: (s) => '<form class="form" data-form="deferred" id="dfform">' + UI.seg('df-type', [['purchase', 'دين'], ['payment', 'دفعة'], ['note', 'ملاحظة']], s.type) + '<button type="button" class="fld noter" data-act="df-client">' + ic('user') + '<span class="' + (s.client ? '' : 'ph') + '">' + (s.client ? esc(O.client(s.client)?.name || '') : 'العميل، اختياري') + '</span></button>' +
      (s.type === 'note' ? '' : '<div class="rowf">' + fld('amount', { ic: 'tag', ph: 'المبلغ', v: s.v.amount, mode: 'decimal' }) + P.curSeg('df-cur', s.cur, s.type === 'payment' ? (s.client ? L.of(s.client).due : L.totals()) : null) + '</div>') + fld('note', { ic: 'pencil', ph: s.type === 'note' ? 'اكتب الملاحظة' : 'البيان، اختياري', v: s.v.note, max: 200 }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + '</form>',
    foot: () => btn('حفظ في المؤجل', '', { submit: true, form: 'dfform', cls: 'ink', ic: 'check' })
  });
  h.keep = () => { for (const x of UI.$('form', h.el).elements) if (x.name) h.s.v[x.name] = x.value; };
  h.save = () => { h.keep(); const r = O.addDeferred({ type: h.s.type, clientId: h.s.client, amount: h.s.v.amount, currency: h.s.cur, note: h.s.v.note }); if (!r.ok) { h.s.err = r.error; h.update(); D.native.haptic('bad'); return; } h.close(); D.native.haptic('ok'); UI.glow(r.item.id); UI.toast('حُفظ في المؤجل', { good: true }); UI.refresh(); };
};
UI.form({ deferred: () => topSheet().save() });
UI.on({
  'deferred-new': () => P.deferredForm(), 'df-type': (d) => { const h = topSheet(); h.keep(); h.s.type = d.v; h.s.err = ''; h.update(); }, 'df-cur': (d) => { const h = topSheet(); h.keep(); h.s.cur = d.v; h.update(); },
  'df-client': () => { const h = topSheet(); h.keep(); P.pick({ title: 'على حساب أي عميل؟', onPick: (c) => { h.s.client = c.id; h.update(); } }); },
  'deferred-open': async (d) => {
    const x = S.data.deferred.find((q) => q.id === d.id), pg = UI.top(); if (!x) return; if (pg.wide && pg.name === 'deferred') { pg.s.sel = x.id; UI.now(); return; }
    const h = UI.sheet({ title: x.type === 'purchase' ? 'دين مؤجل' : x.type === 'payment' ? 'دفعة مؤجلة' : 'ملاحظة', render: () => P.deferredBody(x) + '<div class="two">' + (x.type === 'note' ? btn('إغلاق', 'sheet-close') : btn('اعتماد', 'sheet-pick', { cls: 'ink', ic: 'check', d: { v: 'go' } })) + btn('حذف', 'sheet-pick', { cls: 'badl', ic: 'trash', d: { v: 'del' } }) + '</div>' });
    P.deferredDo(x, await h.value);
  },
  'deferred-do': (d) => { const x = S.data.deferred.find((q) => q.id === d.id); if (x) P.deferredDo(x, d.v); }
});

/* ---- shop shortages ---- */
const ST = { needed: ['ناقص', 'wait'], ordered: ['تم الطلب', 'blue'], bought: ['تم الشراء', 'good'] };
/* One missing thing; "end" replaces the word for its state. */
P.shortLine = (x, end) => '<div class="shr' + (x.status === 'bought' ? ' done' : '') + (UI.isFresh(x.id) ? ' fresh' : '') + '" data-k="' + x.id + '"><button type="button" class="chk" role="checkbox" aria-checked="' + (x.status === 'bought') + '" aria-label="تم شراء ' + esc(x.name) + '" data-act="sh-check" data-id="' + x.id + '">' + ic('check') + '</button><button type="button" class="tx" data-act="sh-open" data-id="' + x.id + '"><b>' + esc(x.name) + '</b><small>' + (x.qty ? esc(x.qty) + '، ' : '') + (x.createdBy ? esc(x.createdBy) + '، ' : '') + U.dayName(x.createdAt) + '</small></button>' + (end === undefined ? '<button type="button" class="tag ' + ST[x.status][1] + '" data-act="sh-open" data-id="' + x.id + '">' + ST[x.status][0] + '</button>' : end) + '</div>';
P.shortForm = (s) => '<form class="addrow" data-form="shortage" data-k="add">' + fld('name', { id: 'sh-name', ph: 'اسم البضاعة', v: s.name, max: 80 }) + fld('qty', { id: 'sh-qty', ph: 'الكمية', v: s.qty, max: 40 }) + '<button type="submit" class="btn ink" aria-label="إضافة">' + ic('plus') + '</button></form>';
UI.view('shortages', {
  tone: 'amber',
  state: () => ({ name: '', qty: '' }),
  render(_p, s) {
    const a = S.data.shortages, by = (k) => a.filter((x) => x.status === k), open = a.filter((x) => x.status !== 'bought');
    const group = (t, rows, end) => (rows.length ? sec(t, end || '<small>' + U.fmt(rows.length) + '</small>') + list(rows.map((x) => P.shortLine(x))) : '');
    return P.bar('نواقص المحل', { sub: open.length ? U.count(open.length, 'صنف واحد بحاجة للمتابعة', 'صنفان بحاجة للمتابعة', 'أصناف بحاجة للمتابعة', 'صنفًا بحاجة للمتابعة') : '', end: a.length ? ib('share', 'sh-share', 'مشاركة القائمة') + ib('file', 'sh-pdf', 'تصدير PDF') : '' }) +
      P.sc(P.shortForm(s) + (a.length > open.length ? P.tally(a.length - open.length, a.length, 'تم شراؤها (' + U.fmt(a.length - open.length) + ' من ' + U.fmt(a.length) + ')') : '') + (a.length ? group('ناقص', by('needed')) + group('تم الطلب', by('ordered')) + group('تم الشراء', by('bought'), '<button type="button" class="lnk" data-act="sh-clear">مسحها من القائمة</button>') : '<div class="card">' + UI.empty('clip', 'لا توجد نواقص', 'اكتب اسم البضاعة في الأعلى فور ملاحظة نقصها.') + '</div>'));
  }
});
UI.form({ shortage: (v, f) => { const r = O.addShortage(v.name, v.qty); if (!r.ok) { UI.toast(r.error, { bad: true }); UI.$('[name=name]', f).focus(); return; } UI.glow(r.item.id); D.native.haptic('ok'); UI.$('[name=name]', f).value = ''; UI.$('[name=qty]', f).value = ''; UI.now(); UI.$('[name=name]', f).focus(); } });
const shareList = () => { const a = S.data.shortages.filter((x) => x.status !== 'bought'); return 'نواقص ' + S.data.shop.name + '، ' + U.dmy(new Date()) + '\n' + a.map((x, i) => i + 1 + '. ' + x.name + (x.qty ? ' (' + x.qty + ')' : '') + (x.status === 'ordered' ? '، تم الطلب' : '')).join('\n'); };
UI.on({
  'sh-check': (d) => { const x = S.data.shortages.find((q) => q.id === d.id), was = x.status; O.setShortage(d.id, was === 'bought' ? 'needed' : 'bought'); D.native.haptic('tick'); UI.now(); },
  'sh-open': async (d) => { const x = S.data.shortages.find((q) => q.id === d.id); const v = await UI.choose({ title: esc(x.name), cur: x.status, list: [{ v: 'needed', t: 'ناقص', ic: 'alert', box: 'a' }, { v: 'ordered', t: 'تم الطلب', ic: 'clock' }, { v: 'bought', t: 'تم الشراء', ic: 'check', box: 'g' }, { v: 'del', t: 'حذف من القائمة', tone: 'badt', ic: 'trash' }] }); if (v === 'del') { const r = O.removeShortage(d.id); UI.now(); UI.toast('حُذف ' + x.name, { action: 'تراجع', run: () => { r.undo(); UI.now(); } }); } else if (v) { O.setShortage(d.id, v); UI.now(); } },
  'sh-move': (d) => { O.setShortage(d.id, d.v); D.native.haptic('tick'); UI.glow(d.id); UI.now(); },
  'sh-clear': () => { const r = O.clearBought(); UI.now(); UI.toast('مُسحت المشتراة', { action: 'تراجع', run: () => { r.undo(); UI.now(); } }); },
  'sh-share': () => { if (!S.data.shortages.some((x) => x.status !== 'bought')) { UI.toast('لا توجد نواقص حالية'); return; } D.native.share('نواقص ' + S.data.shop.name, shareList()); },
  'sh-pdf': async () => { const b = S.data.shortages.filter((x) => x.status === 'bought').length; const v = b ? await UI.choose({ title: 'تصدير النواقص PDF', list: [{ v: 'open', t: 'النواقص الحالية', s: 'الناقص وما تم طلبه', ic: 'file' }, { v: 'all', t: 'القائمة كاملة', s: 'مع ما تم شراؤه', ic: 'list' }] }) : 'open'; if (v) D.exports.shortages(v === 'all'); }
});

/* ---- exchange rate ---- */
UI.view('rates', {
  tone: 'cyan', cls: 'duo',
  state: () => ({ v: null, err: '' }),
  render(_p, s) {
    const r = S.data.rates, pin = r.manual === true, old = !pin && D.native.rateAge() > 48, tile = (c, tone) => { const has = S.hasRate(c), [h, l] = P.money({ [c]: has ? S.rate(c) : 0 }, { zero: c }); return ['الدولار ' + (c === 'SYP' ? 'بالسوري' : 'بالتركي'), has ? h : 'غير مسجّل', tone, { l: has ? l : 9 }]; };
    const field = (c) => fld(c, { pre: c === 'SYP' ? 'الدولار بالسوري' : 'الدولار بالتركي', ph: '—', v: s.v ? s.v[c] : S.hasRate(c) ? U.qty(S.rate(c)) : '', mode: 'decimal', after: U.CUR[c].sym, bad: !!s.err });
    return P.bar('سعر الصرف', { end: pin ? '' : ib('refresh', 'rate-refresh', 'تحديث السعر الآن') }) +
      P.sc(P.cts([tile('SYP', 'blue'), tile('TRY', 'violet')], 'fx') +
        P.cols2([P.facts([['الحالة', pin ? '<span class="waitt">مثبّت يدويًا</span>' : '<span class="go">يتحدّث تلقائيًا</span>'], [pin ? 'ثُبّت' : 'آخر تحديث', r.updatedAt ? P.when(r.updatedAt) : 'لم يُسجّل بعد'], ['المصدر', esc(r.source || 'غير محدد')]]) +
        (!pin && r.shut ? UI.note('wait', 'مصدر السعر التلقائي متوقف حاليًا. اكتب سعر اليوم في الأسفل وثبّته.') : old ? UI.note('wait', 'السعر قديم. حدّثه أو ثبّت سعرك قبل التسجيل.') : '') +
        (pin ? btn('إلغاء التثبيت', 'rate-unlock', { ic: 'unlock' }) : UI.desk ? btn('تحديث السعر الآن', 'rate-refresh', { ic: 'refresh' }) : '') +
        sec('السعر اليدوي') + '<form class="form" data-form="rate-page">' + field('SYP') + field('TRY') + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + btn('حفظ وتثبيت', '', { submit: true, cls: 'ink', ic: 'check' }) + '</form>' +
        (!pin && S.hasRate('SYP') && S.rate('SYP') < 1000 ? '<p class="hint">السعر بالليرة السورية الجديدة، بعد حذف الصفرين. إذا كنت تسجّل بالقديمة فثبّت سعرها هنا.</p>' : ''),
        list([UI.toggle('rate-try', S.data.settings.tryPurchases, 'تسجيل جديد بالليرة التركية', 'بدونه تبقى الأرصدة التركية القديمة للدفع والتحويل', null, '₺')]) +
        sec('رسالة السعر') + '<div class="card pad"><p class="msg">' + esc(O.rateMessage()) + '</p></div><div class="two">' + btn('نسخ', 'rate-copy', { ic: 'copy' }) + btn('مشاركة', 'rate-share', { ic: 'share' }) + '</div>']));
  }
});
UI.form({ 'rate-page': (v) => { const pg = UI.top(), r = O.setRates(v); pg.s.err = r.ok ? '' : r.error; pg.s.v = r.ok ? null : v; document.activeElement?.blur(); UI.now(); if (r.ok) { D.native.haptic('ok'); UI.toast('ثُبّت السعر: ' + O.rateLine(), { good: true }); } } });
UI.on({
  'rate-try': () => { const s = S.data.settings; s.tryPurchases = !s.tryPurchases; L.changed(); S.touch(); D.native.haptic('tick'); UI.now(); },
  'rate-refresh': async () => { const r = await D.native.refreshRate(true); UI.now(); UI.toast(r.ok ? 'السعر الآن ' + O.rateLine() : r.error, { good: r.ok, bad: !r.ok }); },
  'rate-unlock': () => { O.unlockRate(); UI.now(); UI.toast('أُلغي التثبيت ويمكن تحديث السعر الآن', { action: 'تحديث', run: () => UI.acts['rate-refresh']() }); },
  'rate-copy': () => { D.native.copy(O.rateMessage()); UI.toast('نُسخت رسالة السعر', { good: true }); }, 'rate-share': () => D.native.share('سعر الصرف', O.rateMessage())
});

/* ---- payment log ---- */
/* The payments of the last month, or those before it; which of them count, and what they come to. */
P.payments = (tab) => { const cut = Date.now() - 30 * 864e5, a = S.data.entries.filter((e) => e.type === 'payment' && !L.isFx(e) && (tab === 'recent' ? L.at(e) >= cut : L.at(e) < cut)).sort((x, y) => L.compare(y, x)), good = new Set(L.counted()); return { a, good, sum: (rows) => { const t = L.blank(); for (const e of rows) if (good.has(e) && e.originalCurrency in t) t[e.originalCurrency] = U.round2(t[e.originalCurrency] + U.num(e.originalAmount)); return t; } }; };
UI.view('paylog', {
  tone: 'green',
  state: () => ({ tab: 'recent', n: 60 }),
  render(_p, s, pg) {
    const { a, good, sum: total } = P.payments(s.tab), sum = total(a);
    pg.more = a.length > s.n ? () => { s.n += 80; UI.now(); } : null; const days = []; for (const e of a.slice(0, s.n)) { const k = U.entryDay(e); let g = days[days.length - 1]; if (!g || g.k !== k) days.push((g = { k, at: U.entryDate(e), rows: [] })); g.rows.push(e); }
    return P.bar('سجل الدفعات') +
      P.sc(UI.seg('pl-tab', [['recent', 'آخر 30 يومًا'], ['archive', 'الأرشيف']], s.tab, { k: 'tabs' }) + (a.length ? P.sumline(U.count(a.length, 'دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة') + ' بمجموع', pair(sum, { cls: 'go', sep: '&nbsp;&nbsp;' })) + days.map((g) => '<div class="dayh" data-k="h' + g.k + '"><b>' + U.dayName(g.at) + '</b><bdi dir="ltr">' + U.dmy(g.at) + '</bdi></div>' + P.ops(g.rows, { k: 'd' + g.k, off: (e) => !good.has(e) })).join('') : '<div class="card">' + UI.empty('wallet', s.tab === 'recent' ? 'لا دفعات في آخر 30 يومًا' : 'الأرشيف فارغ', s.tab === 'recent' ? '' : 'تنتقل الدفعة إلى هنا بعد 30 يومًا، ولا يُحذف أي سجل.') + '</div>'));
  }
});
UI.on({ 'pl-tab': (d) => { const pg = UI.top(); pg.s.tab = d.v; pg.s.n = 60; UI.now(); UI.$('.sc', pg.el).scrollTop = 0; } });
})();
