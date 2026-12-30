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
function scan() { return new Promise((done) => { if (!has('scanBarcode')) { toast('ماسح الباركود يعمل داخل التطبيق.'); done(''); return; } scanDone = done; safe(() => A().scanBarcode()); }); }
window.onNativeBarcodeScanned = (c) => { const f = scanDone; scanDone = null; f?.(U.latin(c).trim()); };
window.onNativeBarcodeCancelled = () => { const f = scanDone; scanDone = null; f?.(''); };

/* Exchange rate. A pinned price is never replaced, not even by a late answer. */
let rateDone = null;
const rateAge = () => (S.data.rates.updatedAt ? (Date.now() - Date.parse(S.data.rates.updatedAt)) / 36e5 : 1e4);
function refreshRate(force) {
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
  const s = S.data.settings, step = { SYP: U.num(s.rateAlertSyp) || was.SYP / 100, TRY: U.num(s.rateAlertTry) || 0.25 }, moved = Object.keys(was).filter((c) => was[c] > 0 && Math.abs(was[c] - S.rate(c)) >= step[c]);
  if (moved.length) notify('تغير سعر الصرف', 'الدولار أصبح ' + moved.map((c) => U.moneyText(c, S.rate(c))).join(' و '));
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
function exportBackup(name) { S.flush(); exportText(JSON.stringify(S.data), name || 'UCHIHA-backup-' + U.today() + '.json'); }
let pickDone = null;
function pickBackup() { return new Promise((done) => { if (has('pickBackup')) { pickDone = done; safe(() => A().pickBackup()); return; } const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => done(i.files[0] ? await i.files[0].text() : ''); i.click(); }); }
window.onNativeBackupPicked = (t) => { const f = pickDone; pickDone = null; f?.(t); }; window.onNativeBackupCancelled = () => { const f = pickDone; pickDone = null; f?.(''); };
/* Restoring keeps a copy of the current book on the phone first. A linked shop then lines up with the server again. */
function restore(incoming) {
  if (!S.valid(incoming) || !incoming.setupDone) return { ok: false, error: 'هذا الملف ليس نسخة صالحة من الدفتر.' };
  const next = S.normalize(JSON.parse(JSON.stringify(incoming))); const keep = S.linked() ? { sync: S.data.cloudSync, cloud: S.data.cloud } : null;
  if (keep && next.cloudSync?.storeId && next.cloudSync.storeId !== keep.sync.storeId) return { ok: false, error: 'هذه النسخة من متجر آخر غير المتجر المرتبط بهذا الهاتف.' };
  if (keep) { next.cloudSync = { storeId: keep.sync.storeId, userId: keep.sync.userId, linked: true, needFull: true }; next.cloud = { ...keep.cloud, pending: [] }; } else { next.cloudSync = {}; next.cloud = { ...next.cloud, linked: false, storeId: '', pending: [] }; }
  next.tombstones = []; for (const c of next.clients) if (!c.cloudId && !c.remoteId && !c.syncKey) c.restoreLegacy = true; for (const e of next.entries) if (!e.cloudId && !e.remoteId && !e.syncKey) e.restoreLegacy = true;
  const raw = JSON.stringify(next);
  if (has('restoreSecureState')) { if (!safe(() => A().restoreSecureState(raw), false)) return { ok: false, error: 'تعذر حفظ نسخة من الدفتر الحالي، لذلك لم نغيّر شيئًا.' }; }
  else { try { localStorage.setItem(S.STORAGE_KEY + '_before_restore', JSON.stringify(S.data)); } catch (_e) {} }
  S.readFailed = false; S.data = next; S.account = null; D.ledger.changed(); S.touch(); S.flush(); return { ok: true };
}

/* The automatic copy: one file in Google Drive whose content each new copy replaces. Soon after the first record, then at most every 10 minutes, and when leaving the app. */
let snapDue = false, snapAt = 0, snapTimer = null;
const drive = () => safe(() => JSON.parse(A().driveBackupStatus?.() || '{}'), {});
function writeSnapshot() { snapDue = false; clearTimeout(snapTimer); snapTimer = null; if (!has('driveBackup') || !drive().connected) return false; snapAt = Date.now(); S.flush(); safe(() => A().driveBackup(JSON.stringify(S.data))); return true; }
function snapshot() { D.service?.autoBackup?.(); if (!has('driveBackup')) return; snapDue = true; if (snapTimer) return; snapTimer = setTimeout(writeSnapshot, Math.max(20000, 6e5 - (Date.now() - snapAt))); }
document.addEventListener('visibilitychange', () => { if (document.hidden && snapDue) writeSnapshot(); });
function pickDrive() { if (!has('pickDriveBackup')) { toast('Google Drive يعمل داخل التطبيق.'); return; } safe(() => A().pickDriveBackup()); }
function dropDrive() { safe(() => A().disconnectDriveBackup?.()); D.ui?.refresh?.(); }
window.onNativeDriveFolderSelected = (ok) => { if (!ok) toast('لم يُختر مكان للنسخة'); else { writeSnapshot(); if (drive().place === 'phone') toast('هذا المكان على الهاتف نفسه. الأفضل اختيار Google Drive.', { bad: true }); else toast('رُبط Google Drive وبدأت أول نسخة', { good: true }); } D.ui?.refresh?.(); };
window.onNativeDriveBackupResult = (r) => { if (r && !r.ok && r.error !== 'NOT_CONNECTED') toast('تعذر رفع النسخة. نعيد المحاولة مع التسجيل التالي.', { bad: true }); D.ui?.refresh?.(); };

D.native = { has, copy, share, notify, haptic, open, whatsapp, dial, biometric, scan, refreshRate, rateAge, shareBytes, cleanName, csv, exportText, exportBackup, pickBackup, restore, drive, snapshot, writeSnapshot, pickDrive, dropDrive };
})();
