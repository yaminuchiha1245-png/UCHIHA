/* Daftar 2.0 — partners and sync, joining a shared shop, automatic WhatsApp messages. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, UI = D.ui, P = D.parts, esc = U.esc;
const { ic, ico, ib, btn, fld, list, sec } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1];
const PERM = [['can_record_purchases', 'البيع وتسجيل الدين', 'sell'], ['can_record_payments', 'تسجيل دفعة', 'cash'], ['can_add_clients', 'إضافة وتعديل العملاء', 'users'], ['can_edit_purchases', 'تعديل الدين المسجل', 'pencil'], ['can_delete_purchases', 'حذف الدين وإلغاء البيع', 'trash'], ['can_delete_customers', 'حذف العملاء', 'trash']];

UI.view('sync', {
  tone: 'blue',
  pull: true,
  render() {
    const v = D.sync.statusView(), on = S.linked(), c = S.data.cloud, me = S.data.cloudSync?.userId || c.userId, own = S.storeOwner(), iss = D.sync.issues();
    const person = (n, live) => '<span class="av' + (live ? ' live' : '') + '">' + esc(U.initials(n || '؟')) + '</span>';
    if (!on) return P.bar('الشركاء والمزامنة') + P.sc('<section class="card hero" data-k="state"><div class="hh">' + ico('mobile') + '<div class="tx"><b>الدفتر على هذا الجهاز فقط</b><small>اربطه ليعمل على هاتف ثانٍ أو على اللابتوب</small></div></div><p class="say">كل بيع أو دين أو دفعة تُسجّل على جهاز تظهر على الباقي خلال ثوانٍ. ولو انقطع الإنترنت يُحفظ التسجيل ويُرفع لاحقًا.</p></section>' + btn('إنشاء متجر مشترك', 'link-open', { cls: 'ink', ic: 'store', d: { join: '' } }) + btn('الانضمام إلى متجر', 'link-open', { ic: 'link', d: { join: '1' } }) + btn('عندي كود شريك من صاحب المحل', 'gate-activate', { ic: 'key' }) +
      sec('حسابات هذا الجهاز') + list(S.data.accounts.map((a) => UI.row({ k: a.id, lead: person(a.name), t: esc(a.name), s: a.role === 'owner' ? 'صاحب المحل' : 'شريك', end: a.id === S.account ? '<span class="tag good">أنت</span>' : '' }))));
    const mem = (c.members || []).slice().sort((a, b) => (b.role === 'owner') - (a.role === 'owner')), look = { ok: ['cloud', 'g'], busy: ['refresh', ''], wait: ['cloudUp', 'a'], off: ['cloudOff', 'a'], auth: ['lock', 'r'] }[v.state] || ['cloud', ''];
    return P.bar('الشركاء والمزامنة', { sub: esc(c.storeName || S.data.shop.name) }) +
      P.sc('<section class="card hero" data-k="state"><div class="hh">' + ico(look[0], look[1]) + '<div class="tx"><b>' + v.title + '</b><small>' + v.sub + '</small></div>' + P.dot() + '</div>' + (v.state === 'auth' ? btn('تسجيل الدخول', 'relogin', { cls: 'ink', ic: 'key' }) : btn('مزامنة الآن', 'sync-now', { cls: 'ink', ic: 'refresh' })) + '</section>' +
        (iss.length ? sec('يحتاج انتباهك', '<button type="button" class="lnk" data-act="iss-all">إخفاء الكل</button>') + '<div class="stackv" data-k="iss">' + iss.map((x) => UI.note('wait', esc(x.text) + '<br><small>' + P.when(x.at) + '</small>', '<button type="button" data-act="iss-hide" data-id="' + x.id + '">إخفاء</button>', x.id)).join('') + '</div>' : '') +
        sec('أعضاء المتجر', mem.length ? '<small>' + U.count(mem.length, 'عضو واحد', 'عضوان', 'أعضاء', 'عضوًا') + '</small>' : '') +
        (mem.length ? list(mem.map((m) => { const mine = m.user_id === me, live = D.sync.online(m), open = own && m.role !== 'owner'; return UI.row({ k: m.id, act: open ? 'member' : '', d: { id: m.id }, lead: person(m.display_name, live), t: esc(m.display_name || 'عضو') + (mine ? ' <small>(أنت)</small>' : ''), s: (m.role === 'owner' ? 'صاحب المحل' : 'شريك') + '، ' + (live ? '<span class="go">متصل الآن</span>' : m.last_seen_at ? 'آخر ظهور ' + U.ago(m.last_seen_at) : 'لم يتصل بعد'), end: open ? '<span class="end">الصلاحيات' + ic('left', 'chev') + '</span>' : '' }); }), '', 'mem') : '<div class="card">' + UI.empty('users', 'تظهر أسماء الأعضاء بعد أول مزامنة') + '</div>') +
        (own ? '<p class="hint">إضافة شريك جديد وإصدار كوده تتم عن طريق إدارة أوتشيها.</p>' + btn('طلب إضافة شريك', 'ask-partner', { ic: 'userPlus' }) : '<p class="hint">صلاحياتك يحددها صاحب المحل من جهازه.</p>') +
        (own && c.inviteCode ? '<div class="card pad code" data-k="code"><div><small>كود الانضمام إلى المتجر</small><b dir="ltr">' + esc(c.inviteCode) + '</b></div>' + ib('copy', 'code-copy', 'نسخ الكود') + '</div>' : '') +
        sec('تفاصيل') + P.facts([['آخر مزامنة', S.data.cloudSync?.lastSuccess ? P.when(S.data.cloudSync.lastSuccess) : 'لم تكتمل بعد'], ['التحديث المباشر', D.sync.net.realtime ? '<span class="go">يعمل</span>' : 'متوقف مؤقتًا'], ...(D.share.state() === 'solo' ? [] : [['البيع والبضاعة والصندوق', D.share.on() ? '<span class="go">مشتركة بين الأجهزة</span>' : 'على هذا الجهاز فقط، حتى يُحدّث السيرفر']]), ['بانتظار الرفع', v.n ? U.fmt(v.n) : 'لا شيء'], ['الحساب', esc(c.displayName || S.member()?.display_name || '')]]) + btn('إعادة تحميل كل البيانات من السيرفر', 'sync-full', { cls: 'text', ic: 'download' }));
  }
});
const after = (ok) => { UI.now(); const v = D.sync.statusView(); UI.toast(ok ? 'كل شيء مزامن' : v.title, { good: ok, bad: !ok }); };
UI.on({
  'sync-now': async () => after(await D.sync.run({})), 'sync-full': async () => after(await D.sync.run({ full: true })),
  'iss-hide': (d) => { D.sync.dismissIssue(d.id); UI.now(); }, 'iss-all': () => { for (const x of D.sync.issues().slice()) D.sync.dismissIssue(x.id); UI.now(); },
  'code-copy': () => { D.native.copy(S.data.cloud.inviteCode); UI.toast('نُسخ كود المتجر', { good: true }); },
  'ask-partner': () => D.native.whatsapp(D.service.PHONE, 'مرحبًا، أريد إضافة شريك إلى متجر ' + S.data.shop.name + ' في تطبيق دفتر الديون.'),
  /* What the server lets this partner do, changed only by the shop's owner. */
  member: (d) => {
    const find = () => S.data.cloud.members.find((m) => m.id === d.id); if (!find()) return;
    UI.sheet({ title: 'صلاحيات ' + esc(find().display_name || 'الشريك'), state: { busy: '' }, render: (s) => list(PERM.map(([k, t, i]) => UI.toggle('perm', find()[k], t, '', { id: d.id, k }, i))) + (s.err ? '<p class="err">' + s.err + '</p>' : '') + '<p class="hint">تُطبّق على جهاز الشريك فورًا، والسيرفر يرفض أي عملية بلا صلاحية.</p>' });
  },
  perm: async (d) => { const h = topSheet(), m = S.data.cloud.members.find((x) => x.id === d.id), v = !m[d.k]; m[d.k] = v; h.s.err = ''; h.update(); D.native.haptic('tick'); const r = await D.sync.setMember(d.id, { [d.k]: v }); if (!r.ok) { const x = S.data.cloud.members.find((q) => q.id === d.id); if (x) x[d.k] = !v; h.s.err = r.error + ' تأكد من الإنترنت.'; } if (!h.closed) h.update(); },
  'link-open': (d) => linkForm(!!d.join),
  relogin: () => { UI.sheet({ title: 'تسجيل الدخول إلى المتجر', state: { v: { email: S.data.cloud.email || '', password: '' }, err: '' }, render: (s) => '<form class="form" data-form="relogin" id="rlform">' + fld('email', { ic: 'user', ph: 'البريد الإلكتروني', v: s.v.email, type: 'email', mode: 'email', dir: 'ltr', auto: 'username' }) + fld('password', { ic: 'lock', ph: 'كلمة المرور', type: 'password', v: '', dir: 'ltr', auto: 'current-password' }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + '<p class="hint">إذا كنت دخلت بكود شريك، أدخل الكود من جديد بدل البريد.</p></form>', foot: () => '<div class="stackv">' + btn('دخول', '', { submit: true, form: 'rlform', cls: 'ink', ic: 'check' }) + btn('الدخول بكود الشريك', 'gate-activate', { ic: 'key' }) + '</div>' }); }
});
function linkForm(join) {
  const h = UI.sheet({
    title: join ? 'الانضمام إلى متجر' : 'إنشاء متجر مشترك', state: { mode: 'signup', v: { storeName: S.data.shop.name, code: '', name: S.currentAccount()?.name || '', email: '', password: '' }, err: '' },
    render: (s) => '<form class="form" data-form="link" id="lkform">' + UI.seg('lk-mode', [['signup', 'حساب جديد'], ['signin', 'لدي حساب']], s.mode) + (join ? fld('code', { ic: 'key', ph: 'كود المتجر', v: s.v.code, dir: 'ltr', caps: true }) : fld('storeName', { ic: 'store', ph: 'اسم المتجر', v: s.v.storeName, max: 100 })) + fld('name', { ic: 'user', ph: 'اسمك داخل المتجر', v: s.v.name, max: 60 }) + fld('email', { ic: 'user', ph: 'البريد الإلكتروني', v: s.v.email, type: 'email', mode: 'email', dir: 'ltr', auto: 'username' }) + fld('password', { ic: 'lock', ph: s.mode === 'signup' ? 'كلمة مرور، 6 أحرف أو أكثر' : 'كلمة المرور', type: 'password', v: s.v.password, dir: 'ltr' }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + (join && S.data.clients.length ? UI.note('wait', 'على هذا الجهاز ' + U.nClients(S.data.clients.length) + '. سيُضافون إلى المتجر الذي تنضم إليه.') : '') + '</form>',
    foot: () => btn(join ? 'انضمام وربط' : 'إنشاء وربط', '', { submit: true, form: 'lkform', cls: 'ink', ic: 'link' })
  });
  h.keep = () => { for (const x of UI.$('form', h.el).elements) if (x.name) h.s.v[x.name] = x.value; }; h.join = join;
}
UI.on({ 'lk-mode': (d) => { const h = topSheet(); h.keep(); h.s.mode = d.v; h.s.err = ''; h.update(); } });
UI.form({
  link: async () => { const h = topSheet(); h.keep(); const v = h.s.v, bad = (t) => { h.s.err = t; h.update(); D.native.haptic('bad'); }; if (!v.name.trim() || !v.email.trim() || !v.password || (h.join ? !v.code.trim() : !v.storeName.trim())) return bad('أكمل كل الحقول.'); if (v.password.length < 6) return bad('كلمة المرور 6 أحرف أو أكثر.'); h.s.err = ''; h.update(); const r = await D.sync.link({ ...v, mode: h.s.mode, join: h.join }); if (h.closed) return; if (!r.ok) { if (r.confirmEmail) h.s.mode = 'signin'; return bad(r.error); } h.close(); UI.now(); UI.toast('ارتبط الدفتر بالمتجر. يبدأ رفع السجلات الآن.', { good: true }); D.sync.run({ full: true }).then(() => UI.refresh()); },
  relogin: async (v) => { const h = topSheet(); h.s.v = v; h.s.err = ''; const r = await D.sync.relogin(v.email, v.password); if (h.closed) return; if (!r.ok) { h.s.err = r.error; h.update(); D.native.haptic('bad'); return; } h.close(); UI.now(); UI.toast('عاد الاتصال بالمتجر', { good: true }); }
});

/* ---- automatic WhatsApp messages ---- */
UI.view('whatsapp', {
  tone: 'green',
  foot: true, state: () => { const w = S.data.cloud.whatsapp || {}; return { on: !!w.enabled, v: { phoneNumberId: w.phoneNumberId || '', purchaseTemplate: w.purchaseTemplate || 'purchase_registered', paymentTemplate: w.paymentTemplate || 'payment_received', language: w.language || 'ar' }, err: '' }; },
  render(_p, s) {
    if (!S.linked() || !S.storeOwner()) return P.bar('رسائل واتساب') + P.sc(UI.note('', S.linked() ? 'هذه الصفحة لصاحب المحل.' : 'اربط الدفتر بمتجر مشترك أولًا.'));
    const n = S.data.clients.filter((c) => c.whatsappOptIn).length;
    return P.bar('رسائل واتساب') + P.sc('<section class="card hero"><div class="hh">' + ico('chat', 'g') + '<div class="tx"><b>رسالة تلقائية بعد كل حركة</b><small>' + (n ? 'الموافقون الآن: ' + U.nClients(n) : 'لا يوجد عملاء موافقون بعد') + '</small></div></div><p class="say">بعد كل دين أو دفعة يرسل السيرفر رسالة للعميل الذي وافق، من رقم المحل على WhatsApp Business.</p></section>' + list([UI.toggle('wa-on', s.on, 'تفعيل الرسائل التلقائية', 'تحتاج رقمًا مربوطًا مع Meta', null, 'send')]) + '<form class="form" data-form="wa" id="waform">' + fld('phoneNumberId', { pre: 'رقم Meta', ph: 'Phone Number ID', v: s.v.phoneNumberId, dir: 'ltr' }) + fld('purchaseTemplate', { pre: 'قالب الشراء', v: s.v.purchaseTemplate, dir: 'ltr' }) + fld('paymentTemplate', { pre: 'قالب الدفعة', v: s.v.paymentTemplate, dir: 'ltr' }) + fld('language', { pre: 'لغة القالب', v: s.v.language, dir: 'ltr' }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + '</form><p class="hint">رمز الدخول الخاص بـ Meta محفوظ على السيرفر ولا يدخل في التطبيق.</p>') + P.foot(btn('حفظ الإعدادات', '', { submit: true, form: 'waform', cls: 'ink', ic: 'check' }));
  }
});
const keepWa = () => { const pg = UI.top(), f = UI.$('form', pg.el); for (const x of f.elements) if (x.name) pg.s.v[x.name] = x.value.trim(); return pg; };
UI.on({ 'wa-on': () => { const pg = keepWa(); pg.s.on = !pg.s.on; UI.now(); } });
UI.form({ wa: async () => { const pg = keepWa(), s = pg.s; s.err = ''; if (s.on && (!s.v.phoneNumberId || !s.v.purchaseTemplate || !s.v.paymentTemplate)) { s.err = 'أكمل رقم Meta والقالبين قبل التفعيل.'; UI.now(); return; } const r = await D.sync.saveWhatsapp({ ...s.v, enabled: s.on }); if (!r.ok) s.err = r.error; UI.now(); UI.toast(r.ok ? 'حُفظت إعدادات واتساب' : r.error, { good: r.ok, bad: !r.ok }); } });
})();
