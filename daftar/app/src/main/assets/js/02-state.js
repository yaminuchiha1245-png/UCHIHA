/* Daftar 2.0 — the saved book: same storage and same shape as version 1.x, so an update keeps every record. */
(function () {
'use strict';
const D = window.Daftar, U = D.util;
const STORAGE_KEY = 'uchiha_debt_store_state_v1';
const native = () => window.Android || null;

function base() {
  return {
    version: 1, setupDone: false,
    shop: { name: 'دفتر الديون', phone: '', village: '', address: '', pdfFooter: 'شكراً لتعاملكم معنا' },
    rates: { usdTry: 0, usdSyp: 0, trySyp: 0, updatedAt: null, source: 'غير محدد', manual: false },
    accounts: [], activeAccountId: null, clients: [], entries: [], deferred: [], shortages: [], products: [], invoices: [],
    settings: { look: 'dark', brand: 'blue', autoRates: true, rateRefreshHours: 8, rateAlertTry: 0.25, requireBiometricPayment: true, requireBiometricPurchase: false,
      rateTemplate: 'سعر الصرف — {SHOP}\n1 دولار = {USD_SYP} ليرة سورية\nآخر تحديث: {TIME}', rateAlertSyp: 0, lockMinutes: 5, clientSort: 'pinned_name' },
    audit: []
  };
}
/* Rate messages earlier versions came with. A shop that never changed its text gets the new one, with the Syrian rate in it. */
const OLD_RATE_TEXT = /^(💱 (سعر|أسعار) الصرف — \{SHOP\}\n🇺🇸 1 USD = \{USD_TRY\} TRY\n(🇺🇸 1 USD = \{USD_SYP\} SYP\n)?(🇹🇷 1 TRY = \{TRY_SYP\} SYP\n)?🕐 آخر تحديث: \{TIME\}|سعر الصرف — \{SHOP\}\n(1 دولار = \{USD_SYP\} ليرة سورية\n)?1 دولار = \{USD_TRY\} ليرة تركية\nآخر تحديث: \{TIME\})$/;
/* A file we did not write, or one that is damaged, must never replace the book. */
function valid(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || v.__read_error) return false;
  if (typeof v.setupDone !== 'boolean') return false;
  for (const k of ['clients', 'entries', 'accounts']) {
    if (!Array.isArray(v[k])) return false;
    const seen = new Set();
    for (const row of v[k]) { if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !row.id || seen.has(row.id)) return false; seen.add(row.id); }
  }
  for (const k of ['products', 'invoices', 'deferred', 'shortages', 'audit']) if (v[k] !== undefined && !Array.isArray(v[k])) return false;
  if (!v.setupDone && (v.clients.length || v.entries.length || v.accounts.length)) return false;
  return !v.setupDone || v.accounts.length > 0;
}
const SYP_FROM = Date.parse('2026-12-27T00:00:00Z');
function normalize(s) {
  const b = base();
  const out = { ...b, ...s, shop: { ...b.shop, ...(s.shop || {}) }, rates: { ...b.rates, ...(s.rates || {}) }, settings: { ...b.settings, ...(s.settings || {}) } };
  for (const k of ['deferred', 'shortages', 'products', 'invoices', 'audit']) if (!Array.isArray(out[k])) out[k] = [];
  if (out.rates.manual === true || /يدوي|manual/i.test(String(out.rates.source || ''))) { out.rates.manual = true; out.settings.autoRates = false; }
  for (const p of out.products) { if (p.active === undefined) p.active = true; if (!U.CURS.includes(p.currency)) p.currency = 'SYP'; p.price = U.num(p.price); }
  for (const i of out.invoices) { if (!Array.isArray(i.items)) i.items = []; if (!i.status) i.status = 'active'; i.totals = { SYP: 0, USD: 0, TRY: 0, ...(i.totals || {}) }; }
  if (OLD_RATE_TEXT.test(String(out.settings.rateTemplate || '').trim())) out.settings.rateTemplate = b.settings.rateTemplate;
  /* The Syrian pound joined the ledger with this version. Rows in it from the first versions were settled by other rules and stay in the archive, once and for all. */
  if (!out.sypSince) { for (const e of out.entries) if (e.originalCurrency === 'SYP' && !e.cloudId && Date.parse(e.createdAt || e.date || 0) < SYP_FROM) e.archived = true; out.sypSince = U.nowIso(); }
  const c = (out.cloud = { linked: false, storeId: '', storeName: '', inviteCode: '', userId: '', email: '', role: '', displayName: '', members: [], pending: [], online: false, lastSyncAt: null, lastError: '', ...(s.cloud || {}) });
  if (!Array.isArray(c.pending)) c.pending = []; if (!Array.isArray(c.members)) c.members = [];
  out.cloudSync = { ...(s.cloudSync || {}) };
  if (!Array.isArray(out.tombstones)) out.tombstones = [];
  return out;
}

