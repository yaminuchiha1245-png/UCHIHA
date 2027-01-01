/* Daftar 2.0 — phone features: fingerprint, scanner, rates, sharing, files, backups. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state;
const A = () => window.Android || {};
const has = (k) => typeof A()[k] === 'function';
const safe = (f, or) => { try { return f(); } catch (_e) { return or; } };
const toast = (t, o) => D.ui?.toast?.(t, o);

function copy(text) { if (has('copyText')) { safe(() => A().copyText(text)); return; } navigator.clipboard?.writeText(text).then(() => toast('تم النسخ'), () => {}); }
function share(title, text) { if (has('shareText')) safe(() => A().shareText(title, text)); else if (navigator.share) navigator.share({ title, text }).catch(() => {}); else copy(text); }
function notify(title, body) { if (has('notifyUser')) safe(() => A().notifyUser(title, body)); }
function haptic(kind) { if (has('haptic')) safe(() => A().haptic(kind || 'tick')); }
function open(url) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }
const whatsapp = (phone, text) => open('https://wa.me/' + U.phoneIntl(phone) + (text ? '?text=' + encodeURIComponent(text) : ''));
const dial = (phone) => open('tel:' + U.latin(phone));

/* Fingerprint. Answers true, or false when the person should type the PIN instead. */
let bioDone = null;
window.onDaftarBiometric = (ok) => { const f = bioDone; bioDone = null; if (f) f(!!ok); };
function biometric() { return new Promise((done) => { if (!has('requestBiometric')) { done(false); return; } bioDone = done; safe(() => A().requestBiometric('onDaftarBiometric')); }); }

let scanDone = null;
/* One code for a form: read live where the camera can be shown, from a photo on anything older. */
function scan() { if (has('scanShow') && D.scan) return D.scan.once(); return new Promise((done) => { if (!has('scanBarcode')) { toast('ماسح الباركود يعمل داخل التطبيق.'); done(''); return; } scanDone = done; safe(() => A().scanBarcode()); }); }
window.onNativeBarcodeScanned = (c) => { const f = scanDone; scanDone = null; f?.(U.latin(c).trim()); };
window.onNativeBarcodeCancelled = () => { const f = scanDone; scanDone = null; f?.(''); };

/* Since the end of December 2026 the source of the rate answers only to a paid account, and its key may not be kept in an app. Until the shop has a
   source of its own the rate is written by hand, and nothing offers to fetch it. */
const AUTO_RATE = false;
/* Exchange rate. A pinned price is never replaced, not even by a late answer. */
let rateDone = null;
const rateAge = () => (S.data.rates.updatedAt ? (Date.now() - Date.parse(S.data.rates.updatedAt)) / 36e5 : 1e4);
function refreshRate(force) {
  if (!AUTO_RATE) return Promise.resolve(force ? { ok: false, error: 'اكتب سعر اليوم من صفحة سعر الصرف.' } : { ok: true, skipped: true });
  if (S.data.rates.manual === true) return Promise.resolve({ ok: false, error: 'السعر مثبت. ألغِ التثبيت أولًا.' });
  if (!has('refreshRates')) return Promise.resolve({ ok: false, error: 'تحديث السعر يعمل داخل التطبيق.' });
  if (!force && (!S.data.settings.autoRates || rateAge() < U.num(S.data.settings.rateRefreshHours || 8))) return Promise.resolve({ ok: true, skipped: true });
  return new Promise((done) => { const t = setTimeout(() => { rateDone = null; done({ ok: false, error: 'لا يوجد اتصال. بقي آخر سعر محفوظ.' }); }, 30000); rateDone = (r) => { clearTimeout(t); done(r); }; safe(() => A().refreshRates()); });
}
window.onNativeRates = (r) => {
  const f = rateDone; rateDone = null; if (S.data.rates.manual === true) { f?.({ ok: false, error: 'السعر مثبت.' }); return; }
  if (!r?.ok || !(U.num(r.usdTry) > 0)) {
    /* The source asks for a subscription since the end of December 2026. The shop is told, and writes its own rate meanwhile. */
    const shut = /HTTP 40[13]/.test(r?.error || ''); if (shut !== !!S.data.rates.shut) { S.data.rates.shut = shut; S.touch(); }
    f?.({ ok: false, error: shut ? 'مصدر السعر التلقائي متوقف. اكتب السعر وثبّته من هذه الصفحة.' : 'تعذر تحديث السعر. بقي آخر سعر محفوظ.' }); return;
  }
  /* The Syrian rate comes from a second address and may be missing: the last one stays. */
  const was = { SYP: S.rate('SYP'), TRY: S.rate('TRY') }, usdTry = U.num(r.usdTry), usdSyp = U.num(r.usdSyp) || was.SYP; S.data.rates = { usdTry, usdSyp, trySyp: usdSyp / usdTry, updatedAt: U.toDate(r.timestamp) ? r.timestamp : U.nowIso(), source: r.source || 'LiraScope', manual: false }; S.touch();
  const s = S.data.settings, step = U.num(s.rateAlertSyp) || was.SYP / 100;
  if (was.SYP > 0 && Math.abs(was.SYP - S.rate('SYP')) >= step) notify('تغير سعر الصرف', 'الدولار أصبح ' + U.moneyText('SYP', S.rate('SYP')));
  f?.({ ok: true }); D.ui?.refresh?.();
};

