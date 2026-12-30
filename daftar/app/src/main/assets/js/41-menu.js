/* Daftar 2.0 — the side menu, the account, activation, and changing the PIN. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, UI = D.ui, P = D.parts, SV = D.service, esc = U.esc;
const { ic, ib, btn } = UI;
/* Everything that has no place of its own on the bottom bar. Drawn in from the right edge, or opened from the corner. */
UI.on({
  drawer: () => UI.sheet({
    label: 'القائمة', side: true,
    head: () => { const a = S.currentAccount(); return '<div class="me"><span class="av">' + esc(U.initials(a?.name)) + '</span><span class="tx"><b>' + esc(a?.name || '') + '</b><small>' + P.role(a) + '</small></span>' + ib('x', 'sheet-close', 'إغلاق', { cls: 'cls' }) + '</div>'; },
    render: () => {
      const held = S.data.deferred.length + D.sync.waitingPayments().length, short = S.data.shortages.filter((x) => x.status !== 'bought').length, n = D.sync.issues().length, v = D.sync.statusView();
      const it = (i, t, act, to, end, tone) => '<button type="button" class="mi' + (act === 'lock-now' ? ' r' : '') + '" data-act="' + act + '"' + (to ? ' data-to="' + to + '"' : '') + '>' + ic(i) + '<span>' + t + '</span>' + (end ? '<em class="tag ' + (tone || '') + '">' + end + '</em>' : '') + '</button>', go = (i, t, to, end, tone) => it(i, t, 'menu-go', to, end, tone), part = (html) => '<div class="mg">' + html + '</div>';
      return part(go('exchange', 'سعر الصرف', 'rates', S.hasRate('SYP') ? UI.amt('SYP', S.rate('SYP')) : S.hasRate('TRY') ? UI.amt('TRY', S.rate('TRY')) : '', S.data.rates.manual !== true && (S.data.rates.shut || D.native.rateAge() > 48) ? 'wait' : '') + go('clock', 'المؤجل', 'deferred', held ? U.fmt(held) : '', 'wait') + go('box', 'نواقص المحل', 'shortages', short ? U.fmt(short) : '', 'wait') + go('wallet', 'سجل الدفع', 'paylog')) +
        part(go('cloud', 'الشركاء والمزامنة', 'sync', n ? U.fmt(n) : { ok: 'متصل', local: '', auth: 'تسجيل الدخول' }[v.state] ?? 'بانتظار الاتصال', n || v.state === 'auth' ? 'bad' : v.state === 'ok' ? 'good' : 'wait') + (S.linked() && S.storeOwner() ? go('chat', 'رسائل واتساب', 'whatsapp', S.data.cloud.whatsapp?.enabled ? 'مفعّلة' : '', 'good') : '') + go('chart', 'الإحصائيات', 'stats') + go('settings', 'الإعدادات والأمان', 'settings') + go('cloudUp', 'النسخ الاحتياطي', 'backup')) +
        part((SV.company() ? go('building', 'لوحة شركة أوتشيها', 'company') : '') + go('key', 'تفعيل الخدمة', 'service', SV.active() ? '' : 'غير مفعّل', 'wait') + it('headset', 'تواصل مع الإدارة', 'support')) +
        part(it('lock', 'قفل التطبيق', 'lock-now')) + '<p class="ver"><b dir="ltr">UCHIHA<i>_</i></b><small>إصدار <bdi dir="ltr">' + SV.APP + '</bdi></small></p>';
    }
  }),
  'menu-go': (d) => { UI.closeSheets(); if (UI.isTab(d.to)) UI.tab(d.to); else UI.go(d.to); },
  support: () => D.native.whatsapp(SV.PHONE, SV.supportText()),
  account: async () => {
    const a = S.currentAccount(), v = await UI.choose({ title: esc(a?.name || ''), sub: P.role(a) + ' في ' + esc(S.data.shop.name), list: [{ v: 'sync', t: 'الشركاء والمزامنة', s: D.sync.statusView().title, ic: 'cloud' }, { v: 'pin', t: 'تغيير رمز القفل', ic: 'key' }, { v: 'lock', t: 'قفل التطبيق', ic: 'lock', box: 'r' }] });
    if (v === 'sync') UI.tab('sync'); else if (v === 'pin') P.changePin(); else if (v === 'lock') D.gate.lock();
  }
});
/* Old PIN once, then the new one twice. */
P.changePin = async () => {
  const a = S.currentAccount(); if (!(await P.askPin('اكتب الرمز الحالي'))) return; S.account = a.id;
  D.gate.show('newpin', { v: '', first: '', cancel: true, done: (pin) => { S.setPin(a, pin); a.pinLen = pin.length; S.audit('تغيير رمز القفل', ''); S.touch(); S.flush(); D.gate.hide(); UI.toast('تغيّر رمز القفل', { good: true }); } });
};
UI.view('service', {
  render() {
    const m = SV.meta(), on = SV.active();
    return P.bar('التفعيل') + P.sc((SV.licensed() ? P.facts([['الحالة', on ? '<span class="go">مفعّل</span>' : '<span class="badt">موقوف</span>'], ['باسم', esc(m.label || '')], ['الصلاحية', m.expires_at ? 'حتى ' + U.dmy(m.expires_at) : 'دائمة'], ['رقم الترخيص', '<bdi dir="ltr">' + esc(String(m.license_id || '').slice(0, 8)) + '</bdi>'], ['إصدار التطبيق', '<bdi dir="ltr">' + SV.APP + '</bdi>']]) : UI.note('', 'هذا الهاتف غير مفعّل على خدمة النسخ والدعم. دفترك يعمل كالمعتاد.')) +
      btn(SV.licensed() ? 'إدخال كود آخر' : 'إدخال كود التفعيل', 'gate-activate', { cls: SV.licensed() ? '' : 'ink', ic: 'key' }) + btn('تواصل مع الإدارة', 'support', { ic: 'headset' }));
  }
});
})();
