/* What the on-phone test does inside the page. Kept apart so it can be tried in a browser first: node tests/phone-steps.cjs */
/* 60 customers and about 900 records spread over 300 days. */
const fill = async () => {
  const O = Daftar.ops, S = Daftar.state, one = ['أبو خالد', 'أم ياسر', 'أحمد', 'إبراهيم', 'بشار', 'جمال', 'حسن', 'خالد', 'رامي', 'زياد'], two = ['الحلبي', 'الخطيب', 'درويش', 'نجار', 'قاسم', 'شحادة'], what = ['خبز ولبن', 'سكر وشاي', 'زيت', 'منظفات', 'غاز', ''], t = performance.now(); let n = 0;
  for (const b of two) for (const a of one) {
    const c = O.addClient({ name: a + ' ' + b, phone: '09' + (31000000 + n * 137), maxDays: 30, debtLimit: n % 7 ? 0 : 20 }).client;
    for (let i = 0; i < 14; i++) O.addPurchase({ clientId: c.id, amount: 25 + (n * 37 + i * 85) % 900, currency: i % 5 === 0 ? 'USD' : i < 5 ? 'TRY' : 'SYP', description: what[(n + i) % 6] });
    if (n % 3) await Daftar.sync.pay({ clientId: c.id, amount: 100, currency: 'TRY', opKey: 'fill:' + n }); n++;
  }
  let k = 0; for (const c of S.data.clients) { const mine = S.data.entries.filter((e) => e.clientId === c.id); mine.forEach((e, i) => { e.createdAt = new Date(Date.now() - ((mine.length - 1 - i) * 19 + k % 17) * 864e5 - 36e5).toISOString(); e.date = Daftar.util.dayKey(e.createdAt); }); k++; }
  for (const [x, y, z, q, cat] of [['سكر 1 كغ', 120, 'SYP', 40, 'مواد غذائية'], ['زيت دوار الشمس 5 لتر', 9.5, 'USD', 3, 'مواد غذائية'], ['شاي 500 غ', 365, 'SYP', 0, 'مواد غذائية'], ['كولا 2.25 ل', 185, 'SYP', 60, 'مشروبات'], ['منظف أرضيات برائحة الليمون', 260, 'SYP', 12, 'منظفات']]) { const r = O.addProduct({ name: x, price: y, currency: z, barcode: String(8690000000000 + y * 1000), cat, cost: Math.round(y * 80) / 100, costCur: z, min: 5 }); if (r.ok) Daftar.goods.count(r.product.id, q); }
  /* Two weeks of selling for cash. */
  const goods = Daftar.goods.all(), J = Daftar.journal, B = Daftar.sale, real = O.stampNow; let m = 0; for (let d = 13; d >= 0; d--) for (let i = 0; i < 9; i++) { const at = new Date(Date.now() - d * 864e5 - (d ? 0 : (9 - i) * 6e5)); B.add(goods[m % goods.length], 1 + m % 3); if (m % 4 === 0) B.free(75, 'SYP', 'خبز'); if (m % 3 === 0) B.note('جارنا محمود'); const s = B.cash().sale; void s; m++; void at; } void J; void real; Daftar.box.put('open', 'SYP', 500); Daftar.box.put('out', 'SYP', 150, 'كهربا');
  Daftar.ledger.changed(); S.touch(); Daftar.ui.now(); return [S.data.clients.length, S.data.entries.length, Math.round(performance.now() - t)];
};
/* Opens a page or a sheet; answers how long the code took, and how long until it was drawn. */
const open = async (n) => {
  const u = Daftar.ui, all = Daftar.state.data.clients, c = (all[3] || all[0])?.id, two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const f = { drawer: () => u.acts.drawer(), sort: () => { u.acts['cl-sort'](); }, client: () => u.go('client', { id: c }), record: () => u.go('record', { kind: 'purchase', id: c, key: 'p' + Math.random() }), pay: () => u.go('record', { kind: 'payment', id: c, key: 'q' + Math.random() }), pick: () => { u.acts.record({ kind: 'purchase' }); }, form: () => { Daftar.parts.clientForm({}); }, good: () => u.go('good', { id: Daftar.goods.all()[0].id }), sale: () => u.go('sale', { id: Daftar.journal.day(Daftar.util.today()).sales[0].id }), basket: () => { Daftar.sale.clear(); Daftar.sale.add(Daftar.goods.all()[1], 2); Daftar.sale.free(90, 'SYP', 'خبز'); u.go('sell'); }, sell: () => { Daftar.sale.clear(); u.go('sell'); }, amount: () => { u.acts['sell-free'](); }, product: () => { Daftar.parts.productForm({ id: Daftar.goods.all()[0].id }); }, slip: () => u.acts['sale-slip']({ id: Daftar.journal.day(Daftar.util.today()).sales[0].id }), fx: () => { Daftar.parts.fx(all.find((x) => Daftar.ledger.of(x.id).due.TRY > 0).id); } }[n] || (() => (u.isTab(n) ? u.tab(n) : u.go(n)));
  await two(); const a = performance.now(); f(); const b = performance.now(); await two(); return [Math.round(b - a), Math.round(performance.now() - a)];
};
/* Buttons that lie under the clock or under the phone's own buttons. */
const under = (q) => {
  const page = [...document.querySelectorAll('.page')].filter((x) => !x.hidden).pop(), out = [];
  for (const b of (document.querySelector('#sheets .sh') || page).querySelectorAll('.bar button,.shh button,.recb button,.keys button')) { const r = b.getBoundingClientRect(); if (r.height && (r.top < q.top - 1 || r.bottom > innerHeight - q.bottom + 1) && r.top < innerHeight) out.push((b.getAttribute('aria-label') || b.textContent).trim().slice(0, 20) + ' ' + Math.round(r.top) + '-' + Math.round(r.bottom)); }
  return out;
};
/* The last ones are opened a second time. */
const PAGES = ['home', 'drawer', 'clients', 'sort', 'client', 'record', 'pay', 'pick', 'form', 'fx', 'goods', 'good', 'product', 'cash', 'sell', 'basket', 'amount', 'intake', 'sales', 'sale', 'slip', 'stats', 'sync', 'deferred', 'shortages', 'rates', 'paylog', 'settings', 'backup', 'whatsapp', 'home', 'drawer', 'clients', 'client'];
module.exports = { fill, open, under, PAGES };
if (require.main === module) (async () => {
  const { start, wait } = require('./harness.cjs'), AUDIT = require('./audit.cjs'), w = await start(), d = await w.device({ name: 'steps', extraBridge: true, viewport: { width: 411, height: 914 }, insets: { top: 24, bottom: 48 } }), p = d.page; await wait(400);
  await p.evaluate(() => { Daftar.gate.show('setup'); }); await wait(300); await p.fill('#gate [name=shop]', 'محل الاختبار'); await p.fill('#gate [name=owner]', 'سامر'); await p.evaluate(() => document.querySelector('#gate form').requestSubmit()); await wait(400); for (const v of ['2580', '2580']) { for (const k of v) await p.evaluate((k) => Daftar.gate.key(k), k); await p.evaluate(() => Daftar.gate.key('Enter')); await wait(400); } await wait(500);
  await p.evaluate(() => { const S = Daftar.state.data; S.rates = { ...S.rates, usdTry: 50.9, usdSyp: 143, manual: true, updatedAt: new Date().toISOString() }; }); console.log('filled', await p.evaluate(fill)); await wait(600); const seen = {};
  for (const n of PAGES) { if (n === 'sort') await p.evaluate(() => Daftar.ui.tab('clients')); (seen[n] = seen[n] || []).push((await p.evaluate(open, n)).join('/')); await wait(500); const a = await p.evaluate(AUDIT), b = await p.evaluate(under, { top: 24, bottom: 48 }); if (a.length || b.length) console.log(n, JSON.stringify(a), b); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/step-' + n + '.png' }); await p.evaluate(() => { const u = Daftar.ui; u.closeSheets(); u.tab('home'); }); await wait(350); }
  console.log(JSON.stringify(seen)); if (d.errors.length) console.log('ERRORS', d.errors.slice(0, 5)); await w.stop();
})().catch((e) => { console.error(e); process.exit(1); });
