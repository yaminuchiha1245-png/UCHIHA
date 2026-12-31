/* Daftar 2.0 — recording a purchase or a payment, and the details of one record. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, esc = U.esc;
const { ic, btn, amt, pair, fld } = UI;

/* The number pad: digits, a decimal point and a delete key. */
P.keys = () => '<div class="keys" data-nodrag="1">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => '<button type="button" data-key="' + k + '"' + (k === 'del' ? ' class="op" aria-label="مسح"' : '') + '>' + (k === 'del' ? ic('back') : k) + '</button>').join('') + '</div>';
P.typeKey = (x, k) => {
  if (k === 'clear') return ''; if (k === 'del') return x.slice(0, -1);
  if (k === '.') return x.includes('.') ? x : (x || '0') + '.'; if (!/^\d$/.test(k) || /\.\d\d$/.test(x)) return x;
  if (x === '0') return k; return x.replace('.', '').length >= 9 ? x : x + k;
};
const shown = (x) => { if (!x) return '0'; const [a, b] = x.split('.'); return Number(a || 0).toLocaleString('en-US') + (b === undefined ? '' : '.' + b); };
P.shown = shown;
const plain = (n) => String(U.round2(n)).replace(/\.0+$/, '');

const inDebt = (c) => L.owes(L.of(c.id).due), owed = (id) => ['SYP', 'USD'].find((k) => L.of(id).due[k] > 0);
/* Opens the form. Without a customer the list of customers comes first. */
P.record = (kind, o) => {
  o = o || {}; const pay = kind === 'payment';
  if (!S.can(pay ? 'payment' : 'purchase')) { UI.toast('حسابك لا يسمح بهذا التسجيل.', { bad: true }); return; }
  if (!S.data.clients.length) { UI.toast('أضف عميلًا أولًا'); P.clientForm({ then: (c) => P.record(kind, { ...o, id: c.id }) }); return; }
  /* Liras are not paid any more: a balance that is only in them is turned into dollars first. */
  const open = (c) => { if (pay && !owed(c.id) && L.of(c.id).due.TRY > 0) { if (S.storeOwner()) P.fx(c.id); else UI.toast('رصيده تركي قديم. يحوّله صاحب المحل إلى دولار أولًا.', { long: true }); return; }
    const was = o.amount && S.past(o.amount, o.cur); go1(c, was || (o.cur === 'TRY' ? {} : { amount: o.amount, cur: o.cur })); }, go1 = (c, v) => UI.go('record', { kind, id: c.id, x: v.amount ? plain(v.amount) : '', cur: v.cur, note: o.note || '', deferredId: o.deferredId, key: (pay ? 'payment:' : 'purchase:') + U.uuid() });
  if (o.id) { open(O.client(o.id)); return; }
  P.pick({ title: pay ? 'دفعة من أي عميل؟' : 'دين على أي عميل؟', noAdd: pay, filter: pay ? inDebt : null, onPick: open });
};
UI.on({
  record: (d) => P.record(d.kind, { id: d.id })
});

