/* Daftar 2.2 — everything before the book opens: lock, first setup, activation, a partner's PIN, recovery. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, UI = D.ui, P = D.parts, SV = D.service, esc = U.esc;
const { ic, art, ib, btn, fld } = UI;
const G = (D.gate = { open: false, name: '', s: {}, el: null, html: undefined });
const screens = {}; let tick = null;
G.show = (name, s) => { clearInterval(tick); const was = G.open && G.name; G.open = true; G.name = name; G.s = s || {}; G.html = undefined; UI.closeSheets(); UI.hideToast(); document.activeElement?.blur?.(); if (!G.el) G.el = UI.$('#gate'); G.el.hidden = false; G.draw(); UI.frame(); if (was !== name) UI.motion(G.el, 'fade'); UI.$('#app').inert = true; if (name === 'lock') autoFinger(); };
G.hide = () => { clearInterval(tick); if (!G.open) return; G.open = false; UI.$('#app').inert = false; const el = G.el; UI.frame(); const clear = () => { el.classList.remove('lift'); if (!G.open) { el.hidden = true; el.replaceChildren(); } }; if (UI.calm()) clear(); else { el.classList.add('lift'); setTimeout(clear, 240); } };
G.draw = () => { if (G.open) UI.paint(G, screens[G.name](G.s)); };
G.key = (k) => { const s = G.s; if (k === 'finger') { finger(); return; } if (G.name === 'lock') lockKey(k, s); else if (G.name === 'newpin') newKey(k, s); };
G.back = () => { const s = G.s; if (G.name === 'newpin' && s.cancel && !s.first) { G.hide(); return true; } if (G.name === 'newpin' && s.first) { s.first = ''; s.v = ''; G.draw(); return true; } if (G.name === 'newpin' && s.from) { G.show(s.from, s.fs); return true; } if (G.name === 'backups') { G.show(s.from, s.fs); return true; } if (G.name === 'move') { moveBack(s); return true; } if (G.name === 'activate' && s.canClose) { G.next(); return true; } return false; };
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
const mark = (small) => '<img class="mark' + (small ? ' small' : '') + '" src="img/icon.webp" alt="" width="96" height="96">';
screens.lock = (s) => {
  const a = locked(), many = choices().length > 1, w = S.pinWait(), on = S.linked();
  return '<div class="lock"><div class="ltop">' + mark() + '<h1>' + esc(S.data.shop.name) + '</h1>' + (on ? '<p>' + P.dot() + (navigator.onLine === false ? 'لا يوجد اتصال، والدفتر يعمل' : 'متصل بالمتجر المشترك') + '</p>' : '') + '</div>' +
    '<' + (many ? 'button type="button" data-act="lock-who"' : 'div') + ' class="card row whois">' + UI.face(a.name) + '<span class="tx"><b>' + esc(a.name) + '</b><small>' + (a.role === 'owner' ? 'صاحب المحل' : 'شريك') + '</small></span>' + (many ? '<span class="swap">تغيير</span>' : '') + '</' + (many ? 'button' : 'div') + '>' +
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
  G.hide(); if (same) UI.now(); if (parcel) setTimeout(G.receive, 500); UI.lastTouch = Date.now(); if (D.sync.first()) D.sync.run({ full: true }); setTimeout(() => { D.sync.schedule(200); D.native.refreshRate(false); SV.refresh(); }, 350);
}
G.enter = enter;
G.lock = () => { if (!S.account) return; S.flush(); S.account = null; G.show('lock', { v: '' }); };
UI.on({
  'lock-open': tryPin, 'lock-who': async () => { const v = await UI.choose({ title: 'افتح بحساب', cur: locked().id, list: choices().map((a) => ({ v: a.id, t: esc(a.name), s: a.role === 'owner' ? 'صاحب المحل' : 'شريك', ic: 'user' })) }); if (v) { S.data.activeAccountId = v; S.touch(); G.s = { v: '' }; G.draw(); } },
  'lock-now': () => { UI.closeSheets(); G.lock(); }
});

/* ---- choosing a PIN: typed twice ---- */
screens.newpin = (s) => '<div class="lock np"><div class="ltop"><span class="ico1">' + ic(s.first ? 'shield' : 'lock') + '</span><h1>' + (s.first ? 'اكتبه مرة ثانية' : s.partner ? 'اختر رمزًا لهذا الجهاز' : 'اختر رمز القفل') + '</h1><p>' + (s.first ? 'للتأكد من الرمز' : s.partner ? 'ارتبط الجهاز بمتجر ' + esc(S.data.shop.name) : '4 أرقام أو أكثر') + '</p></div><div class="lmid">' + P.dots(s.v.length, s.first ? s.first.length : 4, s.bad) + '<p class="err" role="alert">' + (s.bad ? 'الرمزان مختلفان. اختر الرمز من جديد.' : '') + '</p></div>' + P.pinPad(false) + '<div class="lend">' + (s.first ? '' : btn('متابعة', 'pin-next', { cls: 'ink', ic: 'check', off: s.v.length < 4 })) + '</div></div>';
function newKey(k, s) { s.bad = false; if (k === 'del') s.v = s.v.slice(0, -1); else if (k === 'clear') s.v = ''; else if (k === 'Enter') { pinNext(); return; } else if (/^\d$/.test(k) && s.v.length < 8) s.v += k; G.draw(); if (s.first && s.v.length === s.first.length) setTimeout(pinNext, 60); }
function pinNext() {
  const s = G.s; if (s.v.length < 4) return; if (!s.first) { s.first = s.v; s.v = ''; G.draw(); return; }
  if (s.v !== s.first) { s.first = ''; s.v = ''; s.bad = true; D.native.haptic('bad'); G.draw(); return; }
  const pin = s.v; if (s.partner) { const a = S.data.accounts.find((x) => x.cloudPartner && !x.pinHash); S.setPin(a, pin); a.pinLen = pin.length; S.touch(); S.flush(); enter(a, ''); UI.toast('أهلًا ' + a.name + '، فُتح متجر ' + S.data.shop.name, { good: true }); return; } s.done(pin);
}
UI.on({ 'pin-next': pinNext });

