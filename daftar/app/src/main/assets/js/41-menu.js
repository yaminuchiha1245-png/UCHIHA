/* Daftar 2.2 — the side menu, the account, activation, and changing the PIN. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, UI = D.ui, P = D.parts, SV = D.service, esc = U.esc;
const { ib, btn } = UI;
/* Everything that has no place of its own on the bottom bar: [page, picture, name, colour]. The laptop view lists the same places. */
const PLACES = (D.places = {
  sales: ['receipt', 'سجل المبيعات', 'violet'], stats: ['chart', 'التقارير', 'cyan'], deferred: ['clock', 'المؤجل', 'blue'], shortages: ['clip', 'نواقص المحل', 'amber'], paylog: ['wallet', 'سجل الدفعات', 'green'], rates: ['exchange', 'سعر الصرف', 'cyan'],
  sync: ['link', 'الشركاء', 'blue'], alerts: ['bell', 'التنبيهات', 'amber'], whatsapp: ['chat', 'رسائل واتساب', 'green'], settings: ['settings', 'الإعدادات والأمان', 'slate'], backup: ['cloudUp', 'النسخ الاحتياطي', 'violet'], company: ['building', 'لوحة شركة أوتشيها', 'blue'], service: ['key', 'تفعيل الخدمة', 'amber']
});
/* What waits in each place, as [words, tone]. */
D.waiting = (k) => {
  if (k === 'deferred') { const n = S.data.deferred.length + D.sync.waitingPayments().length; return n ? [U.fmt(n), 'tint'] : null; }
  if (k === 'alerts') { const n = P.alerts().length; return n ? [U.fmt(n), 'bad'] : null; }
  if (k === 'shortages') { const n = S.data.shortages.filter((x) => x.status !== 'bought').length; return n ? [U.fmt(n), 'tint'] : null; }
  if (k === 'rates') { const c = S.hasRate('SYP') ? 'SYP' : S.hasRate('TRY') ? 'TRY' : ''; return c ? [UI.amt(c, S.rate(c)), S.data.rates.manual !== true && (S.data.rates.shut || D.native.rateAge() > 48) ? 'wait' : ''] : null; }
  if (k === 'sync') { const n = D.sync.issues().length, v = D.sync.statusView(); return n ? [U.fmt(n), 'bad'] : v.state === 'local' ? null : [{ ok: 'متصل', auth: 'تسجيل الدخول' }[v.state] || 'بانتظار الاتصال', v.state === 'ok' ? 'good' : v.state === 'auth' ? 'bad' : 'wait']; }
  if (k === 'whatsapp') return S.data.cloud.whatsapp?.enabled ? ['مفعّلة', 'good'] : null; if (k === 'service') return SV.active() ? null : ['غير مفعّل', 'wait'];
  return null;
};
/* The places this account may see. */
D.shownPlaces = () => Object.keys(PLACES).filter((k) => (k === 'whatsapp' ? S.linked() && S.storeOwner() : k === 'company' ? SV.company() : true));
/* Up to the middle of the page, as in the store: who is in, what is in the box, every place by its own picture, the look, and the way to reach us. */
const FIRST = ['sales', 'stats', 'alerts', 'deferred', 'shortages', 'paylog', 'rates'], THEN = ['sync', 'whatsapp', 'settings', 'backup', 'company', 'service'];
UI.on({
  drawer: () => UI.sheet({
    label: 'القائمة', side: true, tone: 'blue',
    head: () => { const a = S.currentAccount(); return '<div class="me">' + ib('x', 'sheet-close', 'إغلاق', { cls: 'cls' }) + '<button type="button" class="mw" data-act="account">' + UI.face(a?.name) + '<b>' + esc(a?.name || '') + '</b><span class="pillc">' + P.role(a) + '</span></button><div class="mcoin"><button type="button" class="coin" data-act="menu-go" data-to="cash">في الصندوق ' + UI.pair(D.box.day(U.today()).left, { sep: ' ', zero: D.ledger.mainCurrency() }) + '</button></div></div>'; },
    render: () => {
      const seen = D.shownPlaces(), here = UI.top()?.name, home = here === 'home', line = (i, t, act, d, end, on) => '<button type="button" class="mi" data-act="' + act + '"' + UI.data(d) + (on ? ' aria-current="page"' : '') + '>' + UI.pic(i) + '<span>' + t + '</span>' + (end || '') + '</button>';
      const one = (k) => { const w = D.waiting(k); return line(PLACES[k][0], PLACES[k][1], 'menu-go', { to: k }, w && k !== 'rates' ? '<em class="tag ' + w[1] + '">' + w[0] + '</em>' : '', here === k); }, part = (a) => a.filter((k) => seen.includes(k)).map(one).join('');
      return line('home', 'الرئيسية', 'menu-go', { to: 'home' }, '', home) + part(FIRST) + '<div class="mline"></div>' + part(THEN) + '<div class="mline"></div>' +
        (UI.pc ? '' : line('laptop', 'وضع اللابتوب', 'desk-on')) + '<button type="button" class="msw" role="switch" aria-checked="' + (S.data.settings.look !== 'light') + '" data-act="look-flip"><span>المظهر الداكن</span><i>' + UI.ic(S.data.settings.look === 'light' ? 'sun' : 'moon') + '</i></button>' +
        '<div class="mrow">' + ib('chat', 'support', 'تواصل مع الإدارة عبر واتساب', { cls: 'tint k-green' }) + ib('phone', 'support-call', 'اتصال بالإدارة', { cls: 'tint k-blue' }) + ib('lock', 'lock-now', 'قفل التطبيق', { cls: 'tint k-red' }) + '</div>' +
        '<div class="credit"><b dir="ltr">UCHIHA_</b><small>البرمجة والتصميم بواسطة <b>أوتشيها</b></small><small>إصدار <bdi dir="ltr">' + SV.APP + '</bdi></small></div>';
    }
  }),
  'look-flip': () => { S.data.settings.look = S.data.settings.look === 'light' ? 'dark' : 'light'; S.touch(); UI.look(); D.native.haptic('tick'); UI.now(); },
  'support-call': () => D.native.dial('+' + SV.PHONE),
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
    return P.bar('التفعيل') + P.sc(P.hero({ k: 'state', pic: 'key', tone: on ? 'green' : 'slate', nm: true, t: on ? 'التطبيق مفعّل' : SV.licensed() ? 'التفعيل موقوف' : 'هذا الجهاز غير مفعّل', s: on ? 'باسم ' + esc(m.label || '') : 'دفترك يعمل كالمعتاد، والنسخ والدعم يحتاجان كودًا' }) + P.cols2([(SV.licensed() ? P.facts([['الصلاحية', m.expires_at ? 'حتى ' + U.dmy(m.expires_at) : 'دائمة'], ['رقم الترخيص', '<bdi dir="ltr">' + esc(String(m.license_id || '').slice(0, 8)) + '</bdi>'], ['إصدار التطبيق', '<bdi dir="ltr">' + SV.APP + '</bdi>']]) : P.facts([['إصدار التطبيق', '<bdi dir="ltr">' + SV.APP + '</bdi>']])),
      btn(SV.licensed() ? 'إدخال كود آخر' : 'إدخال كود التفعيل', 'gate-activate', { cls: SV.licensed() ? '' : 'ink', ic: 'key' }) + btn('تواصل مع الإدارة', 'support', { ic: 'headset' })]));
  }
});
})();
