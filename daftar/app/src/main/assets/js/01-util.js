/* Daftar 2.0 — shared helpers: numbers, money, dates, text. */
(function () {
'use strict';
const D = (window.Daftar = window.Daftar || {});
const AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';

/* Typed numbers. Accepts Arabic digits, the Arabic decimal mark, and a comma used as a decimal mark ("12,5"). */
function latin(v) {
  return String(v ?? '').replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[۰-۹]/g, (d) => FA.indexOf(d))
    .replace(/٫/g, '.').replace(/[٬\u00a0\s]/g, '');
}
function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = latin(v).replace(/[₺$]|ل\.?س\.?/g, '');
  if (s.includes(',')) {
    const parts = s.split(',');
    const grouped = !s.includes('.') ? parts.length > 1 && parts.slice(1).every((p) => /^\d{3}$/.test(p)) && !/^-?0?$/.test(parts[0]) : true;
    s = grouped ? s.replace(/,/g, '') : parts.length === 2 ? parts.join('.') : s.replace(/,/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}
const cents = (v) => Math.round((num(v) + Number.EPSILON) * 100);
const round2 = (v) => cents(v) / 100;

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* Whole amounts stay short; an amount with kuruş or cents always shows both digits. */
const fmt = (n) => { const v = round2(n); return Number.isInteger(v) ? nf0.format(v) : nf2.format(v); };
const qty = (n) => nf0.format(round2(n));
const CUR = { TRY: { sym: '₺', name: 'ليرة تركية', short: 'تركي' }, USD: { sym: '$', name: 'دولار', short: 'دولار' }, SYP: { sym: 'ل.س', name: 'ليرة سورية', short: 'سوري' } };
/* The order they are read in: the pound, the dollar, then the Turkish balances left from before. */
const CURS = ['SYP', 'USD', 'TRY'];
function moneyText(cur, v) {
  const n = round2(v), a = fmt(Math.abs(n)), s = n < 0 ? '−' : '';
  return cur === 'SYP' ? s + a + ' ل.س' : s + (CUR[cur]?.sym || '') + a;
}
const money = (cur, v) => '<bdi class="n" dir="ltr">' + moneyText(cur, v) + '</bdi>';

const esc = (s) => String(s ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
/* Names of goods: a number and its unit stay on one line, and a line that is cut short is never cut inside a number. */
const words = (s) => esc(s).replace(/(^|[\s(×x*])(\d[\d.,/]*(?:\s?(?:كغ|كيلو|غرام|غ|ليتر|لتر|مل|ل|سم|م|حبة|حبات|قطعة|قطع|kg|gr?|ml|l|cm))?)(?=[\s،)]|$)/gi, '$1<span class="nu">$2</span>');
const nowIso = () => new Date().toISOString();
const uid = (p) => (p || 'ID') + '-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
function uuid() {
  try { return crypto.randomUUID(); } catch (_e) {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });
  }
}

/* Dates. Everything the shop sees is in the phone's own time zone, never UTC. */
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const p2 = (n) => String(n).padStart(2, '0');
const toDate = (v) => { if (v instanceof Date) return v; if (!v) return null; const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T12:00:00' : v); return isNaN(d) ? null : d; };
const dayKey = (v) => { const d = toDate(v); return d ? d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) : ''; };
const today = () => dayKey(new Date());
const entryDate = (e) => toDate(e.createdAt) || toDate(e.date) || new Date(0);
const entryDay = (e) => dayKey(entryDate(e));
const dmy = (v) => { const d = toDate(v); return d ? p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() : ''; };
const time = (v) => { const d = toDate(v); if (!d) return ''; const h = d.getHours(); return (h % 12 || 12) + ':' + p2(d.getMinutes()) + (h < 12 ? ' ص' : ' م'); };
const stamp = (v) => { const d = toDate(v); return d ? dayName(d) + '، ' + time(d) : ''; };
function daysBetween(a, b) { const x = toDate(a), y = toDate(b); return Math.round((new Date(y.getFullYear(), y.getMonth(), y.getDate()) - new Date(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5); }
function dayName(v) {
  const d = toDate(v); if (!d) return '';
  const k = daysBetween(d, new Date());
  if (k === 0) return 'اليوم'; if (k === 1) return 'أمس';
  if (k > 1 && k < 7) return DAYS[d.getDay()];
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear());
}
function ago(v) {
  const d = toDate(v); if (!d) return '';
  const m = Math.floor((Date.now() - d) / 6e4);
  if (m < 1) return 'الآن'; if (m < 60) return 'قبل ' + count(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
  const h = Math.floor(m / 60); if (h < 24 && daysBetween(d, new Date()) === 0) return 'قبل ' + count(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  return dayName(d);
}
/* Arabic counted nouns: 1 عميل، عميلان، 3 عملاء، 11 عميلًا */
function count(n, one, two, few, many) {
  n = Math.round(n); const r = n % 100;
  if (n === 0) return '0 ' + few; if (n === 1) return one; if (n === 2) return two;
  return fmt(n) + ' ' + (r >= 3 && r <= 10 ? few : many);
}
const nClients = (n) => count(n, 'عميل واحد', 'عميلان', 'عملاء', 'عميلًا');
const nOps = (n) => count(n, 'حركة واحدة', 'حركتان', 'حركات', 'حركة');
const nDays = (n) => count(n, 'يوم واحد', 'يومان', 'أيام', 'يومًا');
/* Search text without diacritics, hamza shapes or letter variants, so "احمد" finds "أحمد". */
const fold = (s) => latin(String(s ?? '').replace(/\s+/g, '\u0001')).replace(/\u0001/g, ' ').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').trim();
const initials = (name) => { const w = String(name || '').trim().split(/\s+/).filter(Boolean); const skip = ['أبو', 'ابو', 'أم', 'ام']; const a = w.length > 1 && skip.includes(w[0]) ? w.slice(1) : w; return (a[0] || '؟').replace(/^ال/, '').charAt(0) || '؟'; };
/* International digits only, for wa.me and tel links. A local Syrian or Turkish mobile gets its country code. */
function phoneIntl(v) {
  let s = latin(v).replace(/[^\d+]/g, ''); if (!s) return '';
  if (s.startsWith('+')) return s.slice(1).replace(/\D/g, ''); if (s.startsWith('00')) return s.slice(2);
  if (/^09\d{8}$/.test(s)) return '963' + s.slice(1); if (/^05\d{9}$/.test(s)) return '90' + s.slice(1);
  if (/^9\d{8}$/.test(s)) return '963' + s; return s;
}
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

D.util = { latin, num, cents, round2, fmt, qty, money, moneyText, CUR, CURS, esc, words, nowIso, uid, uuid, MONTHS, DAYS, toDate, dayKey, today, entryDate, entryDay, dmy, time, stamp, dayName, daysBetween, ago, count, nClients, nOps, nDays, fold, initials, phoneIntl, debounce, wait };
})();
