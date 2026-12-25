/* Synthetic ledger with the same size and shape as the busiest store (130 customers, 4,688 rows, 95% TRY). */
module.exports = function big(nC = 130, nE = 4688) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const first = ['أبو خالد', 'أم محمد', 'أحمد', 'محمود', 'سامر', 'حسن', 'عمر', 'يوسف', 'خديجة', 'فاطمة', 'مصطفى', 'إبراهيم', 'علي', 'رامي'], last = ['الحلبي', 'الخطيب', 'العلي', 'الأحمد', 'النجار', 'الحسين', 'شحادة', 'قاسم', 'درويش', 'حمود'];
  const clients = [], entries = [], start = Date.parse('2026-08-30T06:00:00Z'), end = Date.now() - 3600e3;
  for (let i = 0; i < nC; i++) clients.push({ id: 'C' + i, cloudId: 'cc-' + i, remoteId: 'cc-' + i, syncKey: 'client:cc-' + i, name: first[i % 14] + ' ' + last[Math.floor(i / 14)] + (i > 100 ? ' ' + i : ''), phone: rnd() > .4 ? '09' + String(10000000 + Math.floor(rnd() * 89999999)) : '', address: '', area: rnd() > .7 ? 'outside' : 'inside', debtLimit: rnd() > .1 ? [50, 100, 150, 200][Math.floor(rnd() * 4)] : 0, maxDays: 30, pinned: rnd() > .95, notes: '', createdAt: new Date(start + rnd() * 1e9).toISOString(), createdBy: 'المالك' });
  const bal = {}; const items = ['شراء', 'خبز', 'سمنة', 'رز', 'سكر وشاي', 'دخان', 'منظفات', 'حليب', 'بيض', 'زيت'];
  for (let i = 0; i < nE; i++) {
    const c = Math.floor(rnd() * rnd() * nC), at = new Date(start + (end - start) * i / nE + rnd() * 1000).toISOString(), cur = rnd() > .055 ? 'TRY' : 'USD', k = c + cur;
    const pay = rnd() < .071 && (bal[k] || 0) > 100, amt = pay ? Math.floor(bal[k] * (rnd() > .5 ? 1 : .5)) : Math.max(1, Math.round((cur === 'TRY' ? 20 + rnd() * 400 : 1 + rnd() * 20)));
    bal[k] = (bal[k] || 0) + (pay ? -amt : amt); const usd = cur === 'USD' ? amt : Math.round(amt / 41 * 100) / 100;
    entries.push({ id: 'E' + i, cloudId: 'ee-' + i, remoteId: 'ee-' + i, syncKey: 'entry:ee-' + i, clientId: 'C' + c, type: pay ? 'payment' : 'purchase', date: at.slice(0, 10), createdAt: at, description: pay ? 'دفعة' : items[Math.floor(rnd() * 10)], originalAmount: amt, originalCurrency: cur, usdAmount: usd, tryAmount: cur === 'TRY' ? amt : amt * 41, sypAmount: 0, rateUsdTry: 41, rateUsdSyp: 0, paidUsd: pay ? usd : 0, remainingUsd: pay ? 0 : usd, allocations: [], createdBy: rnd() > .4 ? 'الشريك' : 'المالك', authMethod: 'none' });
  }
  return { clients, entries };
};