const S = (D.state = { data: base(), readFailed: false, rev: 0, account: null });
let dirty = false, timer = null, lastSaved = '';
const listeners = [];

function load() {
  try {
    const A = native(); let raw = '', secure = false;
    if (A?.loadSecureState) { secure = true; raw = A.loadSecureState() || ''; }
    if (!raw) {
      raw = localStorage.getItem(STORAGE_KEY) || '';
      if (raw && secure) {
        if (!valid(JSON.parse(raw))) throw new Error('invalid legacy state');
        if (A.preserveLegacyState && !A.preserveLegacyState(raw)) throw new Error('checkpoint failed');
        if (!writeRaw(raw)) throw new Error('save failed');
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    if (!raw) { S.data = base(); S.data = normalize(S.data); return; }
    const parsed = JSON.parse(raw);
    if (!valid(parsed)) throw new Error('unreadable saved state');
    S.data = normalize(parsed);
  } catch (_e) { S.readFailed = true; S.data = normalize(base()); }
}
function writeRaw(raw) {
  const A = native();
  if (A?.saveSecureStateChecked) return !!A.saveSecureStateChecked(raw);
  if (A?.saveSecureState) { try { A.saveSecureState(raw); return true; } catch (_e) { return false; } }
  try { localStorage.setItem(STORAGE_KEY, raw); return true; } catch (_e) { return false; }
}
/* touch(): data changed. Screens re-read it now; the file is written once for the whole action, right after the next paint. */
function touch() { S.rev++; dirty = true; if (!timer) timer = setTimeout(flush, 60); for (const f of listeners) f(); }
/* flush(): write now. Money actions call it directly and roll back when it answers false. */
function flush() {
  clearTimeout(timer); timer = null;
  if (S.readFailed) return false; if (!dirty) return true;
  const raw = JSON.stringify(S.data);
  if (raw === lastSaved) { dirty = false; return true; }
  if (!writeRaw(raw)) { D.ui?.toast?.('تعذر الحفظ على هذا الجهاز. أبقِ التطبيق مفتوحًا وصدّر نسخة احتياطية.', { bad: true }); return false; }
  lastSaved = raw; dirty = false; return true;
}
function audit(action, details) {
  S.data.audit.unshift({ id: U.uid('AUD'), at: U.nowIso(), by: account()?.name || 'النظام', action, details: details || '' });
  if (S.data.audit.length > 500) S.data.audit.length = 500;
}

/* ---- accounts, PIN, permissions ---- */
const account = () => S.data.accounts.find((a) => a.id === S.account) || null;
const listed = () => S.data.accounts.find((a) => a.id === S.data.activeAccountId) || S.data.accounts[0] || null;
function legacyPinHash(pin) {
  let h = 2166136261 >>> 0; const s = 'UCHIHA::' + String(pin);
  for (let r = 0; r < 2500; r++) for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + r; h = Math.imul(h, 16777619) >>> 0; }
  return ('00000000' + h.toString(16)).slice(-8);
}
function pinHash(pin) { try { if (native()?.hashPin) return native().hashPin(String(pin)); } catch (_e) {} return legacyPinHash(pin); }
/* Wrong PINs lock the form, also in the "confirm payment" sheet, and the count survives closing the app. */
function pinWait() { const l = S.data.pinLock || {}; return Math.max(0, Math.ceil(((l.until || 0) - Date.now()) / 1000)); }
function checkPin(acc, pin) {
  if (!acc || pinWait()) return false;
  const p = U.latin(pin), strong = pinHash(p);
  let ok = acc.pinHash === strong;
  if (!ok && acc.pinHash === legacyPinHash(p)) { acc.pinHash = strong; ok = true; }
  const l = (S.data.pinLock = S.data.pinLock || { fails: 0, until: 0 });
  if (ok) { if (l.fails) { l.fails = 0; l.until = 0; touch(); } return true; }
  l.fails++; if (l.fails % 5 === 0) l.until = Date.now() + Math.min(15, l.fails / 5) * 30000;
  touch(); return false;
}
function setPin(acc, pin) { acc.pinHash = pinHash(U.latin(pin)); touch(); }

const linked = () => !!(S.data.cloudSync?.storeId && (S.data.cloudSync.linked || S.data.cloud.linked)) || !!(S.data.cloud.linked && S.data.cloud.storeId);
const member = () => S.data.cloudSync?.member || null;
/* Members keep full control of the book. When the shop is linked, what the server refuses for a member is not offered to him. */
const FLAG = { purchase: 'can_record_purchases', payment: 'can_record_payments', clients: 'can_add_clients', editPurchase: 'can_edit_purchases', deletePurchase: 'can_delete_purchases', deleteCustomer: 'can_delete_customers' };
function can(perm) {
  if (!account()) return false; if (!linked()) return true;
  const m = member();
  if (m) return m.role === 'owner' || m[FLAG[perm]] === true;
  return account().role === 'owner' || !['deletePurchase', 'deleteCustomer'].includes(perm);
}
const storeOwner = () => !!account() && (!linked() || (member() ? member().role === 'owner' : account().role === 'owner'));

/* ---- exchange rate ---- */
/* Pounds or liras for one dollar. */
const rate = (cur) => (cur === 'USD' ? 1 : U.num(cur === 'SYP' ? S.data.rates?.usdSyp : S.data.rates?.usdTry));
const hasRate = (cur) => rate(cur) > 0;
/* An amount in all three. r: the rates of another day, { usdTry, usdSyp }. Null when the rate it needs is missing. */
function convert(amount, cur, r) {
  const a = U.num(amount), k = r || S.data.rates || {}, t = U.num(k.usdTry), p = U.num(k.usdSyp), d = cur === 'USD' ? 1 : cur === 'SYP' ? p : t; if (!(a > 0) || !(d > 0)) return null;
  const usd = a / d; return { usd: U.round2(usd), try: U.round2(cur === 'TRY' ? a : usd * t), syp: U.round2(cur === 'SYP' ? a : usd * p) };
}

/* The Turkish lira is written no more. A price or a sum that still stands in it, in the money of today: pounds, or dollars without a rate for
   the pound. Null when nobody knows what a dollar was in liras. Anything else comes back as it is. */
const past = (amount, cur) => { if (cur !== 'TRY') return { amount: U.num(amount), cur }; const v = convert(amount, 'TRY'); return v && (hasRate('SYP') ? { amount: Math.max(1, Math.round(v.syp)), cur: 'SYP' } : { amount: v.usd, cur: 'USD' }); };

document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
window.addEventListener('pagehide', flush);
Object.assign(S, { STORAGE_KEY, base, valid, normalize, load, touch, flush, audit, onChange: (f) => listeners.push(f), currentAccount: account, listedAccount: listed, pinHash, checkPin, pinWait, setPin, linked, member, can, storeOwner, rate, hasRate, past, convert, native });
})();
