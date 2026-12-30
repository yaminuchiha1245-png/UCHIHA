/* Daftar 2.0 — everything before the book opens: lock, first setup, activation, a partner's PIN, recovery. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, UI = D.ui, P = D.parts, SV = D.service, esc = U.esc;
const { pic, art, ib, btn, fld } = UI;
const G = (D.gate = { open: false, name: '', s: {}, el: null, html: undefined });
const screens = {}; let tick = null;
G.show = (name, s) => { clearInterval(tick); const was = G.open && G.name; G.open = true; G.name = name; G.s = s || {}; G.html = undefined; UI.closeSheets(); UI.hideToast(); document.activeElement?.blur?.(); if (!G.el) G.el = UI.$('#gate'); G.el.hidden = false; G.draw(); UI.frame(); if (was !== name) UI.motion(G.el, 'fade'); UI.$('#app').inert = true; if (name === 'lock') autoFinger(); };
G.hide = () => { clearInterval(tick); if (!G.open) return; G.open = false; UI.$('#app').inert = false; const el = G.el; UI.frame(); const clear = () => { el.classList.remove('lift'); if (!G.open) { el.hidden = true; el.replaceChildren(); } }; if (UI.calm()) clear(); else { el.classList.add('lift'); setTimeout(clear, 240); } };
G.draw = () => { if (G.open) UI.paint(G, screens[G.name](G.s)); };
G.key = (k) => { const s = G.s; if (k === 'finger') { finger(); return; } if (G.name === 'lock') lockKey(k, s); else if (G.name === 'newpin') newKey(k, s); };
G.back = () => { const s = G.s; if (G.name === 'newpin' && s.cancel && !s.first) { G.hide(); return true; } if (G.name === 'newpin' && s.first) { s.first = ''; s.v = ''; G.draw(); return true; } if (G.name === 'newpin' && s.from) { G.show(s.from, s.fs); return true; } if (G.name === 'backups') { G.show(s.from, s.fs); return true; } if (G.name === 'activate' && s.canClose) { G.next(); return true; } return false; };
/* What must happen before the book can be used. */
G.next = () => {
  if (S.readFailed) { G.show('recover'); return; }
  if (!S.data.setupDone) { G.show(SV.active() ? 'setup' : 'activate'); return; }
  if (S.data.accounts.some((a) => a.cloudPartner && !a.pinHash)) { G.show('newpin', { partner: true, v: '', first: '' }); return; }
  if (!S.account) { G.show('lock', { v: '' }); return; } G.hide();
};
/* ---- lock ---- */
const choices = () => { const a = S.data.accounts, se = D.sync.session(); if (!S.linked() || !se.signedIn) return a; const m = a.filter((x) => !x.remoteUserId || x.remoteUserId === se.userId); return m.length ? m : a; };
const locked = () => { const c = choices(); return c.find((a) => a.id === S.data.activeAccountId) || c[0]; };
/* The app's own picture, the shop, whose code is asked for, and the pad. */
/* The book is closed: only the tabs of its sections show at the edge of the cover. */
const EDGE = '<i class="edge" aria-hidden="true">' + ['violet', 'blue', 'red', 'amber', 'green', 'cyan'].map((c) => '<b class="k-' + c + '"></b>').join('') + '</i>';
const mark = (small) => '<img class="mark' + (small ? ' small' : '') + '" src="img/icon.webp" alt="" width="96" height="96">';
screens.lock = (s) => {
  const a = locked(), many = choices().length > 1, w = S.pinWait(), on = S.linked();
  return '<div class="lock">' + EDGE + '<div class="ltop">' + mark() + '<h1>' + esc(S.data.shop.name) + '</h1>' + (on ? '<p>' + P.dot() + (navigator.onLine === false ? 'لا يوجد اتصال، والدفتر يعمل' : 'الحساب الأونلاين متصل') + '</p>' : '') + '</div>' +
    '<' + (many ? 'button type="button" data-act="lock-who"' : 'div') + ' class="card row who"><span class="av">' + esc(U.initials(a.name)) + '</span><span class="tx"><b>' + esc(a.name) + '</b><small>' + (a.role === 'owner' ? 'صاحب المحل' : 'شريك') + '</small></span>' + (many ? '<span class="swap">تغيير</span>' : '') + '</' + (many ? 'button' : 'div') + '>' +
    '<div class="lmid">' + P.dots(s.v.length, a.pinLen, s.bad) + '<p class="err" role="alert">' + (w ? 'محاولات كثيرة. انتظر ' + U.count(w, 'ثانية', 'ثانيتين', 'ثوانٍ', 'ثانية') : s.bad ? 'الرمز غير صحيح' : '<span>أدخل رمز القفل</span>') + '</p></div>' + P.pinPad(D.native.has('requestBiometric')) +
    '<div class="lend">' + (a.pinLen ? '' : btn('فتح', 'lock-open', { cls: 'ink', ic: 'unlock', off: s.v.length < 4 || w > 0 })) + '</div></div>';
};
function lockKey(k, s) { if (S.pinWait()) return; const a = locked(); s.bad = false; if (k === 'del') s.v = s.v.slice(0, -1); else if (k === 'clear') s.v = ''; else if (k === 'Enter') { tryPin(); return; } else if (/^\d$/.test(k) && s.v.length < 8) s.v += k; G.draw(); if (a.pinLen && s.v.length === a.pinLen) setTimeout(tryPin, 50); }
function tryPin() { const s = G.s, a = locked(), v = s.v; if (G.name !== 'lock' || v.length < 4) return; if (S.checkPin(a, v)) { P.rememberLen(a, v); enter(a, ''); return; } s.v = ''; s.bad = true; D.native.haptic('bad'); G.draw(); if (S.pinWait()) { clearInterval(tick); tick = setInterval(() => { G.draw(); if (!S.pinWait()) { clearInterval(tick); s.bad = false; G.draw(); } }, 500); } }
let asking = false;
async function finger() { if (asking || G.name !== 'lock') return; asking = true; const a = locked(), ok = await D.native.biometric(); asking = false; if (ok && G.open && G.name === 'lock') { if (!S.data.settings.fingerUnlock) { S.data.settings.fingerUnlock = true; } enter(a, 'بصمة'); } }
const autoFinger = () => { if (S.data.settings.fingerUnlock && D.native.has('requestBiometric') && !S.pinWait()) setTimeout(() => { if (G.open && G.name === 'lock' && !document.hidden) finger(); }, 260); };
let lastWho = '';
function enter(a, how) {
  S.account = a.id; S.data.activeAccountId = a.id; S.audit('تسجيل دخول', how); S.touch(); D.native.haptic('ok');
  /* The same person returning finds the screen as it was left; anyone else starts at home. */
  const same = lastWho === a.id && UI.top(); if (!same) { lastWho = a.id; UI.resetPages(); UI.tab('home'); }
  G.hide(); if (same) UI.now(); UI.lastTouch = Date.now(); if (D.sync.first()) D.sync.run({ full: true }); setTimeout(() => { D.sync.schedule(200); D.native.refreshRate(false); SV.refresh(); }, 350);
}
G.enter = enter;
G.lock = () => { if (!S.account) return; S.flush(); S.account = null; G.show('lock', { v: '' }); };
UI.on({
  'lock-open': tryPin, 'lock-who': async () => { const v = await UI.choose({ title: 'افتح بحساب', cur: locked().id, list: choices().map((a) => ({ v: a.id, t: esc(a.name), s: a.role === 'owner' ? 'صاحب المحل' : 'شريك', ic: 'user' })) }); if (v) { S.data.activeAccountId = v; S.touch(); G.s = { v: '' }; G.draw(); } },
  'lock-now': () => { UI.closeSheets(); G.lock(); }
});