UI.view('record', {
  tone: 'blue', cls: 'rec', quiet: true, dialog: true,
  state: (p) => { const due = p.id ? L.of(p.id).due : {}, main = L.mainCurrency(); let cur = p.cur; if (!cur) cur = p.kind === 'payment' ? (due[main] > 0 ? main : owed(p.id) || main) : main; return { x: p.x || '', cur, note: p.note || '', noting: false, err: '' }; },
  render(p, s) {
    const c = O.client(p.id); if (!c) return P.bar('تسجيل') + P.sc(UI.empty('users', 'هذا العميل لم يعد موجودًا'));
    const pay = p.kind === 'payment', edit = !!p.edit, v = U.num(s.x), l = L.of(c.id), free = pay ? D.sync.free(c.id, s.cur) : 0, f = L.flags(c), over = pay && v > free, big = shown(s.x);
    let info;
    if (pay) info = !v ? 'دينه بهذه العملة <b>' + amt(s.cur, free) + '</b>' : over ? '<span class="badt">أكبر من دينه ' + amt(s.cur, free) + '</span>' : v === free ? '<span class="go">يسدد كامل دينه بهذه العملة</span>' : 'الدين بعد الدفعة <b>' + amt(s.cur, U.round2(free - v)) + '</b>';
    else { const add = v && !edit ? S.convert(v, s.cur) : null, usd = add ? U.round2(f.usd + add.usd) : 0; info = !v ? 'دينه بهذه العملة <b>' + amt(s.cur, l.due[s.cur]) + '</b>' : edit ? 'يُحفظ المبلغ الجديد مكان القديم' : 'الدين بعد التسجيل <b>' + amt(s.cur, U.round2(l.due[s.cur] + v)) + '</b>' + (f.limit && usd > f.limit ? '<span class="tag bad">فوق السقف</span>' : ''); }
    return P.bar(edit ? 'تعديل الدين' : pay ? 'تسجيل دفعة' : 'تسجيل دين', { x: true, end: !pay && !edit ? btn('بالباركود', 'to-invoice', { cls: 'sm', ic: 'barcode' }) : '' }) +
      '<div class="recb" data-k="b"><button type="button" class="card row cust" data-act="rec-client"' + (edit ? ' disabled' : '') + '>' + P.avatar(c, f) + '<span class="tx"><b>' + esc(c.name) + '</b><small>' + 'الرصيد ' + pair(L.live(l.due), { sep: '&nbsp;&nbsp;' }) + '</small></span>' + (edit ? '' : '<span class="swap">تغيير</span>') + '</button>' +
      '<div class="card amtbox' + (pay ? ' pay' : '') + (over ? ' over' : '') + (P.curs(s.cur).length > 2 ? ' tri' : '') + '"><small>' + (pay ? 'المبلغ المدفوع' : 'المبلغ') + '</small><div class="av1"><div class="val' + (s.x ? '' : ' none') + '" style="--n:' + Math.max(5, big.length) + '"><bdi dir="ltr">' + big + '<u></u></bdi></div>' + P.curSeg('rec-cur', s.cur) + '</div><p class="info">' + info + '</p></div>' +
      (pay ? btn('تسديد كامل الدين ' + amt(s.cur, free), 'rec-all', { cls: 'gol', ic: 'done', off: !(free > 0) || v === free }) : s.noting ? fld('note', { id: 'rec-note', ic: 'pencil', ph: 'البيان، مثل: خبز وسكر', v: s.note, on: 'rec-note', max: 200, clear: true }) : '<button type="button" class="fld noter" data-act="rec-noting">' + ic('pencil') + '<span class="' + (s.note ? '' : 'ph') + '">' + (s.note ? esc(s.note) : 'البيان، ماذا اشترى؟ (اختياري)') + '</span></button>') +
      '<div class="sugg" data-k="sugg">' + (pay ? '' : P.suggest(s.note).map((t) => '<button type="button" class="chip" data-act="rec-sug" data-t="' + esc(t) + '">' + esc(t) + '</button>').join('')) + '</div>' +
      P.keys() + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') +
      btn(edit ? 'حفظ التعديل' : (pay ? 'تسجيل الدفعة' : 'تسجيل الدين') + (v && !over ? ' ' + amt(s.cur, v) : ''), 'rec-save', { cls: pay ? 'go' : 'ink', ic: edit ? 'check' : pay ? 'pay' : 'debt', off: !(v > 0) || over, k: 'save' }) + '</div>';
  },
  key: (k, pg) => { if (k === 'Enter') { UI.$('[data-act=rec-save]', pg.el)?.click(); return; } const s = pg.s; if (document.activeElement?.id === 'rec-note') document.activeElement.blur(); s.err = ''; s.x = P.typeKey(s.x, k); UI.now(); },
  back: (pg) => { const s = pg.s; if (pg.p.edit || !(U.num(s.x) > 0) || pg.leaving) return false; UI.choose({ title: 'لم تُسجّل العملية بعد', list: [{ v: 'keep', t: 'متابعة الكتابة', ic: 'pencil' }, { v: 'later', t: 'حفظ في المؤجل', s: 'تسجّلها لاحقًا', ic: 'clock' }, { v: 'drop', t: 'خروج بدون حفظ', tone: 'badt', ic: 'exit' }] }).then((v) => { if (v === 'later') { O.addDeferred({ type: pg.p.kind, clientId: pg.p.id, amount: U.num(s.x), currency: s.cur, note: s.note }); UI.toast('حُفظت في المؤجل', { good: true }); } if (v === 'later' || v === 'drop') { pg.leaving = true; UI.back2(); } }); return true; }
});
/* Words this shop writes most often in "what did he buy", offered while typing there. */
let sugKey = '', sugList = [];
P.suggest = (q) => {
  if (sugKey !== String(S.data.entries.length)) { sugKey = String(S.data.entries.length); const m = new Map(); for (const e of S.data.entries.slice(-2500)) { const t = String(e.description || '').trim(); if (e.type !== 'purchase' || e.invoiceId || e.reversalOf || !t || t === 'شراء' || t.length > 26) continue; m.set(t, (m.get(t) || 0) + 1); } sugList = [...m].filter((x) => x[1] > 1).sort((a, b) => b[1] - a[1]).map((x) => x[0]); }
  const f = U.fold(q); return (f ? sugList.filter((t) => U.fold(t).includes(f) && U.fold(t) !== f) : sugList).slice(0, 7);
};
UI.input({ 'rec-note': (v) => { UI.top().s.note = v; UI.now(); } });
document.addEventListener('focusin', (e) => { if (e.target.id === 'rec-note') UI.top().el.classList.add('typing'); });
document.addEventListener('focusout', (e) => { if (e.target.id === 'rec-note') { const el = UI.top()?.el; setTimeout(() => { if (document.activeElement?.id === 'rec-note') return; el?.classList.remove('typing'); const pg = UI.top(); if (pg?.name === 'record' && pg.s.noting) { pg.s.noting = false; UI.now(); } }, 90); } });
UI.on({
  'rec-noting': () => { const pg = UI.top(); pg.s.noting = true; UI.now(); const i = UI.$('#rec-note', pg.el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); },
  'rec-cur': (d) => { const pg = UI.top(); pg.s.cur = d.v; pg.s.err = ''; UI.now(); },
  'rec-sug': (d) => { const pg = UI.top(), i = UI.$('#rec-note', pg.el); pg.s.note = d.t; if (i) { i.value = d.t; i.blur(); } UI.now(); },
  'rec-all': () => { const pg = UI.top(); pg.s.x = plain(D.sync.free(pg.p.id, pg.s.cur)); UI.now(); },
  'rec-client': () => { const pg = UI.top(), pay = pg.p.kind === 'payment'; P.pick({ title: 'تغيير العميل', noAdd: pay, filter: pay ? (c) => !!owed(c.id) : null, onPick: (c) => { pg.p.id = c.id; if (pay && !(L.of(c.id).due[pg.s.cur] > 0)) pg.s.cur = owed(c.id) || pg.s.cur; UI.now(); } }); },
  'to-invoice': () => { const pg = UI.top(); pg.leaving = true; UI.back2(); D.invoice.start(pg.p.id); },
  'rec-save': () => save(UI.top())
});
const needRate = (cur) => P.rateForm({ cur, text: 'سعر الصرف مطلوب لحساب السقف والتقارير.' });
async function save(pg) {
  const p = pg.p, s = pg.s, v = U.round2(s.x), c = O.client(p.id); if (!(v > 0) || !c) return;
  if (!S.hasRate(s.cur)) { if (!(await needRate(s.cur))) return; UI.now(); }
  if (p.edit) { const r = O.editPurchase(p.edit, { amount: v, currency: s.cur, description: s.note }); if (!r.ok) { s.err = r.error; UI.now(); D.native.haptic('bad'); return; } UI.glow(p.edit); UI.back2(); D.native.haptic('ok'); UI.toast('حُفظ التعديل: ' + U.moneyText(s.cur, v), { good: true }); return; }
  const pay = p.kind === 'payment', how = await P.auth(pay ? S.data.settings.requireBiometricPayment : S.data.settings.requireBiometricPurchase, pay ? 'تأكيد الدفعة' : 'تأكيد الدين'); if (!how) return;
  if (!pay) { finishPurchase(O.addPurchase({ clientId: c.id, amount: v, currency: s.cur, description: s.note, opKey: p.key, auth: how, deferredId: p.deferredId }), c, v, s.cur, () => { pg.leaving = true; UI.back2(); }, (e) => { s.err = e; UI.now(); }); return; }
  const r = await D.sync.pay({ clientId: c.id, amount: v, currency: s.cur, opKey: p.key, auth: how, deferredId: p.deferredId });
  if (UI.top() !== pg) { if (r.ok) UI.toast('سُجّلت دفعة ' + c.name, { good: true }); return; }
  if (r.ok) { UI.glow(r.entry.id); pg.leaving = true; UI.back2(); D.native.haptic('ok'); const left = L.of(c.id).due[s.cur]; UI.toast('دفعة ' + U.moneyText(s.cur, v) + ' من ' + c.name + (left > 0 ? '، بقي ' + U.moneyText(s.cur, left) : '، سُدّد دينه كاملًا'), { good: true, action: c.phone ? 'إرسال' : '', run: () => D.native.whatsapp(c.whatsappNumber || c.phone, P.receipt(c, v, s.cur)) }); return; }
  if (r.waiting) { pg.leaving = true; UI.back2(); D.native.haptic('bad'); UI.sheet({ title: 'الدفعة بانتظار الاتصال', render: () => '<p class="say">حفظنا دفعة ' + amt(s.cur, v) + ' من ' + esc(c.name) + ' على هذا الجهاز. تُخصم من دينه فور تأكيد السيرفر، وهذا يحدث تلقائيًا عند عودة الإنترنت. لا تسجّلها مرة ثانية.</p>' + btn('حسنًا', 'sheet-close', { cls: 'ink' }) }); return; }
  s.err = esc(r.error); D.native.haptic('bad'); if (r.needRate) needRate(); UI.now(); if (r.rejected) { p.key = 'payment:' + U.uuid(); D.sync.run({ quiet: true }); }
}
/* Shared by the form and held items: the row is marked, the phone taps, and there are a few seconds to take it back. */
function finishPurchase(r, c, v, cur, ok, bad) {
  if (!r.ok) { D.native.haptic('bad'); if (r.needRate) needRate(r.needRate); bad?.(r.error); return false; }
  const e = r.entry; D.sync.hold(e.id, 6000); UI.glow(e.id); UI.glow(c.id); ok?.(); D.native.haptic('ok');
  UI.toast(U.moneyText(cur, v) + ' على ' + c.name, { good: true, action: 'تراجع', run: () => { const x = O.removePurchase(e.id, { undo: true }); UI.toast(x.ok ? 'أُلغي التسجيل' : x.error, { bad: !x.ok }); UI.now(); } }); return true;
}
P.finishPurchase = finishPurchase;
P.receipt = (c, v, cur) => { const d = L.of(c.id).due, left = U.CURS.filter((k) => d[k] > 0).map((k) => U.moneyText(k, d[k])).join(' و '); return 'مرحبًا ' + c.name + '،\nوصلتنا دفعتك ' + U.moneyText(cur, v) + ' بتاريخ ' + U.dmy(new Date()) + '.\n' + (left ? 'الباقي عليك: ' + left + '.' : 'لم يبق عليك أي دين.') + '\n' + S.data.shop.name; };

