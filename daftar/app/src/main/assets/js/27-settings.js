/* Daftar 2.2 — settings, the activity log, and backups. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, O = D.ops, UI = D.ui, P = D.parts, SV = D.service, N = D.native, esc = U.esc;
const { ic, ico, btn, fld, list, sec, note } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1];
/* A line that opens something: its picture, its name, a word about it, and its present value. */
const nv = (icon, title, sub, act, end, d) => UI.row({ act, d, lead: UI.lead(icon), t: title, s: sub, end: '<span class="end">' + (end || '') + ic('left', 'chev') + '</span>' });
P.nv = nv;
/* How far a rate moves before the phone tells: one in a hundred for the pound until the shop writes its own. */
const alertAt = (c) => (c === 'TRY' ? U.num(S.data.settings.rateAlertTry) || 0.25 : U.num(S.data.settings.rateAlertSyp) || U.round2(S.rate('SYP') / 100) || 1);
/* The look: its two sides, each drawn as it is, and the colour of the shop. */
const INKS = { blue: 'أزرق', indigo: 'نيلي', teal: 'فيروزي', green: 'أخضر', violet: 'بنفسجي', red: 'أحمر' };
P.looks = () => { const s = S.data.settings, side = (v, t) => '<button type="button" class="look' + (v === 'light' ? ' day' : '') + '" role="radio" aria-checked="' + ((s.look === 'light' ? 'light' : 'dark') === v) + '" data-act="set-look" data-v="' + v + '"><i></i>' + t + '</button>'; return '<div class="card pad stackv" data-k="look"><div class="looks" role="radiogroup" aria-label="المظهر">' + side('dark', 'داكن') + side('light', 'فاتح') + '</div><div class="cols" role="radiogroup" aria-label="لون المتجر">' + Object.entries(UI.BRANDS).map(([k, c]) => '<button type="button" class="col1" role="radio" aria-checked="' + ((UI.BRANDS[s.brand] ? s.brand : 'blue') === k) + '" aria-label="' + INKS[k] + '" data-act="set-brand" data-v="' + k + '" style="--b:' + c + '">' + ic('check') + '</button>').join('') + '</div></div>'; };
const LOCK = [[1, 'دقيقة واحدة'], [5, '5 دقائق'], [15, '15 دقيقة'], [30, '30 دقيقة'], [0, 'لا يُقفل تلقائيًا']];
UI.view('settings', {
  tone: 'slate', cls: 'duo',
  render() {
    const s = S.data.settings, h = S.data.shop, own = S.storeOwner(), lock = U.num(s.lockMinutes), lt = (LOCK.find((x) => x[0] === lock) || [0, U.count(lock, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة')])[1];
    return P.bar('الإعدادات والأمان') + P.sc(P.cols2([
      sec('المحل') + list([nv('store', esc(h.name), [h.phone ? '<bdi dir="ltr">' + esc(h.phone) + '</bdi>' : '', esc(h.village || '')].filter(Boolean).join('، ') || 'الهاتف والقرية وتذييل الكشوف', 'set-shop')]) + (own ? '' : '<p class="hint">بيانات المتجر المشترك يعدلها صاحب المحل.</p>') + 
      sec('المظهر ولون المتجر') + P.looks(),
      sec(UI.pc ? 'البيع' : 'البيع والشاشة') + list([UI.toggle('set-flag', s.sound !== false, 'صوت عند قراءة الباركود', '', { k: 'sound' }, 'sound'), UI.pc ? '' : UI.toggle(UI.desk ? 'desk-off' : 'desk-on', UI.desk, 'وضع اللابتوب', 'لوحة تحكم كبيرة بكل الأقسام والجداول', null, 'laptop')]),
      (N.canPrint() ? sec('الطباعة') + list([nv('print', 'الطابعة', 'لإيصال العميل', 'set-printer', esc(s.printer || N.printers().now || 'الافتراضية')), UI.toggle('set-flag', !!s.autoSlip, 'طباعة إيصال بعد كل بيع', 'أو اضغط F10 لطباعة آخر بيع', { k: 'autoSlip' }, 'receipt'), nv('sheet', 'عرض الورق', '', 'set-paper', (U.num(s.paper) || 80) + ' مم')]) + btn('طباعة إيصال تجريبي', 'print-test', { ic: 'print' }) : ''),
      sec('الأمان') + list([UI.toggle('set-flag', s.requireBiometricPayment, 'تأكيد عند تسجيل دفعة', N.has('requestBiometric') ? 'بالبصمة أو برمز القفل' : 'برمز القفل', { k: 'requireBiometricPayment' }, 'pay'), UI.toggle('set-flag', s.requireBiometricPurchase, 'تأكيد عند تسجيل دين', 'اختياري، والتسجيل أسرع بدونه', { k: 'requireBiometricPurchase' }, 'debt'), N.has('requestBiometric') ? UI.toggle('set-flag', s.fingerUnlock, 'طلب البصمة عند فتح التطبيق', '', { k: 'fingerUnlock' }, 'finger') : '', nv('lock', 'القفل التلقائي', '', 'set-lock', lt), nv('key', 'تغيير رمز القفل', '', 'set-pin')]),
      sec('سعر الصرف') + list([UI.toggle('set-auto', s.autoRates && !S.data.rates.manual, 'تحديث السعر تلقائيًا', S.data.rates.manual ? 'السعر مثبّت الآن' : 'كل ' + U.count(U.num(s.rateRefreshHours) || 8, 'ساعة', 'ساعتين', 'ساعات', 'ساعة'), null, 'refresh'), nv('bell', 'تنبيه تغيّر السعر', '', 'set-alert', UI.amt('SYP', alertAt('SYP'))), nv('chat', 'نص رسالة السعر', '', 'set-template')]),
      sec('السجل') + list([nv('history', 'سجل النشاط', 'من سجّل ومن عدّل ومتى', 'go', '', { to: 'audit' })]) + btn('قفل التطبيق الآن', 'lock-now', { ic: 'lock' })]));
  }
});
UI.on({
  'set-look': (d) => { S.data.settings.look = d.v; S.touch(); UI.look(); N.haptic('tick'); UI.now(); }, 'set-brand': (d) => { S.data.settings.brand = d.v; S.touch(); UI.look(); N.haptic('tick'); UI.now(); },
  'set-flag': async (d) => { const s = S.data.settings, v = d.k === 'sound' ? s.sound === false : !s[d.k]; if (d.k === 'sound') { s.sound = v; S.touch(); UI.now(); if (v) D.scan.ding('ok'); return; } if (d.k === 'autoSlip') { s.autoSlip = v; S.touch(); UI.now(); return; } if (!v && d.k !== 'fingerUnlock' && !(await P.askPin('أكّد برمز القفل'))) return; s[d.k] = v; S.audit('تعديل إعدادات الأمان', ''); S.touch(); N.haptic('tick'); UI.now(); },
  'set-printer': async () => { const p = N.printers(), a = p.list || []; if (!a.length) { UI.toast('لا توجد طابعة معرّفة على هذا الجهاز.', { bad: true }); return; } const v = await UI.choose({ title: 'الطابعة', cur: S.data.settings.printer || p.now || '', list: a.map((t) => ({ v: t, t: esc(t), s: t === p.now ? 'الافتراضية' : '' })) }); if (v === undefined) return; S.data.settings.printer = v; S.touch(); UI.now(); },
  'set-paper': async () => { const v = await UI.choose({ title: 'عرض ورق الطابعة', cur: String(U.num(S.data.settings.paper) || 80), list: [{ v: '80', t: '80 مم', s: 'الأكثر استعمالًا' }, { v: '58', t: '58 مم', s: 'الطابعات الصغيرة' }] }); if (v === undefined) return; S.data.settings.paper = Number(v); S.touch(); UI.now(); },
  'print-test': () => D.exports.slip({ no: 1, at: U.nowIso(), by: '', cur: 'SYP', amount: 475, person: '', note: 'إيصال تجريبي', items: [{ name: 'سكر 1 كغ', qty: 1, price: 130, cur: 'SYP' }, { name: 'محارم 550', qty: 2, price: 95, cur: 'SYP' }, { name: 'سائل جلي 1 ل', qty: 1, price: 155, cur: 'SYP' }] }),
  'set-lock': async () => { const v = await UI.choose({ title: 'القفل التلقائي بعد', cur: String(U.num(S.data.settings.lockMinutes)), list: LOCK.map(([k, t]) => ({ v: String(k), t })) }); if (v === undefined) return; S.data.settings.lockMinutes = Number(v); S.touch(); UI.now(); },
  'set-pin': () => P.changePin(),
  'set-auto': () => { const s = S.data.settings; if (S.data.rates.manual) { UI.go('rates'); return; } s.autoRates = !s.autoRates; S.touch(); UI.now(); if (s.autoRates) N.refreshRate(false); },
  'set-shop': () => { const h = S.data.shop, lk = S.linked() && !S.storeOwner(); UI.sheet({ title: 'بيانات المحل', state: { v: { ...h }, err: null }, render: (s) => '<form class="form" data-form="shop" id="shopform">' + fld('name', { ic: 'store', ph: 'اسم المحل', v: s.v.name, off: lk, bad: s.err?.field === 'name', max: 100 }) + fld('phone', { ic: 'phone', ph: 'هاتف المحل', v: s.v.phone, mode: 'tel', dir: 'ltr', off: lk, max: 30 }) + fld('village', { ic: 'map', ph: 'القرية أو المنطقة', v: s.v.village, off: lk, max: 80 }) + fld('pdfFooter', { ic: 'file', ph: 'عبارة أسفل الكشوف', v: s.v.pdfFooter, off: lk, max: 160 }) + (s.err ? '<p class="err" role="alert">' + s.err.error + '</p>' : lk ? '<p class="hint">هذه البيانات من المتجر المشترك، ويعدلها صاحب المحل.</p>' : '') + '</form>', foot: lk ? null : () => btn('حفظ بيانات المحل', '', { submit: true, form: 'shopform', cls: 'ink', ic: 'check' }) }); },
  'set-alert': () => UI.sheet({ title: 'تنبيه تغيّر السعر', focus: 'input', state: { err: '' }, render: (s) => '<form class="form" data-form="alert">' + '<p class="hint">يظهر التنبيه إذا تغيّر سعر الدولار بهذا القدر أو أكثر.</p>' + fld('SYP', { pre: 'بالسوري', v: U.qty(alertAt('SYP')), mode: 'decimal', after: 'ل.س' }) + fld('TRY', { pre: 'بالتركي', v: U.qty(alertAt('TRY')), mode: 'decimal', after: '₺' }) + (s.err ? '<p class="err">' + s.err + '</p>' : '') + btn('حفظ', '', { submit: true, cls: 'ink', ic: 'check' }) + '</form>' }),
  'set-template': () => UI.sheet({ title: 'نص رسالة السعر', state: { v: S.data.settings.rateTemplate }, render: (s) => '<form class="form" data-form="template">' + fld('v', { area: true, rows: 6, ph: 'نص الرسالة', v: s.v }) + '<p class="hint">تُستبدل <bdi dir="ltr">{SHOP}</bdi> باسم المحل، و<bdi dir="ltr">{USD_SYP}</bdi> و<bdi dir="ltr">{USD_TRY}</bdi> بسعر الدولار، و<bdi dir="ltr">{TIME}</bdi> بوقت التحديث.</p><div class="two">' + btn('النص الأصلي', 'template-reset', { ic: 'undo' }) + btn('حفظ', '', { submit: true, cls: 'ink', ic: 'check' }) + '</div></form>' }),
  'template-reset': () => { const h = topSheet(), t = S.base().settings.rateTemplate; UI.$('textarea', h.el).value = t; }
});
UI.form({
  shop: (v) => { const h = topSheet(), r = O.saveShop(v); if (!r.ok) { h.s.v = v; h.s.err = r; h.update(); return; } h.close(); UI.now(); UI.toast('حُفظت بيانات المحل', { good: true }); },
  alert: (v) => { const h = topSheet(), a = U.num(v.SYP), b = U.num(v.TRY); if (!(a > 0) || !(b > 0)) { h.s.err = 'اكتب رقمًا أكبر من صفر.'; h.update(); return; } Object.assign(S.data.settings, { rateAlertSyp: a, rateAlertTry: b }); S.touch(); h.close(); UI.now(); },
  template: (v) => { S.data.settings.rateTemplate = String(v.v || '').trim() || S.base().settings.rateTemplate; S.audit('تعديل رسالة السعر', ''); S.touch(); topSheet().close(); UI.now(); UI.toast('حُفظ النص', { good: true }); }
});

/* ---- who did what ---- */
/* What was done, by the picture of the thing it was done to. The first that fits is taken. */
const DEED = [[/بيع|فاتورة/, 'receipt'], [/دفعة/, 'wallet'], [/رسالة/, 'chat'], [/رصيد|سعر/, 'exchange'], [/استلام/, 'truck'], [/جرد|عدّ/, 'tally'], [/منتج|صنف/, 'goods'], [/عميل/, 'users'], [/شراء|الحذف/, 'debt'], [/نقص|المشتراة/, 'clip'], [/مؤجل/, 'clock'], [/صندوق|مصروف|سحب/, 'cash'], [/قفل|دخول|أمان/, 'lock'], [/محل|الدفتر/, 'store']];
P.deed = (t) => (DEED.find((x) => x[0].test(t)) || [0, 'history'])[1];
UI.view('audit', {
  tone: 'slate',
  state: () => ({ n: 60, q: '' }),
  render(_p, s, pg) {
    const a = S.data.audit; pg.more = a.length > s.n ? () => { s.n += 80; UI.now(); } : null;
    return P.bar('سجل النشاط', { sub: 'آخر 500 عملية على هذا الجهاز' }) + P.sc(a.length ? P.byDay(a.slice(0, s.n), (x) => U.toDate(x.at), (x) => UI.row({ k: x.id, lead: ico(P.deed(x.action)), t: esc(x.action), s: [x.details, x.by, U.time(x.at)].filter(Boolean).map(esc).join('، ') })) : '<div class="card">' + UI.empty('history', 'لا يوجد نشاط مسجل بعد') + '</div>');
  }
});

/* ---- backups ---- */
UI.view('backup', {
  tone: 'violet', cls: 'duo',
  render() {
    const d = N.drive(), m = SV.meta(), on = SV.active(), at = d.connected && d.place !== 'phone';
    const card = (i, tone, title, text, body) => '<section class="card pad stackv"><div class="hh">' + ico(i, tone) + '<div class="tx"><b>' + title + '</b><small class="wrap">' + text + '</small></div></div>' + body + '</section>';
    return P.bar('النسخ الاحتياطي') + P.sc(
      (S.linked() || at || (on && m.backup_consent) ? '' : note('wait', 'لا توجد نسخة احتياطية تلقائية. إذا فُقد الجهاز أو تعطل فُقدت السجلات معه.')) + P.cols2([
      sec(UI.pc ? 'نسخة تلقائية' : 'Google Drive', '<span class="tag ' + (!d.connected ? '' : at ? 'good' : 'wait') + '">' + (!d.connected ? 'غير مربوط' : at ? 'مربوط' : 'على الجهاز فقط') + '</span>') +
        card('drive', at ? 'g' : d.connected ? 'a' : '', 'نسخة تُحدَّث تلقائيًا', d.connected && !at ? 'تُحفظ النسخة على هذا الجهاز نفسه، فإذا فُقد فُقدت معه. اختر ' + (UI.pc ? 'ذاكرة خارجية أو مجلد Google Drive.' : 'Google Drive لتبقى في مكان آمن.') : d.connected ? (d.last_at ? 'آخر نسخة ' + P.when(d.last_at) : 'تُنشأ أول نسخة بعد أول تسجيل') : UI.pc ? 'اختر ذاكرة خارجية أو مجلد Google Drive. يحفظ البرنامج نسخة جديدة بانتظام ويحتفظ بنسخ آخر سبعة أيام.' : 'اضغط ربط، ثم اختر Google Drive من القائمة واضغط حفظ.',
          (d.last_error ? note('bad', 'آخر محاولة لم تنجح: ' + esc(d.last_error)) : '') + (!d.connected ? btn(UI.pc ? 'اختيار المكان' : 'ربط Google Drive', 'drive-pick', { cls: 'ink', ic: 'chain' }) : !at ? btn(UI.pc ? 'اختيار مكان آخر' : 'اختيار Google Drive', 'drive-pick', { cls: 'ink', ic: 'chain' }) : '<div class="two">' + btn('نسخة الآن', 'drive-now', { cls: 'ink', ic: 'cloudUp' }) + btn('تغيير المكان', 'drive-pick', { ic: 'drive' }) + '</div>') + (d.connected ? btn('إيقاف النسخة التلقائية', 'drive-drop', { cls: 'text' }) : '')),
      sec('ملف على الجهاز') + list([nv('download', 'حفظ نسخة كاملة', 'ملف تحتفظ به أو ترسله لنفسك', 'file-save'), nv('upload', 'استعادة من ملف', 'نعرض محتواه قبل أي تغيير', 'gate-file'), nv('move', 'نقل بيانات التطبيق القديم', 'العملاء والديون والدفعات كما هي', 'move-open'), nv('file', 'ملخص الديون PDF', 'رصيد كل عميل بكل عملة', 'summary-pdf')]),
      sec('خدمة أوتشيها', '<span class="tag ' + (on && m.backup_consent ? 'good' : '') + '">' + (!on ? 'غير مفعّلة' : m.backup_consent ? 'مفعّلة' : 'متوقفة') + '</span>') + (on ? list([UI.toggle('consent', m.backup_consent, 'نسخ مشفّرة ومساعدة عند المشاكل', 'توافق على حفظ نسخ من دفترك، وأن تستخرجها الإدارة لمساعدتك فقط', null, 'shield')]) + (m.backup_consent ? '<div class="two">' + btn('نسخة الآن', 'svc-now', { ic: 'cloudUp' }) + btn('النسخ المحفوظة', 'go', { ic: 'history', d: { to: 'svcbackups' } }) + '</div>' : btn('النسخ المحفوظة سابقًا', 'go', { ic: 'history', d: { to: 'svcbackups' } })) + '<p class="hint">' + (m.last_backup_at ? 'آخر نسخة مؤكدة ' + P.when(m.last_backup_at) + '. ' : '') + 'نحتفظ بآخر 20 نسخة ناجحة. إيقاف الموافقة يمنع الرفع ووصول الدعم، وتبقى نسخك لك.</p>' : '<p class="hint">فعّل التطبيق لتُحفظ نسخ مشفّرة من دفترك تلقائيًا.</p>' + btn('تفعيل التطبيق', 'gate-activate', { ic: 'key' }))]));
  }
});
UI.view('svcbackups', {
  state: () => ({ a: null, err: '' }), enter: (pg) => { if (!pg.s.a) loadCopies(pg); },
  render(_p, s) { return P.bar('النسخ المحفوظة') + P.sc(s.err ? UI.empty('cloudOff', s.err, '', btn('إعادة المحاولة', 'copies-reload', { ic: 'refresh' })) : !s.a ? UI.skeleton(6) : s.a.length ? P.backupLines(s.a, 'gate-pick') : UI.empty('cloudUp', 'لا توجد نسخ محفوظة بعد', 'تُحفظ أول نسخة خلال دقيقة من تفعيل الموافقة.')); }
});
async function loadCopies(pg) { pg.s.err = ''; const r = await SV.call('backups'); if (r.ok) pg.s.a = r.backups || []; else pg.s.err = SV.errorText(r); UI.refresh(); }
UI.on({
  'copies-reload': () => loadCopies(UI.top()),
  'drive-pick': () => N.pickDrive(), 'drive-now': () => { if (N.writeSnapshot()) UI.toast('بدأ رفع النسخة'); else UI.toast('Google Drive غير مربوط', { bad: true }); },
  'drive-drop': async () => { if (await UI.confirm({ title: 'إيقاف النسخة التلقائية؟', text: 'تبقى آخر نسخة في مكانها، ولا تُحدَّث بعد الآن.', ok: 'إيقاف', bad: true })) { N.dropDrive(); UI.now(); } },
  'file-save': async () => { if (await UI.confirm({ title: 'حفظ نسخة كاملة', text: 'يحتوي الملف على أسماء عملائك وديونهم. احتفظ به في مكان خاص ولا ترسله إلى أحد.', ok: 'حفظ الملف', cls: 'ink' })) N.exportBackup(); },
  'summary-pdf': () => D.exports.summary(),
  consent: async () => { const r = await SV.consent(!SV.meta().backup_consent); UI.now(); if (!r.ok) { UI.toast(r.error, { bad: true }); return; } if (SV.meta().backup_consent) { UI.toast('فُعّلت، ونحفظ أول نسخة الآن', { good: true }); await SV.backupNow(); UI.now(); } },
  'svc-now': async () => { const r = await SV.backupNow(); UI.now(); UI.toast(r.ok ? 'حُفظت النسخة' : r.error, { good: r.ok, bad: !r.ok }); }
});
})();