/* ---- choosing a PIN: typed twice ---- */
screens.newpin = (s) => '<div class="lock np">' + EDGE + '<div class="ltop"><span class="ico">' + pic(s.first ? 'shield' : 'lock', s.first ? 'g' : 'r', 'now') + '</span><h1>' + (s.first ? 'اكتبه مرة ثانية' : s.partner ? 'اختر رمزًا لهذا الجهاز' : 'اختر رمز القفل') + '</h1><p>' + (s.first ? 'للتأكد من الرمز' : s.partner ? 'ارتبط الجهاز بمتجر ' + esc(S.data.shop.name) : '4 أرقام أو أكثر') + '</p></div><div class="lmid">' + P.dots(s.v.length, s.first ? s.first.length : 4, s.bad) + '<p class="err" role="alert">' + (s.bad ? 'الرمزان مختلفان. اختر الرمز من جديد.' : '') + '</p></div>' + P.pinPad(false) + '<div class="lend">' + (s.first ? '' : btn('متابعة', 'pin-next', { cls: 'ink', ic: 'check', off: s.v.length < 4 })) + '</div></div>';
function newKey(k, s) { s.bad = false; if (k === 'del') s.v = s.v.slice(0, -1); else if (k === 'clear') s.v = ''; else if (k === 'Enter') { pinNext(); return; } else if (/^\d$/.test(k) && s.v.length < 8) s.v += k; G.draw(); if (s.first && s.v.length === s.first.length) setTimeout(pinNext, 60); }
function pinNext() {
  const s = G.s; if (s.v.length < 4) return; if (!s.first) { s.first = s.v; s.v = ''; G.draw(); return; }
  if (s.v !== s.first) { s.first = ''; s.v = ''; s.bad = true; D.native.haptic('bad'); G.draw(); return; }
  const pin = s.v; if (s.partner) { const a = S.data.accounts.find((x) => x.cloudPartner && !x.pinHash); S.setPin(a, pin); a.pinLen = pin.length; S.touch(); S.flush(); enter(a, ''); UI.toast('أهلًا ' + a.name + '، فُتح متجر ' + S.data.shop.name, { good: true }); return; } s.done(pin);
}
UI.on({ 'pin-next': pinNext });