/* Files. The app saves to Downloads and opens the share sheet; in a browser the file downloads. */
function saveBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const cleanName = (s) => String(s || '').replace(/[\\/:*?"<>|#&'()\n]/g, ' ').replace(/\s+/g, ' ').trim() || 'ملف';
function shareBytes(bytes, name, mime) {
  if (has('shareFile')) { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); A().shareFile(btoa(s), name, mime); return; }
  saveBlob(new Blob([bytes], { type: mime }), name);
}
function csv(rows, name) { const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"', t = rows.map((r) => r.map(cell).join(',')).join('\n'); if (has('exportCsv')) safe(() => A().exportCsv(t, name)); else saveBlob(new Blob(['\ufeff' + t], { type: 'text/csv' }), name); }
function exportText(t, n) { if (has('exportBackup')) safe(() => A().exportBackup(t, n)); else saveBlob(new Blob([t], { type: 'application/json' }), n); }
/* What goes into a copy: the debts, and the day book of the last days with them. A shared shop has the older days on its server. */
const J = () => D.journal, since = (n) => U.dayKey(new Date(Date.now() - n * 864e5)), reach = () => since(D.share?.on() ? 40 : 200);
const whole = (from) => ({ ...S.data, ...(J() ? { journal: J().export(from) } : {}) });
async function exportBackup(name) { S.flush(); await J()?.fold(''); exportText(JSON.stringify(whole('')), name || 'UCHIHA-backup-' + U.today() + '.json'); }
/* The same, no bigger than a place accepts: fewer days until it fits. */
async function copyUpTo(max) { S.flush(); let v = null; for (const n of [200, 60, 14, 2]) { await J()?.fold(since(n)); v = whole(since(n)); if (new Blob([JSON.stringify(v)]).size <= max) return v; } return { ...S.data }; }
let pickDone = null;
function pickBackup() { return new Promise((done) => { if (has('pickBackup')) { pickDone = done; safe(() => A().pickBackup()); return; } const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => done(i.files[0] ? await i.files[0].text() : ''); i.click(); }); }
/* A copy that the first app handed over through the phone's share list. The phone gives it once. */
const handed = () => (has('takeIncoming') ? String(safe(() => A().takeIncoming(), '') || '') : ''), oldApp = () => has('oldApp') && safe(() => A().oldApp() === true, false), openOldApp = () => safe(() => A().openOldApp());
window.onNativeBackupPicked = (t) => { const f = pickDone; pickDone = null; f?.(t); }; window.onNativeBackupCancelled = () => { const f = pickDone; pickDone = null; f?.(''); };
/* Restoring keeps a copy of the current book on the phone first. A linked shop then lines up with the server again. */
async function restore(copy1) {
  if (!S.valid(copy1) || !copy1.setupDone) return { ok: false, error: 'هذا الملف ليس نسخة صالحة من الدفتر.' }; const { journal, ...incoming } = copy1;
  const next = S.normalize(JSON.parse(JSON.stringify(incoming))); const keep = S.linked() ? { sync: S.data.cloudSync, cloud: S.data.cloud } : null;
  /* The shop this copy belonged to. A device that is not in it keeps its name and what was still on its way there, for when the owner signs in again. */
  const c = next.cloud, from = next.cloudSync.storeId || ((c.linked || next.entries.some((e) => e.cloudId) || next.clients.some((x) => x.cloudId)) && c.storeId) || '', was = from ? { storeId: from, userId: next.cloudSync.userId || c.userId || '', email: c.email || '', name: c.storeName || '', pending: c.pending, tombstones: next.tombstones } : next.cloudWas;
  if (keep && was?.storeId && was.storeId !== keep.sync.storeId) return { ok: false, error: 'هذه النسخة من متجر آخر غير المتجر المرتبط بهذا الجهاز.' }; delete next.cloudWas;
  if (keep) { next.cloudSync = { storeId: keep.sync.storeId, userId: keep.sync.userId, linked: true, needFull: true }; next.cloud = { ...keep.cloud, pending: [] }; } else { next.cloudSync = {}; next.cloud = { ...c, linked: false, storeId: '', pending: [] }; if (was?.storeId) next.cloudWas = was; }
  next.tombstones = []; for (const c of next.clients) if (!c.cloudId && !c.remoteId && !c.syncKey) c.restoreLegacy = true; for (const e of next.entries) if (!e.cloudId && !e.remoteId && !e.syncKey) e.restoreLegacy = true;
  /* A copy from before the day book was kept leaves the one on this device as it is. */
  const raw = JSON.stringify(next), lost = { ok: false, error: 'تعذر حفظ نسخة من الدفتر الحالي، لذلك لم نغيّر شيئًا.' }, back = journal && J() ? await J().import(journal) : () => true; if (!back) return lost;
  if (has('restoreSecureState')) { if (!safe(() => A().restoreSecureState(raw), false)) { back(); return lost; } }
  else { try { localStorage.setItem(S.STORAGE_KEY + '_before_restore', JSON.stringify(S.data)); } catch (_e) {} }
  S.readFailed = false; S.data = next; S.account = null; D.ledger.changed(); S.touch(); S.flush(); D.sale?.reload(); D.goods?.changed(); return { ok: true };
}

/* The automatic copy: one file in Google Drive whose content each new copy replaces. Soon after the first record, then at most every 10 minutes, and when leaving the app. */
let snapDue = false, snapAt = 0, snapTimer = null, snapGap = 6e5;
const drive = () => safe(() => JSON.parse(A().driveBackupStatus?.() || '{}'), {});
function writeSnapshot() { snapDue = false; clearTimeout(snapTimer); snapTimer = null; if (!has('driveBackup') || !drive().connected) return false; snapAt = Date.now(); S.flush(); const text = JSON.stringify(whole(reach())); snapGap = 6e5 * Math.max(1, text.length / 1e6); safe(() => A().driveBackup(text)); return true; }
/* The days that are over are made ready while nobody waits for them, so that leaving the program never has to. */
const ready = () => (J() && drive().connected ? J().fold(reach()) : Promise.resolve());
function snapshot() { D.service?.autoBackup?.(); if (!has('driveBackup')) return; snapDue = true; if (snapTimer) return; if (!snapAt) setTimeout(ready, 3000); snapTimer = setTimeout(() => ready().then(writeSnapshot), Math.max(20000, snapGap - (Date.now() - snapAt))); }
document.addEventListener('visibilitychange', () => { if (document.hidden && snapDue) writeSnapshot(); });
function pickDrive() { if (!has('pickDriveBackup')) { toast('Google Drive يعمل داخل التطبيق.'); return; } safe(() => A().pickDriveBackup()); }
function dropDrive() { safe(() => A().disconnectDriveBackup?.()); D.ui?.refresh?.(); }
window.onNativeDriveFolderSelected = (ok) => { if (!ok) toast('لم يُختر مكان للنسخة'); else { writeSnapshot(); const pc = D.ui?.pc; if (drive().place === 'phone') toast('هذا المكان على الجهاز نفسه. الأفضل ' + (pc ? 'ذاكرة خارجية أو مجلد Google Drive.' : 'اختيار Google Drive.'), { bad: true }); else toast(pc ? 'بدأت النسخة التلقائية' : 'رُبط Google Drive وبدأت أول نسخة', { good: true }); } D.ui?.refresh?.(); };
window.onNativeDriveBackupResult = (r) => { if (r && !r.ok && r.error !== 'NOT_CONNECTED') toast('تعذر حفظ النسخة التلقائية. نعيد المحاولة مع التسجيل التالي.', { bad: true }); D.ui?.refresh?.(); };

/* A computer with printers: which ones it knows, and which it takes by itself. */
const printers = () => safe(() => JSON.parse(A().printers?.() || '{}'), {});
D.native = { autoRate: AUTO_RATE, canPrint: () => has('printImage'), printers, canScan: () => has('scanShow') || has('scanBarcode'), has, copy, share, notify, haptic, open, whatsapp, dial, biometric, scan, refreshRate, rateAge, shareBytes, cleanName, csv, exportText, exportBackup, copyUpTo, pickBackup, handed, oldApp, openOldApp, restore, drive, snapshot, writeSnapshot, pickDrive, dropDrive };
})();
