/* Daftar 2.1 — the side menu, the account, activation, and changing the PIN. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, UI = D.ui, P = D.parts, SV = D.service, esc = U.esc;
const { ib, btn } = UI;
/* Everything that has no place of its own on the bottom bar: [page, picture, name, colour]. The laptop view lists the same places. */
const PLACES = (D.places = {
  sales: ['receipt', 'سجل المبيعات', 'red'], stats: ['chart', 'التقارير', 'cyan'], deferred: ['clock', 'المؤجل', 'violet'], shortages: ['clip', 'نواقص المحل', 'amber'], paylog: ['wallet', 'سجل الدفعات', 'green'], rates: ['exchange', 'سعر الصرف', 'cyan'],
  sync: ['link', 'الشركاء والمزامنة', 'blue'], whatsapp: ['chat', 'رسائل واتساب', 'green'], settings: ['settings', 'الإعدادات والأمان', 'slate'], backup: ['cloudUp', 'النسخ الاحتياطي', 'violet'], company: ['building', 'لوحة شركة أوتشيها', 'red'], service: ['key', 'تفعيل الخدمة', 'amber']
});
/* What waits in each place, as [words, tone]. */
D.waiting = (k) => {
  if (k === 'deferred') { const n = S.data.deferred.length + D.sync.waitingPayments().length; return n ? [U.fmt(n), 'tint'] : null; }
  if (k === 'shortages') { const n = S.data.shortages.filter((x) => x.status !== 'bought').length; return n ? [U.fmt(n), 'tint'] : null; }
  if (k === 'rates') { const c = S.hasRate('SYP') ? 'SYP' : S.hasRate('TRY') ? 'TRY' : ''; return c ? [UI.amt(c, S.rate(c)), S.data.rates.manual !== true && (S.data.rates.shut || D.native.rateAge() > 48) ? 'wait' : ''] : null; }
  if (k === 'sync') { const n = D.sync.issues().length, v = D.sync.statusView(); return n ? [U.fmt(n), 'bad'] : v.state === 'local' ? null : [{ ok: 'متصل', auth: 'تسجيل الدخول' }[v.state] || 'بانتظار الاتصال', v.state === 'ok' ? 'good' : v.state === 'auth' ? 'bad' : 'wait']; }
  if (k === 'whatsapp') return S.data.cloud.whatsapp?.enabled ? ['مفعّلة', 'good'] : null; if (k === 'service') return SV.active() ? null : ['غير مفعّل', 'wait'];
  return null;
};
/* The places this account may see. */
D.shownPlaces = () => Object.keys(PLACES).filter((k) => (k === 'whatsapp' ? S.linked() && S.storeOwner() : k === 'company' ? SV.company() : true));
UI.on({
  drawer: () => UI.sheet({
    label: 'القائمة', side: true, tone: 'red',
    head: () => { const a = S.currentAccount(); return '<div class="me"><button type="button" class="mw" data-act="account"><span class="av">' + esc(U.initials(a?.name)) + '</span><span class="tx"><b>' + esc(a?.name || '') + '</b><small>' + P.role(a) + '</small></span></button>' + ib('x', 'sheet-close', 'إغلاق', { cls: 'cls' }) + '</div>'; },
    render: () => {
      const seen = D.shownPlaces(), one = (k) => { const [i, t, c] = PLACES[k], w = D.waiting(k); return '<button type="button" class="mi k-' + c + '" data-act="menu-go" data-to="' + k + '">' + UI.mk(i) + '<span>' + t + '</span>' + (w ? '<em class="tag ' + w[1] + '">' + w[0] + '</em>' : '') + '</button>'; }, part = (a) => '<div class="mg">' + a.filter((k) => seen.includes(k)).map(one).join('') + '</div>';
      return part(['sales', 'stats', 'deferred', 'shortages', 'paylog', 'rates']) + part(['sync', 'whatsapp', 'settings', 'backup', 'company', 'service']).replace(/<\/div>$/, '<button type="button" class="mi k-green" data-act="support">' + UI.mk('headset') + '<span>تواصل مع الإدارة</span></button></div>') + '<p class="ver"><b dir="ltr">UCHIHA<i>_</i></b><small>إصدار <bdi dir="ltr">' + SV.APP + '</bdi></small></p>';
    },
    foot: () => '<div class="mf">' + (UI.pc ? btn('قفل التطبيق', 'lock-now', { ic: 'lock' }) : btn('وضع اللابتوب', 'desk-on', { cls: 'ink k-cyan', ic: 'laptop' }) + ib('lock', 'lock-now', 'قفل التطبيق', { mk: true, cls: 'tint' })) + '</div>'
  }),
  'desk-on': () => { UI.closeSheets(); UI.view2(true); }, 'desk-off': () => { UI.closeSheets(); UI.view2(false); },
  'menu-go': (d) => { UI.closeSheets(); if (UI.isTab(d.to)) UI.tab(d.to); else UI.go(d.to); },
  support: () => D.native.whatsapp(SV.PHONE, SV.supportText()),
  account: async () => {
    const a = S.currentAccount(), v = await UI.choose({ title: esc(a?.name || ''), sub: P.role(a) + ' في ' + esc(S.data.shop.name), list: [{ v: 'sync', t: 'الشركاء والمزامنة', s: D.sync.statusView().title, ic: 'cloud' }, { v: 'pin', t: 'تغيير رمز القفل', ic: 'key' }, { v: 'lock', t: 'قفل التطبيق', ic: 'lock', box: 'r' }] });
    if (v === 'sync') { UI.closeSheets(); UI.acts['menu-go']({ to: 'sync' }); } else if (v === 'pin') { UI.closeSheets(); P.changePin(); } else if (v === 'lock') { UI.closeSheets(); D.gate.lock(); }
  }
});
/* Old PIN once, then the new one twice. */
P.changePin = async () => {
  const a = S.currentAccount(); if (!(await P.askPin('اكتب الرمز الحالي'))) return; S.account = a.id;
  D.gate.show('newpin', { v: '', first: '', cancel: true, done: (pin) => { S.setPin(a, pin); a.pinLen = pin.length; S.audit('تغيير رمز القفل', ''); S.touch(); S.flush(); D.gate.hide(); UI.toast('تغيّر رمز القفل', { good: true }); } });
};
UI.view('service', {
  tone: 'amber', cls: 'duo',
  render() {
    const m = SV.meta(), on = SV.active();
    return P.bar('التفعيل') + P.sc(P.hero({ k: 'state', pic: 'key', tone: on ? 'amber' : 'slate', nm: true, t: on ? 'التطبيق مفعّل' : SV.licensed() ? 'التفعيل موقوف' : 'هذا الجهاز غير مفعّل', s: on ? 'باسم ' + esc(m.label || '') : 'دفترك يعمل كالمعتاد، والنسخ والدعم يحتاجان كودًا' }) + P.cols2([(SV.licensed() ? P.facts([['الصلاحية', m.expires_at ? 'حتى ' + U.dmy(m.expires_at) : 'دائمة'], ['رقم الترخيص', '<bdi dir="ltr">' + esc(String(m.license_id || '').slice(0, 8)) + '</bdi>'], ['إصدار التطبيق', '<bdi dir="ltr">' + SV.APP + '</bdi>']]) : P.facts([['إصدار التطبيق', '<bdi dir="ltr">' + SV.APP + '</bdi>']])),
      btn(SV.licensed() ? 'إدخال كود آخر' : 'إدخال كود التفعيل', 'gate-activate', { cls: SV.licensed() ? '' : 'ink', ic: 'key' }) + btn('تواصل مع الإدارة', 'support', { ic: 'headset' })]));
  }
});
})();
