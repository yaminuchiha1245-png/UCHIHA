/* Daftar 2.0 — activation, the company panel's calls, and encrypted backups kept by the service. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state;
const PHONE = '963942586044', APP = '2.2.1';
let meta = {}, seq = 0; const waiting = new Map();
try { meta = JSON.parse(window.Android?.serviceStatus?.() || '{}'); } catch (_e) {}
/* The test app has a name and a book of its own, and can be tried without a code. */
const TEST = meta.test === true, NAME = String(meta.app_name || 'دفتر الديون'); delete meta.test; delete meta.app_name;
window.onDebtServiceResult = (id, r) => { const w = waiting.get(id); if (!w) return; clearTimeout(w.t); waiting.delete(id); w.done(r || { ok: false }); };
function call(action, args) {
  return new Promise((done) => {
    if (!window.Android?.serviceRequest) { done({ ok: false, error: 'NATIVE_REQUIRED' }); return; }
    const id = 'D' + Date.now() + '-' + (++seq), t = setTimeout(() => { waiting.delete(id); done({ ok: false, error: 'TIMEOUT' }); }, 60000);
    waiting.set(id, { done, t }); try { Android.serviceRequest(action, JSON.stringify(args || {}), id); } catch (_e) { clearTimeout(t); waiting.delete(id); done({ ok: false, error: 'SERVICE_UNAVAILABLE' }); }
  });
}
const TEXT = { INVALID_CODE: 'الكود غير صحيح أو غير مفعّل.', DEVICE_LIMIT: 'هذا الكود مرتبط بجهاز آخر. تواصل مع الإدارة لنقل التفعيل.', PARTNER_LIMIT: 'اكتمل عدد الشركاء في هذا المتجر.', STORE_NOT_FOUND: 'المتجر المرتبط بهذا الكود غير موجود.', SESSION_REQUIRED: 'أدخل كود التفعيل من جديد.', LICENSE_INACTIVE: 'الخدمة موقوفة. بياناتك على الجهاز باقية.', FORBIDDEN: 'هذه الصفحة لإدارة الشركة فقط.', CONSENT_REQUIRED: 'لم يوافق العميل على خدمة النسخ والدعم.', SUPPORT_REASON_REQUIRED: 'اكتب سبب الطلب.', RATE_LIMITED: 'محاولات كثيرة. انتظر دقيقة ثم أعد المحاولة.', INVALID_BACKUP: 'النسخة غير مكتملة أو كبيرة.', BODY_TOO_LARGE: 'حجم النسخة كبير. صدّر نسخة إلى الجهاز وتواصل مع الإدارة.', BACKUP_INTEGRITY: 'تعذر التحقق من سلامة النسخة. لم نغيّر بياناتك.', INVALID_EXPIRY: 'اختر تاريخًا لاحقًا.', LABEL_REQUIRED: 'اكتب اسم العميل.', NOT_FOUND: 'غير موجود.', DATABASE: 'حدث خطأ في الخدمة. حاول بعد قليل.', TIMEOUT: 'الاتصال بطيء ولم يصل الرد. حاول مرة أخرى.', NATIVE_REQUIRED: 'هذه الخدمة تعمل داخل التطبيق.' };
const errorText = (r) => TEXT[r?.error] || 'لا يوجد اتصال بالخدمة. بياناتك محفوظة على الجهاز.';
const licensed = () => !!meta.license_id && !meta.reauth_required;
const active = () => licensed() && meta.active !== false;
const company = () => active() && meta.role === 'owner' && !!S.account;
async function refresh() { if (!licensed()) return; const r = await call('status'); if (r.ok) meta = { ...meta, ...r, reauth_required: false }; else if (r.error === 'SESSION_REQUIRED') { meta.active = false; meta.reauth_required = true; } D.ui?.refresh?.(); }
async function activate(code) {
  const r = await call('activate', { code: U.latin(code) }); if (!r.ok) return { ok: false, error: errorText(r), code: r.error };
  const partner = r.partner; meta = { ...r, reauth_required: false }; delete meta.partner; return { ok: true, partner };
}
/* A partner code signs this phone in to the owner's shop. */
async function joinAsPartner(info) {
  const s = await D.sync.signIn('signin', info.cloud_email, info.cloud_password); if (!s.ok) return { ok: false, error: 'قُبل الكود لكن تعذر ربط المتجر. حاول مرة أخرى.' };
  if (!S.data.setupDone) { const f = S.normalize(S.base()); const a = { id: U.uid('ACC'), name: String(info.label || 'شريك'), role: 'partner', pinHash: '', cloudPartner: true, permissions: { purchase: true, payment: true, clients: true } }; f.setupDone = true; f.shop.name = String(info.store_name || 'دفتر الديون'); f.accounts = [a]; f.activeAccountId = a.id; S.data = f; D.ledger.changed(); }
  D.sync.attach(info.store_id, s.userId, info.cloud_email); S.flush(); return { ok: true };
}

/* ---- encrypted copies kept by the service, only with the shop's consent ---- */
let backupTimer = null, lastAuto = 0; const MOST = 5e6; /* the service takes six million */
async function backupNow(auto) {
  if (!active() || !meta.backup_consent || !S.data.setupDone || S.readFailed || !S.account) return { ok: false, error: 'فعّل الموافقة على النسخ أولًا.' };
  if (auto && Date.now() - lastAuto < 6e5) return { ok: false }; lastAuto = Date.now();
  const r = await call('backup', { snapshot: await D.native.copyUpTo(MOST), app_version: APP }); if (r.ok) { meta.last_backup_at = r.created_at; D.ui?.refresh?.(); return { ok: true }; } return { ok: false, error: errorText(r) };
}
function autoBackup() { if (!meta.backup_consent) return; clearTimeout(backupTimer); backupTimer = setTimeout(() => backupNow(true), 30000); }
async function consent(enabled) { const r = await call('consent', { enabled }); if (!r.ok) return { ok: false, error: errorText(r) }; meta.backup_consent = enabled; return { ok: true }; }
const codeText = (c) => String(c || '').match(/.{1,8}/g)?.join('-') || '';
window.addEventListener('online', () => { refresh(); backupNow(true); });
D.service = { APP, PHONE, TEST, NAME, meta: () => meta, call, errorText, licensed, active, company, refresh, activate, joinAsPartner, backupNow, autoBackup, consent, codeText, supportText: () => 'مرحبًا، أحتاج مساعدة بخصوص تطبيق دفتر الديون.' + (meta.license_id ? '\nرقم الترخيص: ' + meta.license_id : '') };
})();