/* ---- activation ---- */
const support = (t) => D.native.whatsapp(SV.PHONE, t);
screens.activate = (s) => '<div class="gsc sc"><div class="ghead">' + (s.canClose ? ib('arrowR', 'gate-close', 'رجوع') : '') + '</div><div class="gbox">' + art('street', 'wide now') + '<h1>دفتر الديون</h1><p class="say">أدخل كود التفعيل، أو كود الشريك الذي أعطاك إياه صاحب المحل.</p>' +
  '<form class="form" data-form="activate">' + fld('code', { ic: 'key', ph: 'كود التفعيل', v: s.code || '', dir: 'ltr', caps: true, max: 80, bad: !!s.err }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + btn('تفعيل', '', { submit: true, cls: 'ink', ic: 'check' }) + '</form>' +
  btn('طلب كود عبر واتساب', 'gate-ask', { ic: 'chat' }) + (SV.TEST && !S.data.setupDone && !S.readFailed ? btn('تجربة بدون كود', 'gate-try', { ic: 'eye' }) : '') + (S.data.setupDone && !S.readFailed && !s.canClose ? btn('متابعة إلى سجلاتي الحالية', 'gate-go', { cls: 'text' }) : '') + (SV.licensed() ? btn('النسخ الاحتياطية المحفوظة', 'gate-backups', { cls: 'text' }) : '') +
  '</div><p class="gfoot"><b dir="ltr">UCHIHA<i>_</i></b><bdi dir="ltr">+963 942 586 044</bdi></p></div>';
UI.form({
  activate: async (v) => {
    const s = G.s; s.code = v.code; s.err = ''; if (!v.code.trim()) { s.err = 'اكتب الكود أولًا.'; G.draw(); return; } G.draw();
    const r = await SV.activate(v.code); if (!r.ok) { s.err = r.error; G.draw(); D.native.haptic('bad'); return; }
    if (r.partner) { await partner(r.partner, s); return; }
    if (S.readFailed) { G.show('backups', { from: 'recover' }); loadBackups(); return; } UI.toast('تم تفعيل التطبيق', { good: true }); G.next();
  },
  setup: (v) => { const s = G.s; Object.assign(s, v); s.err = ''; if (!v.shop.trim() || !v.owner.trim()) { s.err = 'اكتب اسم المحل واسمك.'; s.bad = v.shop.trim() ? 'owner' : 'shop'; G.draw(); return; } G.show('newpin', { v: '', first: '', from: 'setup', fs: s, done: (pin) => create(s, pin) }); }
});
async function partner(info, s) {
  /* A phone that already holds its own book: mixing it with the owner's shop must be a choice. */
  if (S.data.setupDone && !S.linked() && S.data.clients.length) {
    const v = await UI.choose({ title: 'على هذا الجهاز دفتر سابق', list: [{ v: 'fresh', t: 'فتح متجر المالك فقط', s: 'نحفظ نسخة من الدفتر السابق أولًا', ic: 'store' }, { v: 'merge', t: 'دمج الدفترين', ic: 'link', s: 'يُضاف ' + U.nClients(S.data.clients.length) + ' إلى متجر المالك' }] }); if (!v) { s.err = ''; G.draw(); return; }
    if (v === 'fresh') { await D.native.exportBackup('UCHIHA-before-join-' + U.today() + '.json'); S.data = S.normalize(S.base()); S.account = null; D.ledger.changed(); D.journal.reset(); D.sale.reload(); D.goods.changed(); }
  }
  const r = await SV.joinAsPartner(info); if (!r.ok) { s.err = r.error; G.draw(); return; } if (S.data.accounts.some((a) => a.cloudPartner && !a.pinHash)) G.show('newpin', { partner: true, v: '', first: '' }); else { UI.toast('ارتبط الجهاز بالمتجر', { good: true }); G.next(); } D.sync.schedule(100);
}
/* ---- first setup ---- */
screens.setup = (s) => '<div class="gsc sc"><div class="ghead"></div><div class="gbox">' + art('book', 'now') + '<h1>بيانات المحل</h1><p class="say">اسم المحل يظهر في كشوف الحساب والرسائل. تقدر تغيّره بأي وقت.</p><form class="form" data-form="setup">' + fld('shop', { ic: 'store', ph: 'اسم المحل', v: s.shop ?? (SV.meta().role === 'owner' ? '' : SV.meta().label || ''), bad: s.bad === 'shop', enter: 'next', max: 100 }) + fld('owner', { ic: 'user', ph: 'اسمك', v: s.owner || '', bad: s.bad === 'owner', max: 100 }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + btn('متابعة', '', { submit: true, cls: 'ink', ic: 'check' }) + '</form>' + btn('استعادة دفتر سابق', 'gate-restore', { ic: 'history' }) + '</div></div>';
function create(v, pin) { const f = S.normalize(S.base()), a = { id: U.uid('ACC'), name: v.owner.trim(), role: 'owner', pinHash: '', permissions: { purchase: true, payment: true, clients: true } }; f.setupDone = true; f.shop.name = v.shop.trim(); f.accounts = [a]; f.activeAccountId = a.id; S.data = f; S.setPin(a, pin); a.pinLen = pin.length; D.ledger.changed(); S.touch(); S.flush(); S.account = a.id; S.audit('إنشاء الدفتر', 'إعداد التطبيق لأول مرة'); enter(a, ''); }

/* ---- the saved book could not be read ---- */
screens.recover = () => '<div class="gsc sc"><div class="ghead"></div><div class="gbox">' + art('vault', 'now') + '<h1>الدفتر يحتاج استعادة</h1><p class="say">لم نستطع قراءة الملف المحفوظ على الجهاز، فأوقفنا الكتابة فوقه. اختر نسخة احتياطية لنفتح منها الدفتر.</p>' + btn('اختيار ملف نسخة احتياطية', 'gate-file', { cls: 'ink', ic: 'upload' }) + btn('النسخ المحفوظة في الخدمة', SV.licensed() ? 'gate-backups' : 'gate-activate', { ic: 'history' }) + btn('تواصل مع الإدارة', 'gate-help', { ic: 'headset' }) + '</div></div>';

/* ---- backups kept by the service ---- */
P.backupLines = (a, act) => UI.list(a.map((b) => UI.row({ k: b.id, act, d: { id: b.id }, lead: UI.ico('history'), t: U.dayName(b.created_at) + '، ' + U.time(b.created_at), s: esc(b.summary?.shop || 'دفتر الديون') + '، ' + U.nClients(Number(b.summary?.clients) || 0) + ' و' + U.nOps(Number(b.summary?.entries) || 0), end: '<span class="swap">' + (act === 'copy-support' ? 'استخراج' : 'استعادة') + '</span>' })));
screens.backups = (s) => '<div class="gsc sc"><div class="ghead">' + ib('arrowR', 'gate-back', 'رجوع') + '<h1>النسخ الاحتياطية</h1></div><div class="in">' + (s.err ? UI.empty('cloudOff', s.err, '', btn('إعادة المحاولة', 'gate-reload', { ic: 'refresh' })) : !s.list ? UI.skeleton(5) : s.list.length ? P.backupLines(s.list, 'gate-pick') : UI.empty('history', 'لا توجد نسخ محفوظة', 'اختر ملفًا من الجهاز إذا كان عندك نسخة.', btn('اختيار ملف', 'gate-file', { ic: 'upload' }))) + '</div></div>';
async function loadBackups() { const s = G.s; s.err = ''; s.list = null; G.draw(); const r = await SV.call('backups'); if (G.s !== s) return; if (r.ok) s.list = r.backups || []; else s.err = SV.errorText(r); G.draw(); }
/* Shows what is inside a copy before it replaces anything. */
P.restoreFrom = async (snapshot) => {
  if (!S.valid(snapshot) || !snapshot.setupDone) { UI.toast('هذا الملف ليس نسخة صالحة من الدفتر. لم نغيّر شيئًا.', { bad: true }); return false; }
  if (S.data.setupDone && !S.readFailed && !S.account) { UI.toast('افتح الدفتر برمزك أولًا، ثم استعد من صفحة النسخ الاحتياطي.', { bad: true }); return false; }
  const last = snapshot.entries.reduce((m, e) => (String(e.createdAt || '') > m ? String(e.createdAt) : m), ''), has = S.data.setupDone && !S.readFailed;
  const ok = await UI.confirm({ title: 'استعادة هذه النسخة؟', text: '<b>' + esc(snapshot.shop?.name || 'دفتر الديون') + '</b><br>' + U.nClients(snapshot.clients.length) + ' و' + U.nOps(snapshot.entries.length) + (snapshot.journal?.sales ? ' و' + U.count(snapshot.journal.sales, 'بيع مقبوض واحد', 'بيعان مقبوضان', 'مبيعات مقبوضة', 'بيعًا مقبوضًا') : '') + (last ? '، آخر دين أو دفعة ' + U.dayName(last) : '') + '.' + (has ? '<br>ستحل محل الدفتر الحالي، ونحفظ نسخة منه على الجهاز قبلها.' + (S.linked() ? ' بعدها يلتحق بالمتجر المشترك من جديد.' : '') : ''), ok: 'استعادة', cls: 'ink' }); if (!ok) return false;
  const r = await D.native.restore(snapshot); if (!r.ok) { UI.toast(r.error, { bad: true }); return false; } UI.resetPages(); lastWho = ''; G.next(); UI.toast('تمت الاستعادة. افتح الدفتر برمزه.', { good: true }); return true;
};
P.restoreFile = async () => { const t = await D.native.pickBackup(); if (!t) return; let v = null; try { v = JSON.parse(t); } catch (_e) {} await P.restoreFrom(v); };
UI.on({
  'gate-close': () => G.next(), 'gate-try': () => G.show('setup'), 'gate-back': () => G.back(), 'gate-go': () => { if (S.account) G.hide(); else G.show('lock', { v: '' }); }, 'gate-ask': () => support('مرحبًا، أريد طلب كود تفعيل لتطبيق دفتر الديون.'), 'gate-help': () => support(SV.supportText()), 'gate-activate': () => G.show('activate', { canClose: true }),
  'gate-backups': () => { G.show('backups', { from: G.name, fs: G.s }); loadBackups(); }, 'gate-reload': loadBackups, 'gate-file': () => P.restoreFile(),
  'gate-restore': async () => { const v = await UI.choose({ title: 'استعادة دفتر سابق', list: [{ v: 'file', t: 'من ملف على الجهاز', ic: 'file' }, { v: 'cloud', t: 'من النسخ المحفوظة في الخدمة', ic: 'cloud' }] }); if (v === 'file') P.restoreFile(); else if (v === 'cloud') UI.acts['gate-backups'](); },
  'gate-pick': async (d) => { const r = await SV.call('download', { backup_id: d.id }); if (!r.ok) { UI.toast(SV.errorText(r), { bad: true }); return; } await P.restoreFrom(r.snapshot); }
});
})();