/* ---- details of one record ---- */
const HOW = { biometric: 'بالبصمة', pin: 'بالرمز' };
UI.on({
  entry: (d) => {
    const e = O.entry(d.id); if (!e) return; if (L.isFx(e)) { P.fxDone(e); return; } if (e.invoiceId && O.invoice(e.invoiceId)) { UI.go('invoice', { id: e.invoiceId }); return; }
    const c = O.client(e.clientId), pay = e.type === 'payment', x = L.of(e.clientId).lines.find((q) => q.e.id === e.id), here = UI.top().name === 'client', edited = O.canRemove(e), taken = S.data.entries.some((q) => q.reversalOf === e.id);
    const state = x?.status === 'review' ? '<span class="badt">غير محتسبة: ' + (e.paymentRejectionReasonV195 ? 'رفضها السيرفر' : 'أكبر من الدين وقتها') + '</span>' : x?.status === 'pending' ? '<span class="waitt">بانتظار تأكيد السيرفر</span>' : e.syncError ? '<span class="badt">لم يقبلها السيرفر</span>' : S.linked() ? (e.cloudId ? 'على كل الأجهزة' : 'على هذا الجهاز، تُرفع عند الاتصال') : '';
    const then = e.originalCurrency === 'USD' ? 0 : U.num(e.originalCurrency === 'SYP' ? e.rateUsdSyp : e.rateUsdTry);
    const lock = e.archived || (S.data.entries.some((q) => q.id === e.reversalOf) ? true : false);
    UI.sheet({
      title: pay ? 'تفاصيل الدفعة' : e.type === 'opening' ? 'رصيد افتتاحي' : 'تفاصيل الدين',
      render: () => '<div class="big">' + P.opIcon(e) + amt(e.originalCurrency, e.originalAmount, pay ? 'go' : '') + '</div>' +
        P.facts([['العميل', esc(c?.name || '—')], ['البيان', L.describe(e) === (pay ? 'دفعة' : 'شراء') ? '' : esc(L.describe(e))], ['التاريخ', U.dmy(U.entryDate(e)) + '، ' + U.time(U.entryDate(e))], ['سجّلها', esc(e.createdBy || '')], x?.status === 'ok' ? ['الدين بعدها', amt(x.cur, x.after)] : null, then > 0 ? ['سعر الدولار وقتها', amt(e.originalCurrency, then)] : null, ['التأكيد', HOW[e.authMethod] || ''], ['الحالة', state]]) +
        '<div class="stackv">' + (here ? '' : btn('فتح سجل العميل', 'entry-client', { ic: 'user', d: { id: e.clientId } })) +
        (pay ? (c?.phone ? btn('إرسال إيصال واتساب', 'entry-receipt', { ic: 'chat', d: { id: e.id } }) : '') + (x?.status === 'ok' && !taken && S.can('purchase') ? btn('إلغاء هذه الدفعة', 'entry-reverse', { cls: 'badl', ic: 'undo', d: { id: e.id } }) : taken ? UI.note('', 'أُلغيت هذه الدفعة وعاد مبلغها إلى الدين.') : '')
          : lock ? UI.note('', e.archived ? 'حركة قديمة بالليرة السورية، محفوظة في الأرشيف.' : 'هذه الحركة أعادت دفعة ملغاة إلى الدين.') : '<div class="two">' + btn('تعديل', 'entry-edit', { ic: 'pencil', d: { id: e.id }, off: !S.can('editPurchase') }) + btn('حذف', 'entry-del', { cls: 'badl', ic: 'trash', d: { id: e.id }, off: !S.can('deletePurchase') || !edited.ok }) + '</div>' + (!edited.ok ? '<p class="hint">' + edited.error + '</p>' : !S.can('deletePurchase') ? '<p class="hint">الحذف متاح لصاحب المحل.</p>' : '')) + '</div>'
    });
  },
  'entry-client': (d) => { UI.closeSheets(); UI.go('client', { id: d.id }); },
  'entry-receipt': (d) => { const e = O.entry(d.id), c = O.client(e.clientId); D.native.whatsapp(c.whatsappNumber || c.phone, P.receipt(c, e.originalAmount, e.originalCurrency)); },
  'entry-edit': (d) => { const e = O.entry(d.id); UI.closeSheets(); UI.go('record', { kind: 'purchase', id: e.clientId, edit: e.id, x: plain(e.originalAmount), cur: e.originalCurrency, note: e.description === 'شراء' ? '' : e.description }); },
  'entry-del': async (d) => { const e = O.entry(d.id); if (!(await UI.confirm({ title: 'حذف هذا الدين؟', text: 'سيُخصم ' + amt(e.originalCurrency, e.originalAmount) + ' من دين ' + esc(O.client(e.clientId)?.name || '') + ' على كل الأجهزة.', ok: 'حذف', bad: true }))) return; const r = O.removePurchase(d.id); UI.closeSheets(); UI.toast(r.ok ? 'حُذف الدين' : r.error, { good: r.ok, bad: !r.ok }); UI.now(); },
  'entry-reverse': async (d) => { const e = O.entry(d.id); if (!(await UI.confirm({ title: 'إلغاء هذه الدفعة؟', text: 'يعود ' + amt(e.originalCurrency, e.originalAmount) + ' إلى دين ' + esc(O.client(e.clientId)?.name || '') + '، ويبقى الأصل والإلغاء ظاهرين في سجله.', ok: 'إلغاء الدفعة', bad: true }))) return; const how = await P.auth(S.data.settings.requireBiometricPayment, 'تأكيد الإلغاء'); if (!how) return; const r = O.reversePayment(d.id); UI.closeSheets(); if (r.ok) UI.glow(r.entry.id); UI.toast(r.ok ? 'أُلغيت الدفعة وعاد المبلغ إلى الدين' : r.error, { good: r.ok, bad: !r.ok }); UI.now(); }
});

