/* Daftar 2.3 — what is left of the Turkish lira, put in order once for the whole shop. Two shops can have the same words and mean different money:
   in one the lira is a lira, in the other it is a Syrian pound that was still written under the old name. Only the owner knows which. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, L = D.ledger, O = D.ops, UI = D.ui, P = D.parts, esc = U.esc, { ic, btn, amt, fld, row, list } = UI;
const top = () => UI.sheets[UI.sheets.length - 1], owing = () => S.data.clients.filter((c) => L.of(c.id).due.TRY > 0), moves = (n) => U.count(n, 'حركة واحدة', 'حركتان', 'حركات', 'حركة');
P.lira = () => UI.sheet({ title: 'الرصيد التركي القديم', tone: 'violet', render: () => '<p class="hint">المكتوب «تركي» عند محلك، ما هو فعلًا؟</p>' + list([
  row({ act: 'lira-same', lead: UI.ico('pencil', 'b'), t: 'سوري، وكُتب باسم التركي', s: 'الأرقام تبقى ويصير اسمها سوري', end: ic('left', 'chev') }),
  row({ act: 'lira-real', lead: UI.ico('exchange', 'v'), t: 'تركي حقيقي', s: 'يتحول كله إلى دولار بسعر تكتبه', end: ic('left', 'chev') })]) +
  '<p class="hint">إن كان عندك الاثنان، ابدأ بالأول.</p>' });
/* Partners still on the first app go on writing liras, and it cannot read what is changed here. */
const behind = () => (S.linked() ? (S.data.cloud.members || []).filter((m) => m.app_version && parseInt(m.app_version, 10) < 2 && Date.now() - Date.parse(m.last_seen_at || 0) < 14 * 864e5) : []);
P.liraSame = () => {
  let key = U.uuid(); const day = O.liraSince(), h = UI.sheet({
    title: 'تصحيح العملة إلى سوري', tone: 'blue', state: { day, err: '', busy: false },
    render: (s) => {
      const p = s.day ? O.liraPlan(s.day) : null, b = behind(), some = p ? p.rows.slice().sort((x, y) => L.at(y) - L.at(x)).slice(0, 4) : [];
      return '<form class="form" data-form="lsame" id="lsamef">' + list([row({ act: 'lira-day', lead: UI.ico('calendar', 'b'), t: s.day ? 'من يوم ' + U.dmy(s.day) : 'اختر اليوم', s: s.day && s.day === day ? 'كبرت الأرقام من هذا اليوم' : 'أول يوم كتبت فيه السوري باسم التركي', end: ic('left', 'chev') })]) +
        (p ? P.facts([['تتغيّر', moves(p.rows.length)], ['على', U.nClients(p.clients.length)], ['المجموع', amt('SYP', p.total)]]) : '') +
        (some.length ? P.facts(some.map((e) => [esc(O.client(e.clientId)?.name || ''), '<span class="swaps">' + amt('TRY', e.originalAmount) + ic('left') + amt('SYP', e.originalAmount) + '</span>'])) : '') +
        (p && p.skip.length ? UI.note('wait', 'لن يتغيّر شيء عند: ' + p.skip.slice(0, 6).map((c) => esc(c.name)).join('، ') + (p.skip.length > 6 ? ' وغيرهم' : '') + '. دفعتهم مسجلة على دين أقدم. راجعهم واحدًا واحدًا.') : '') +
        (b.length ? UI.note('wait', 'ما زال على النسخة القديمة: ' + b.map((m) => esc(m.display_name || 'شريك')).join('، ') + '. حدّث أجهزتهم أولًا كي لا يكتبوا تركي من جديد.') : '') +
        (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '<p class="hint">المبالغ لا تتغيّر، والحركات التي قبل هذا اليوم تبقى كما هي.</p>') + '</form>';
    },
    foot: (s) => { const n = s.day ? O.liraPlan(s.day).rows.length : 0; return btn(s.busy ? 'جاري التصحيح…' : n ? 'تصحيح ' + moves(n) : 'تصحيح', '', { submit: true, form: 'lsamef', cls: 'ink', ic: 'check', off: !n || s.busy }); }
  });
  h.save = async () => {
    if (h.s.busy || !h.s.day) return; if (!S.hasRate('SYP') && !(await P.rateForm({ cur: 'SYP' }))) return; const p = O.liraPlan(h.s.day); if (!p.rows.length) return;
    const how = await P.askPin('تأكيد التصحيح'); if (!how) return; h.s.busy = true; h.s.err = ''; h.update();
    const r = await D.sync.relabel({ day: h.s.day, n: p.rows.length, total: p.total, key }); h.s.busy = false;
    if (!r.ok) { if (!r.lost) key = U.uuid(); D.native.haptic('bad'); if (h.closed) UI.toast(r.error, { bad: true, long: true }); else { h.s.err = r.error; h.update(); } return; }
    h.close(); D.native.haptic('ok'); UI.now(); UI.toast('صارت ' + moves(r.n) + ' بالسوري', { good: true });
  };
  return h;
};
P.liraReal = () => {
  const keys = {}, h = UI.sheet({
    title: 'تحويل التركي إلى دولار', tone: 'violet', focus: 'input', state: { v: S.hasRate('TRY') ? U.qty(S.rate('TRY')) : '', err: '', busy: false, at: '' },
    render: (s) => {
      const a = owing(), q = a.map((c) => O.fxQuote(c.id, s.v)), good = a.length && q.every(Boolean), sum = U.round2(a.reduce((t, c) => t + L.of(c.id).due.TRY, 0)), usd = good ? U.round2(q.reduce((t, x) => t + x.usd, 0)) : 0;
      return '<form class="form" data-form="lreal" id="lrealf"><div class="big swapb">' + amt('TRY', sum) + ic('left') + (good ? amt('USD', usd) : '<span class="no">$—</span>') + '</div>' +
        fld('rate', { pre: 'سعر الصرف، الدولار', ph: 'كم ليرة تركية؟', v: s.v, mode: 'decimal', after: '₺', on: 'lreal-rate', bad: !!s.v && !good }) +
        P.facts([['العملاء', U.nClients(a.length)], ...a.slice().sort((x, y) => L.of(y.id).due.TRY - L.of(x.id).due.TRY).slice(0, 4).map((c) => { const x = O.fxQuote(c.id, s.v); return [esc(c.name), '<span class="swaps">' + amt('TRY', L.of(c.id).due.TRY) + ic('left') + (x ? amt('USD', x.usd) : '—') + '</span>']; })]) +
        (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '<p class="hint">' + (s.at || 'لا يُلغى التحويل بعد تأكيده. تأكد أن الأرقام تركي حقيقي.') + '</p>') + '</form>';
    },
    foot: (s) => { const a = owing(), ok = a.length && a.every((c) => O.fxQuote(c.id, s.v)); return btn(s.busy ? 'جاري التحويل…' : ok ? 'تحويل رصيد ' + U.nClients(a.length) : 'تحويل', '', { submit: true, form: 'lrealf', cls: 'ink', ic: 'check', off: !ok || s.busy }); }
  });
  h.save = async () => {
    const r0 = U.num(h.s.v); if (h.s.busy || !(r0 > 0)) return; const how = await P.askPin('تأكيد التحويل'); if (!how) return; h.s.busy = true; h.s.err = ''; h.update();
    const r = await D.sync.convertAll({ rate: r0, keys, auth: 'pin', step: (i, n) => { h.s.at = U.fmt(i) + ' من ' + U.fmt(n); if (!h.closed) h.update(); } }); h.s.busy = false; h.s.at = '';
    const bad = !r.ok ? r.error : r.left.length ? 'بقي بلا تحويل: ' + r.left.slice(0, 5).map(esc).join('، ') + (r.left.length > 5 ? ' وغيرهم' : '') + '. افتح حسابهم وراجعه.' : ''; if (r.done) UI.now();
    if (bad) { D.native.haptic('bad'); if (h.closed) UI.toast(bad, { bad: true, long: true }); else { h.s.err = bad; h.update(); } return; }
    h.close(); D.native.haptic('ok'); UI.toast('تحوّل رصيد ' + U.nClients(r.done) + ' إلى ' + U.moneyText('USD', r.usd), { good: true });
  };
  return h;
};
UI.on({
  lira: () => P.lira(), 'lira-same': () => { top()?.close(); P.liraSame(); }, 'lira-real': () => { top()?.close(); P.liraReal(); },
  'lira-day': async () => { const h = top(); const v = await UI.choose({ title: 'من أي يوم؟', sub: 'اختر أول يوم كبرت فيه الأرقام', cur: h.s.day, list: O.liraDays().slice(0, 90).map((d) => ({ v: d.k, t: U.dmy(d.k), s: moves(d.n) + (d.mid ? '، المعتاد ' + U.moneyText('TRY', d.mid) : '') })) }); if (v && !h.closed) { h.s.day = v; h.s.err = ''; h.update(); } }
});
UI.input({ 'lreal-rate': (v) => { const h = top(); h.s.v = v; h.s.err = ''; h.update(); } });
UI.form({ lsame: () => top().save(), lreal: () => top().save() });
})();