/* ---- activation ---- */
const support = (t) => D.native.whatsapp(SV.PHONE, t);
screens.activate = (s) => '<div class="gsc sc"><div class="ghead">' + (s.canClose ? ib('arrowR', 'gate-close', 'رجوع') : '') + '</div><div class="gbox">' + mark() + '<h1>' + (s.moved ? 'انتقلت سجلاتك' : 'دفتر الديون') + '</h1><p class="say">' + (s.moved ? 'بقي تفعيل هذا التطبيق. أدخل كودك، أو تابع إلى سجلاتك وأدخله لاحقًا.' : 'أدخل كود التفعيل، أو كود الشريك الصادر عن صاحب المحل.') + '</p>' +
  '<form class="form" data-form="activate">' + fld('code', { ic: 'key', ph: 'كود التفعيل', v: s.code || '', dir: 'ltr', caps: true, max: 80, bad: !!s.err }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + btn('تفعيل', '', { submit: true, cls: 'ink', ic: 'check' }) + '</form>' +
  (!S.data.setupDone && !S.readFailed ? btn('نقل بيانات التطبيق القديم', 'move-open', { ic: 'move' }) : '') + (s.other ? btn('طلب نقل الكود إلى هذا الجهاز', 'gate-ask', { ic: 'chat' }) : btn('طلب كود عبر واتساب', 'gate-ask', { ic: 'chat' })) + (SV.TEST && !S.data.setupDone && !S.readFailed ? btn('تجربة بدون كود', 'gate-try', { ic: 'eye' }) : '') + (S.data.setupDone && !S.readFailed && !s.canClose ? btn('متابعة إلى سجلاتي الحالية', 'gate-go', { cls: 'text' }) : '') + (SV.licensed() ? btn('النسخ الاحتياطية المحفوظة', 'gate-backups', { cls: 'text' }) : '') +
  '</div><p class="gfoot"><b dir="ltr">UCHIHA_</b><bdi dir="ltr">+963 942 586 044</bdi></p></div>';
UI.form({
  activate: async (v) => {
    const s = G.s; s.code = v.code; s.err = ''; s.other = false; if (!v.code.trim()) { s.err = 'اكتب الكود أولًا.'; G.draw(); return; } G.draw();
    const r = await SV.activate(v.code); if (!r.ok) { s.err = r.error; s.other = r.code === 'DEVICE_LIMIT'; G.draw(); D.native.haptic('bad'); return; }
    if (r.partner) { await partner(r.partner, s); return; }
    if (S.readFailed) { G.show('backups', { from: 'recover' }); loadBackups(); return; } UI.toast('تم تفعيل التطبيق', { good: true }); G.next();
  },
  setup: (v) => { const s = G.s; Object.assign(s, v); s.err = ''; if (!v.shop.trim() || !v.owner.trim()) { s.err = 'اكتب اسم المحل واسمك.'; s.bad = v.shop.trim() ? 'owner' : 'shop'; G.draw(); return; } G.show('newpin', { v: '', first: '', from: 'setup', fs: s, done: (pin) => create(s, pin) }); }
});
async function partner(info, s) {
  /* A phone that already holds its own book: mixing it with the owner's shop must be a choice. */
  const at = S.linked() ? S.data.cloudSync.storeId || S.data.cloud.storeId : D.sync.former()?.storeId || '';
  if (S.data.setupDone && S.data.clients.length && at !== info.store_id) {
    const v = await UI.choose({ title: at ? 'هذا الدفتر من متجر آخر' : 'على هذا الجهاز دفتر سابق', list: [{ v: 'fresh', t: 'فتح متجر المالك فقط', s: 'نحفظ نسخة من الدفتر السابق أولًا', ic: 'store' }, ...(at ? [] : [{ v: 'merge', t: 'دمج الدفترين', ic: 'link', s: 'يُضاف ' + U.nClients(S.data.clients.length) + ' إلى متجر المالك' }])] }); if (!v) { s.err = ''; G.draw(); return; }
    if (v === 'fresh') { await D.native.exportBackup('UCHIHA-before-join-' + U.today() + '.json'); S.data = S.normalize(S.base()); S.account = null; D.ledger.changed(); D.journal.reset(); D.sale.reload(); D.goods.changed(); }
  }
  const r = await SV.joinAsPartner(info); if (!r.ok) { s.err = r.error; G.draw(); return; } if (S.data.accounts.some((a) => a.cloudPartner && !a.pinHash)) G.show('newpin', { partner: true, v: '', first: '' }); else { UI.toast('ارتبط الجهاز بالمتجر', { good: true }); G.next(); } D.sync.schedule(100);
}
/* ---- first setup ---- */
screens.setup = (s) => '<div class="gsc sc"><div class="ghead"></div><div class="gbox">' + art('store') + '<h1>بيانات المحل</h1><p class="say">اسم المحل يظهر في كشوف الحساب والرسائل. يمكنك تغييره في أي وقت.</p><form class="form" data-form="setup">' + fld('shop', { ic: 'store', ph: 'اسم المحل', v: s.shop ?? (SV.meta().role === 'owner' ? '' : SV.meta().label || ''), bad: s.bad === 'shop', enter: 'next', max: 100 }) + fld('owner', { ic: 'user', ph: 'اسمك', v: s.owner || '', bad: s.bad === 'owner', max: 100 }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + btn('متابعة', '', { submit: true, cls: 'ink', ic: 'check' }) + '</form>' + btn('نقل بيانات التطبيق القديم', 'move-open', { ic: 'move' }) + btn('استعادة نسخة احتياطية', 'gate-restore', { ic: 'history' }) + '</div></div>';
function create(v, pin) { const f = S.normalize(S.base()), a = { id: U.uid('ACC'), name: v.owner.trim(), role: 'owner', pinHash: '', permissions: { purchase: true, payment: true, clients: true } }; f.setupDone = true; f.shop.name = v.shop.trim(); f.accounts = [a]; f.activeAccountId = a.id; S.data = f; S.setPin(a, pin); a.pinLen = pin.length; D.ledger.changed(); S.touch(); S.flush(); S.account = a.id; S.audit('إنشاء الدفتر', 'إعداد التطبيق لأول مرة'); enter(a, ''); }

/* ---- the saved book could not be read ---- */
screens.recover = () => '<div class="gsc sc"><div class="ghead"></div><div class="gbox">' + art('cloudUp') + '<h1>لم يُفتح الدفتر</h1><p class="say">سجلاتك ما زالت على الجهاز ولم نكتب فوقها. قد يكون الهاتف بطيئًا لحظة فتحها، فأعد المحاولة أولًا.</p>' + btn('إعادة المحاولة', 'gate-again', { cls: 'ink', ic: 'refresh' }) + btn('استعادة من ملف نسخة احتياطية', 'gate-file', { ic: 'upload' }) + btn('النسخ المحفوظة في الخدمة', SV.licensed() ? 'gate-backups' : 'gate-activate', { ic: 'history' }) + btn('تواصل مع الإدارة', 'gate-help', { ic: 'headset' }) + '</div></div>';

/* ---- backups kept by the service ---- */
P.backupLines = (a, act) => UI.strips(a.map((b) => UI.row({ k: b.id, act, d: { id: b.id }, lead: UI.ico('history'), t: U.dayName(b.created_at) + '، ' + U.time(b.created_at), s: esc(b.summary?.shop || 'دفتر الديون') + '، ' + U.nClients(Number(b.summary?.clients) || 0) + ' و' + U.nOps(Number(b.summary?.entries) || 0), end: '<span class="swap">' + (act === 'copy-support' ? 'استخراج' : 'استعادة') + '</span>' })), 'bk');
screens.backups = (s) => '<div class="gsc sc"><div class="ghead">' + ib('arrowR', 'gate-back', 'رجوع') + '<h1>النسخ الاحتياطية</h1></div><div class="in">' + (s.err ? UI.empty('cloudOff', s.err, '', btn('إعادة المحاولة', 'gate-reload', { ic: 'refresh' })) : !s.list ? UI.skeleton(5) : s.list.length ? P.backupLines(s.list, 'gate-pick') : UI.empty('history', 'لا توجد نسخ محفوظة', 'اختر ملفًا من الجهاز إذا كانت لديك نسخة.', btn('اختيار ملف', 'gate-file', { ic: 'upload' }))) + '</div></div>';
async function loadBackups() { const s = G.s; s.err = ''; s.list = null; G.draw(); const r = await SV.call('backups'); if (G.s !== s) return; if (r.ok) s.list = r.backups || []; else s.err = SV.errorText(r); G.draw(); }
/* Shows what is inside a copy before it replaces anything. */
P.restoreFrom = async (snapshot) => {
  if (!S.valid(snapshot) || !snapshot.setupDone) { UI.toast('هذا الملف ليس نسخة صالحة من الدفتر. لم نغيّر شيئًا.', { bad: true }); return false; }
  if (S.data.setupDone && !S.readFailed && !S.account) { UI.toast('افتح الدفتر برمزك أولًا، ثم استعد من صفحة النسخ الاحتياطي.', { bad: true }); return false; }
  const last = snapshot.entries.reduce((m, e) => (String(e.createdAt || '') > m ? String(e.createdAt) : m), ''), has = S.data.setupDone && !S.readFailed;
  const ok = await UI.confirm({ title: 'استعادة هذه النسخة؟', text: '<b>' + esc(snapshot.shop?.name || 'دفتر الديون') + '</b><br>' + U.nClients(snapshot.clients.length) + ' و' + U.nOps(snapshot.entries.length) + (snapshot.journal?.sales ? ' و' + U.count(snapshot.journal.sales, 'بيع مقبوض واحد', 'بيعان مقبوضان', 'مبيعات مقبوضة', 'بيعًا مقبوضًا') : '') + (last ? '، آخر دين أو دفعة ' + U.dayName(last) : '') + '.' + (has ? '<br>ستحل محل الدفتر الحالي، ونحفظ نسخة منه على الجهاز قبلها.' + (S.linked() ? ' بعدها يلتحق بالمتجر المشترك من جديد.' : '') : ''), ok: 'استعادة', cls: 'ink' }); if (!ok) return false;
  const r = await D.native.restore(snapshot); if (!r.ok) { UI.toast(r.error, { bad: true }); return false; } UI.resetPages(); lastWho = ''; G.next(); UI.toast('تمت الاستعادة. افتح الدفتر برمزه.', { good: true }); return true;
};
const parse = (t) => { let v = null; try { v = JSON.parse(t); } catch (_e) {} return S.valid(v) && v.setupDone ? v : null; };
P.restoreFile = async () => { const t = await D.native.pickBackup(); if (t) await P.restoreFrom(parse(t)); };

/* ---- the records of the first app ----
   It hands its whole book over as a file: straight to this app through the phone's share list, or by choosing the file here. Nothing changes
   before the person has seen whose book it is and how much is in it, and the first app keeps everything it has. */
let parcel = null; const OLD9 = /Android [89]\b/.test(navigator.userAgent);
const moveBack = (s) => { if (s.got && !s.sent) { s.got = null; s.err = ''; G.draw(); return; } if (s.from) G.show(s.from, s.fs); else G.next(); };
const step = (n, t, s) => '<li><b>' + n + '</b><div><span>' + t + '</span>' + (s ? '<small>' + s + '</small>' : '') + '</div></li>', q1 = (t) => '<em>' + t + '</em>';
function road(here) {
  const name = q1(esc(SV.NAME).replace(/ /g, '&nbsp;')), menu = 'من القائمة اختر ' + q1('النسخ الاحتياطي'), out = 'تحت ' + q1('نسخة البيانات الكاملة') + ' اضغط ' + q1('تصدير نسخة احتياطية JSON');
  if (UI.pc) return step(1, 'على الهاتف افتح التطبيق القديم بحساب صاحب المحل', menu) + step(2, out, 'ثم أرسل الملف إلى هذا الجهاز بالكبل أو عبر Google Drive') + step(3, 'اختر الملف من هنا');
  if (!here) return step(1, 'على الهاتف الذي عليه التطبيق القديم افتحه بحساب صاحب المحل', menu) + step(2, out, 'ثم أرسل الملف إلى هذا الهاتف') + step(3, 'اختر الملف من هنا');
  return step(1, 'افتح التطبيق القديم بحساب صاحب المحل', menu) + step(2, out) + (OLD9 ? step(3, 'ارجع إلى هنا واختر الملف', 'تجده في ذاكرة الهاتف داخل Android ثم data ثم com.uchiha.debtstore ثم files ثم Documents') : step(3, 'من قائمة المشاركة اختر ' + name, 'لم يظهر فيها؟ ارجع إلى هنا واختر الملف من التنزيلات'));
}
screens.move = (s) => {
  const v = s.got, head = '<div class="gsc sc"><div class="ghead">' + ib('arrowR', 'gate-back', 'رجوع') + '</div><div class="gbox">' + art('move');
  if (v) {
    const last = v.entries.reduce((m, e) => (String(e.createdAt || '') > m ? String(e.createdAt) : m), ''), goods = (v.products || []).length, shared = v.cloudSync?.storeId || (v.cloud?.linked && v.cloud.storeId);
    return head + '<h1>راجع ثم انقل</h1><p class="say">هذا محتوى النسخة. يُفتح الدفتر بعد النقل برمز التطبيق القديم نفسه.</p>' + P.facts([['المحل', esc(v.shop?.name || 'دفتر الديون')], ['العملاء', U.fmt(v.clients.length)], ['الديون والدفعات', U.fmt(v.entries.length)], ['الأصناف', goods ? U.fmt(goods) : ''], ['آخر تسجيل', last ? U.dayName(last) + '، ' + U.time(last) : ''], ['الشركاء', shared ? 'تسجّل الدخول بعد النقل ليعودوا' : '']]) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + btn('نقل البيانات', 'move-take', { cls: 'ink', ic: 'check' }) + btn('إلغاء', 'gate-back', { cls: 'text' }) + '</div></div>';
  }
  const here = D.native.oldApp();
  return head + '<h1>نقل بيانات التطبيق القديم</h1><p class="say">ينتقل العملاء والديون والدفعات والبضاعة كما هي، ويبقى التطبيق القديم وبياناته كما هما.</p><ol class="steps">' + road(here) + '</ol>' + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') +
    (here ? btn('فتح التطبيق القديم', 'move-old', { cls: 'ink', ic: 'arrowL' }) : '') + btn('اختيار ملف النسخة', 'move-file', { cls: here ? '' : 'ink', ic: 'upload' }) + '<p class="hint">الشريك لا يحتاج إلى نقل: يكفي أن يدخل كوده في صفحة التفعيل.</p></div></div>';
};
const BADFILE = 'هذا الملف ليس نسخة من دفتر الديون. لم نغيّر شيئًا.', empty1 = () => !S.data.setupDone || S.readFailed;
/* A copy that came through the share list. A locked book is opened first; one that is open asks before anything is replaced. */
G.receive = () => {
  const t = D.native.handed(); if (t) { parcel = parse(t); if (!parcel) { UI.toast(BADFILE, { bad: true }); return; } } if (!parcel) return;
  if (empty1()) { const v = parcel; parcel = null; UI.closeSheets(); if (G.name === 'move' && G.open) { Object.assign(G.s, { got: v, err: '' }); G.draw(); G.el.querySelector('.sc')?.scrollTo(0, 0); } else G.show('move', { got: v, sent: true, from: G.open ? G.name : '', fs: G.s }); return; }
  if (!S.account) { if (!G.open || G.name !== 'lock') G.next(); UI.toast('افتح الدفتر برمزك، ثم نعرض النسخة التي وصلت.', { long: true }); return; }
  const v = parcel; parcel = null; if (G.open && G.name === 'move') G.hide(); P.restoreFrom(v);
};
window.onNativeIncoming = () => G.receive();
UI.on({
  'move-open': () => { const book = !empty1(); G.show('move', { from: book ? '' : G.name, fs: G.s }); }, 'move-old': () => D.native.openOldApp(),
  'move-file': async () => { const s = G.s, t = await D.native.pickBackup(); if (!t) return; const v = parse(t); s.err = ''; if (!v) { s.err = BADFILE; G.draw(); D.native.haptic('bad'); return; } if (empty1()) { s.got = v; G.draw(); G.el.querySelector('.sc')?.scrollTo(0, 0); } else if (await P.restoreFrom(v)) return; },
  'move-take': async () => { const s = G.s; if (!s.got || s.busy) return; s.busy = true; const r = await D.native.restore(s.got); s.busy = false; if (!r.ok) { s.err = r.error; G.draw(); return; } UI.resetPages(); lastWho = ''; D.native.haptic('ok'); if (SV.active()) { G.next(); UI.toast('انتقلت السجلات. افتح الدفتر برمزك.', { good: true }); } else G.show('activate', { moved: true }); }
});
UI.on({
  'gate-close': () => G.next(), 'gate-try': () => G.show('setup'), 'gate-back': () => G.back(), 'gate-go': () => { if (S.account) G.hide(); else G.show('lock', { v: '' }); }, 'gate-ask': () => support(G.s?.other ? 'مرحبًا، أريد نقل تفعيل دفتر الديون إلى هذا الجهاز.\nالكود: ' + String(G.s.code || '').trim() + (S.data.setupDone ? '\nالمحل: ' + S.data.shop.name : '') : 'مرحبًا، أريد طلب كود تفعيل لتطبيق دفتر الديون.'), 'gate-help': () => support(SV.supportText()), 'gate-activate': () => G.show('activate', { canClose: true }),
  'gate-backups': () => { G.show('backups', { from: G.name, fs: G.s }); loadBackups(); }, 'gate-reload': loadBackups, 'gate-again': () => location.reload(), 'gate-file': () => P.restoreFile(),
  'gate-restore': async () => { const v = await UI.choose({ title: 'استعادة نسخة احتياطية', list: [{ v: 'file', t: 'من ملف على الجهاز', ic: 'file' }, { v: 'cloud', t: 'من النسخ المحفوظة في الخدمة', ic: 'cloud' }] }); if (v === 'file') P.restoreFile(); else if (v === 'cloud') UI.acts['gate-backups'](); },
  'gate-pick': async (d) => { const r = await SV.call('download', { backup_id: d.id }); if (!r.ok) { UI.toast(SV.errorText(r), { bad: true }); return; } await P.restoreFrom(r.snapshot); }
});
})();