/* ---- exchange rate, asked for where it is missing ---- */
P.rateForm = (o) => { const cur = o.cur || 'SYP', h = UI.sheet({ title: 'سعر الصرف', tone: 'cyan', focus: 'input', state: { err: '' }, render: (s) => '<form class="form" data-form="rate">' + (o.text ? '<p class="hint">' + o.text + '</p>' : '') + fld(cur, { pre: 'الدولار الواحد', ph: cur === 'TRY' ? 'كم ليرة تركية؟' : 'كم ليرة سورية؟', v: S.hasRate(cur) ? U.qty(S.rate(cur)) : '', mode: 'decimal', after: U.CUR[cur].sym }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + btn('حفظ وتثبيت السعر', '', { submit: true, cls: 'ink', ic: 'check' }) + '</form>' }); return h.value.then((v) => v === 'saved'); };
UI.form({ rate: (v) => { const h = topSheet(), r = O.setRates(v); if (!r.ok) { h.s.err = r.error; h.update(); return; } h.close('saved'); UI.toast('ثُبّت السعر: ' + O.rateLine(), { good: true }); UI.refresh(); } });

/* ---- a Turkish balance into dollars ---- */
const topSheet = () => UI.sheets[UI.sheets.length - 1];
P.fx = (id) => {
  const c = O.client(id), key = U.uuid(); if (!(L.of(id).due.TRY > 0)) return;
  const h = UI.sheet({
    title: 'تحويل إلى دولار', focus: 'input', state: { v: S.hasRate('TRY') ? U.qty(S.rate('TRY')) : '', err: '', busy: false },
    render: (s) => {
      const due = L.of(id).due, q = O.fxQuote(id, s.v), day = S.rate('TRY'), far = q && day > 0 && Math.abs(q.rate / day - 1) > .15;
      return '<form class="form" data-form="fx" id="fxform"><div class="big swapb">' + amt('TRY', due.TRY) + ic('left') + (q ? amt('USD', q.usd) : '<span class="no">$—</span>') + '</div>' +
        fld('rate', { pre: 'سعر الصرف، الدولار', ph: 'كم ليرة تركية؟', v: s.v, mode: 'decimal', after: '₺', on: 'fx-rate', bad: !!s.v && !q }) +
        (far ? UI.note('wait', 'سعر اليوم ' + amt('TRY', day) + '، والمكتوب بعيد عنه. تأكد منه قبل التحويل.') : '') +
        P.facts([['العميل', esc(c.name)], q ? ['دينه بالدولار بعد التحويل', amt('USD', U.round2(due.USD + q.usd))] : null, due.SYP > 0 ? ['دينه بالسوري', amt('SYP', due.SYP) + ' كما هو'] : null]) +
        (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '<p class="hint">يُصفّر رصيده التركي ويُضاف بدله الدولار. لا يُلغى التحويل بعد تأكيده.</p>') + '</form>';
    },
    foot: (s) => { const q = O.fxQuote(id, s.v); return btn(s.busy ? 'جاري التحويل…' : q ? 'تحويل إلى ' + amt('USD', q.usd) : 'تحويل', '', { submit: true, form: 'fxform', cls: 'ink', ic: 'check', off: !q || s.busy }); }
  });
  h.type = (v) => { h.s.v = v; h.s.err = ''; h.update(); };
  h.save = async () => {
    const q = O.fxQuote(id, h.s.v); if (!q || h.s.busy) return; const g = S.data.settings, how = await P.auth(g.requireBiometricPayment || g.requireBiometricPurchase, 'تأكيد التحويل'); if (!how) return;
    h.s.busy = true; h.s.err = ''; h.update(); const r = await D.sync.convert({ clientId: id, rate: q.rate, amount: q.amount, usd: q.usd, key, auth: how }); h.s.busy = false;
    if (!r.ok) { D.native.haptic('bad'); if (h.closed) UI.toast(r.error, { bad: true, long: true }); else { h.s.err = r.error; h.update(); } return; }
    for (const e of S.data.entries) if (e.syncKey === L.FX + key + ':TRY' || e.syncKey === L.FX + key + ':USD') UI.glow(e.id);
    h.close(); D.native.haptic('ok'); UI.now(); UI.toast('حُوّل ' + U.moneyText('TRY', q.amount) + ' على ' + c.name + ' ' + U.moneyText('USD', q.usd), { good: true });
  };
  return h;
};
UI.input({ 'fx-rate': (v) => topSheet().type(v) }); UI.form({ fx: () => topSheet().save() });
/* What a finished conversion was: both amounts, the rate, when, and by whom. */
P.fxDone = (e) => {
  const k = L.fxKey(e), of = (cur) => S.data.entries.find((x) => x.syncKey === k + ':' + cur) || e, t = of('TRY'), u = of('USD'), here = UI.top().name === 'client';
  UI.sheet({ title: 'تحويل رصيد', render: () => '<div class="big swapb">' + amt('TRY', t.originalAmount) + ic('left') + amt('USD', u.originalAmount) + '</div>' + P.facts([['العميل', esc(O.client(e.clientId)?.name || '—')], ['سعر الدولار وقتها', amt('TRY', e.rateUsdTry)], ['التاريخ', U.dmy(U.entryDate(e)) + '، ' + U.time(U.entryDate(e))], ['سجّلها', esc(e.createdBy || '')]]) + (here ? '' : btn('فتح سجل العميل', 'entry-client', { ic: 'user', d: { id: e.clientId } })) + '<p class="hint">نقل الدين من التركي إلى الدولار. ليس دينًا جديدًا ولا دفعة، ولا يدخل في التقارير.</p>' });
};
})();
