/* Sample shop for screenshots and for the phone preview. Every name and number here is invented. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Demo = make(); })(typeof self !== 'undefined' ? self : this, function () {
  const NAMES = [['أبو خالد الحلبي', 1, 200], ['أم ياسر', 0, 100], ['أحمد الخطيب', 1, 150], ['إبراهيم درويش', 0, 100], ['بشار العلي', 0, 100], ['جمال نجار', 0, 0], ['حسن قاسم', 0, 150], ['خالد شحادة', 0, 100], ['رامي الأحمد', 0, 100], ['زياد حمود', 0, 200], ['سامر الخطيب', 0, 100], ['سعيد مرعي', 0, 100], ['طارق الحسين', 0, 50], ['عمر النجار', 0, 100], ['علاء برهوم', 0, 100], ['فادي سليمان', 0, 150], ['فاطمة الأحمد', 0, 100], ['قاسم الزين', 0, 100], ['كريم عبود', 0, 100], ['محمد الصالح', 0, 100], ['محمود زكور', 0, 200], ['مصطفى جبر', 0, 100], ['نزار حاج علي', 0, 100], ['هيثم معروف', 0, 100], ['وليد السيد', 0, 100], ['يوسف كنعان', 0, 150]];
  const ITEMS = ['خبز', 'خبز ولبن', 'سكر وشاي', 'رز وسمنة', 'زيت', 'دخان', 'منظفات', 'حليب أطفال', 'بيض', 'غاز', 'معلبات', 'شراء', 'شراء', 'قهوة', 'حلويات'];
  /* The shelves of a village grocery: barcode, name, price, currency, group, what it costs the shop, how many are left, and when to buy more. */
  const ean = (n) => { const s = '621' + String(n).padStart(9, '0'); let k = 0; for (let i = 0; i < 12; i++) k += Number(s[i]) * (i % 2 ? 3 : 1); return s + (10 - k % 10) % 10; };
  const GOODS = [['رز مصري 1 كغ', 175, 'SYP', 'مواد غذائية', 148, 46, 10], ['رز بسمتي 5 كغ', 1050, 'SYP', 'مواد غذائية', 900, 12, 4], ['سكر 1 كغ', 130, 'SYP', 'مواد غذائية', 112, 64, 20], ['زيت دوار الشمس 1 ل', 285, 'SYP', 'مواد غذائية', 248, 5, 12], ['زيت زيتون 1 ل', 6.5, 'USD', 'مواد غذائية', 5.4, 9, 3], ['شاي 500 غ', 430, 'SYP', 'مواد غذائية', 365, 18, 6], ['قهوة 200 غ', 345, 'SYP', 'مواد غذائية', 290, 23, 8], ['معكرونة 500 غ', 85, 'SYP', 'مواد غذائية', 68, 52, 15], ['عدس مجروش 1 كغ', 160, 'SYP', 'مواد غذائية', 134, 27, 8], ['برغل ناعم 1 كغ', 120, 'SYP', 'مواد غذائية', 98, 31, 8], ['رب بندورة 800 غ', 210, 'SYP', 'مواد غذائية', 176, 14, 6], ['ملح 700 غ', 40, 'SYP', 'مواد غذائية', 28, 33, 10],
    ['كولا 2.25 ل', 185, 'SYP', 'مشروبات', 152, 38, 12], ['مياه 1.5 ل', 45, 'SYP', 'مشروبات', 33, 96, 24], ['عصير برتقال 1 ل', 150, 'SYP', 'مشروبات', 121, 22, 8], ['مشروب طاقة', 95, 'SYP', 'مشروبات', 74, 0, 12], ['عيران', 50, 'SYP', 'مشروبات', 38, 30, 10],
    ['حليب مجفف 400 غ', 4.5, 'USD', 'ألبان وأجبان', 3.8, 16, 5], ['لبنة 500 غ', 240, 'SYP', 'ألبان وأجبان', 196, 8, 4], ['جبنة مثلثات', 130, 'SYP', 'ألبان وأجبان', 104, 3, 6], ['بيض طبق 30', 460, 'SYP', 'ألبان وأجبان', 405, 11, 4],
    ['سائل جلي 1 ل', 155, 'SYP', 'منظفات', 122, 19, 6], ['مسحوق غسيل 3 كغ', 5, 'USD', 'منظفات', 4.1, 7, 3], ['كلور 2 ل', 110, 'SYP', 'منظفات', 82, 13, 5], ['محارم 550', 95, 'SYP', 'منظفات', 72, 41, 12],
    ['شيبس عائلي', 60, 'SYP', 'سناك وحلويات', 44, 58, 15], ['بسكويت بالشوكولا', 35, 'SYP', 'سناك وحلويات', 25, 74, 20], ['شوكولا 50 غ', 75, 'SYP', 'سناك وحلويات', 57, 45, 15], ['حلاوة 500 غ', 330, 'SYP', 'سناك وحلويات', 276, 10, 4]].map((g, i) => [ean(4071 + i * 137), ...g]);
  function seed(sim, o) {
    o = o || {}; let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, now = Date.now(), DAY = 864e5, rate = 50.9, pound = 143, SWITCH = now - 24 * DAY; /* the shop wrote in Turkish liras until then, in Syrian pounds since */
    const RATE = { USD: 1, TRY: rate, SYP: pound };
    const owner = sim.addUser('owner@preview', 'preview1', 'أبو علي'), partner = sim.addUser('partner@preview', 'preview2', 'مروان');
    const store = sim.createStore(owner.id, 'بقالة أبو علي', 'أبو علي'); sim.addMember(store.id, partner.id, 'partner', 'مروان'); Object.assign(sim.t.stores[0], { phone: '0933 000 111', village: 'القرية', pdf_footer: 'شكرًا لتعاملكم معنا' });
    const at = (t) => new Date(t).toISOString(), uid = sim.constructor.uuid;
    const customers = NAMES.map(([name, pinned, limit], i) => { const id = uid(), c = { id, store_id: store.id, source_key: 'client:' + id, name, phone: i % 5 === 3 ? null : '09' + (30 + (i % 9)) + ' 555 ' + String(100 + i * 7).slice(-3), address: null, location_type: i % 6 === 4 ? 'outside' : 'inside', debt_limit_usd: limit || null, due_days: i === 12 ? 30 : 90, pinned: !!pinned, whatsapp_opt_in: false, whatsapp_number: null, created_by: owner.id, created_by_name: 'أبو علي', created_at: at(now - 118 * DAY + i * 36e5), updated_at: at(now - 60 * DAY), is_deleted: false }; sim.t.customers.push(c); return c; });
    const bal = customers.map(() => ({ TRY: 0, USD: 0, SYP: 0 })), rows = [];
    const add = (i, kind, cur, amount, t, by, desc, extra) => { const id = uid(), usd = Math.round(amount / RATE[cur] * 100) / 100, c = customers[i]; bal[i][cur] = Math.round((bal[i][cur] + (kind === 'payment' ? -amount : amount)) * 100) / 100; rows.push({ id, store_id: store.id, customer_id: c.id, source_key: 'entry:' + id, kind, description: desc, original_currency: cur, original_amount: amount, usd_amount: usd, rate_to_usd: 1 / RATE[cur], paid_from_row_usd: kind === 'payment' ? usd : 0, remaining_usd: kind === 'payment' ? 0 : usd, recorded_by: by.id, recorded_by_name: by.name, rate_usd_try: rate, rate_usd_syp: t < SWITCH ? null : pound, auth_method: kind === 'payment' ? 'biometric' : 'none', invoice_id: null, created_at: at(t), updated_at: at(t), is_deleted: false, ...extra }); };
    const n = o.rows || 470, start = now - 112 * DAY;
    for (let k = 0; k < n; k++) {
      const day = Math.floor((now - start) / DAY * k / n), d = new Date(start + day * DAY); d.setHours(8 + Math.floor(rnd() * 13), Math.floor(rnd() * 60), Math.floor(rnd() * 60)); if (d > now - 36e5) continue;
      const i = Math.floor(Math.pow(rnd(), 1.5) * customers.length), by = rnd() > 0.55 ? owner : partner, pay = rnd() < 0.34, late = +d >= SWITCH, cur = rnd() < 0.09 ? 'USD' : !late ? 'TRY' : pay && bal[i].TRY > 700 && rnd() < 0.5 ? 'TRY' : 'SYP', b = bal[i][cur];
      if (b > { TRY: 700, SYP: 1500, USD: 12 }[cur] && pay) { const all = rnd() > 0.45, a = all ? b : cur !== 'USD' ? Math.round(b * 0.6 / 50) * 50 : Math.round(b * 0.6); add(i, 'payment', cur, a, d, by, 'دفعة'); continue; }
      add(i, 'purchase', cur, cur === 'TRY' ? Math.max(15, Math.round((20 + rnd() * rnd() * 640) / 5) * 5) : cur === 'SYP' ? Math.max(25, Math.round((60 + rnd() * rnd() * 1900) / 25) * 25) : Math.max(1, Math.round((1 + rnd() * 14) * 2) / 2), d, by, ITEMS[Math.floor(rnd() * ITEMS.length)]);
    }
    /* A few people stand out: one over his limit, one who has not paid for long. */
    add(9, 'purchase', 'USD', 185, now - 17 * DAY - 2e7, owner, 'براد صغير مستعمل'); add(12, 'purchase', 'TRY', 1450, now - 47 * DAY, partner, 'مونة الشهر'); add(12, 'purchase', 'TRY', 980, now - 41 * DAY, owner, 'سمنة وزيت');
    /* And a few owe nothing. */
    for (const i of [13, 17, 22]) for (const cur of ['TRY', 'USD', 'SYP']) if (bal[i][cur] > 0) add(i, 'payment', cur, bal[i][cur], now - (2 + i % 4) * DAY, owner, 'دفعة');
    /* Today. */
    const t0 = new Date(now); const mins = [16, 41, 78, 130, 176, 215, 262].filter((m) => new Date(now - m * 6e4).getDate() === t0.getDate());
    const today = [[0, 'purchase', 'SYP', 350, partner, 'خبز ولبن'], [2, 'purchase', 'SYP', 1200, owner, 'رز وسمنة'], [7, 'payment', 'SYP', 2000, owner, 'دفعة'], [10, 'purchase', 'SYP', 175, partner, 'دخان'], [16, 'purchase', 'USD', 6.5, owner, 'حليب أطفال'], [20, 'purchase', 'SYP', 800, partner, 'منظفات'], [4, 'purchase', 'SYP', 250, owner, 'خبز']];
    if (bal[7].SYP < 2600) add(7, 'purchase', 'SYP', 3400, now - 3 * DAY, owner, 'مونة'); mins.forEach((m, k) => { const x = today[k]; add(x[0], x[1], x[2], x[3], now - m * 6e4, x[4], x[5]); });
    rows.sort((a, b) => (a.created_at < b.created_at ? -1 : 1)); /* keep only payments that were covered when they were made */
    const run = new Map(); for (const r of rows) { const k = r.customer_id + r.original_currency, c = Math.round(r.original_amount * 100), b = run.get(k) || 0; if (r.kind === 'payment') { if (c > b) { if (b <= 0) continue; r.original_amount = b / 100; r.usd_amount = Math.round(b / 100 / RATE[r.original_currency] * 100) / 100; run.set(k, 0); } else run.set(k, b - c); } else run.set(k, b + c); sim.t.transactions.push(r); }
    for (const g of GOODS) sim.t.products.push({ id: uid(), store_id: store.id, barcode: g[0], name: g[1], price: g[2], currency: g[3], active: true, created_by_name: 'أبو علي', created_at: at(now - 60 * DAY), updated_at: at(now - 20 * DAY) });
    const own = sim.addLicense({ code: 'OWNER-PREVIEW', kind: 'owner', label: 'أوتشيها' }); sim.addLicense({ code: 'SHOP-PREVIEW', kind: 'customer', label: 'بقالة أبو علي', phone: '0933 000 111', balance: 12.4 }); void own;
    return { owner, partner, store, customers, rate, pound, goods: sim.t.products.map((p) => p.id) };
  }
  /* What the phone itself holds before its first sync. */
  function phone(d, o) {
    const now = Date.now(), id = 'ACC-OWNER', iso = (m) => new Date(now - m * 6e4).toISOString(); o = o || {};
    return { version: 1, setupDone: true, shop: { name: 'بقالة أبو علي', phone: '0933 000 111', village: 'القرية', address: '', pdfFooter: 'شكرًا لتعاملكم معنا' }, rates: { usdTry: d.rate, usdSyp: d.pound, trySyp: d.pound / d.rate, updatedAt: iso(95), source: 'LiraScope', manual: false },
      accounts: [{ id, name: 'أبو علي', role: 'owner', pinHash: o.pinHash, pinLen: 4, remoteUserId: d.owner.id, permissions: { purchase: true, payment: true, clients: true } }], activeAccountId: id, clients: [], entries: [], products: GOODS.map((g, i) => ({ id: 'PRD-' + i, remoteId: (d.goods || [])[i], barcode: g[0], name: g[1], price: g[2], currency: g[3], cat: g[4], cost: g[5], costCur: g[3], track: true, min: g[7], active: true, createdAt: iso(9e4), createdBy: 'أبو علي' })), invoices: [], audit: [],
      deferred: [{ id: 'DEF-1', type: 'purchase', clientId: null, clientName: '', amount: 240, currency: 'SYP', note: 'زبون من بيت الجيران، أسأل عن اسمه', createdAt: iso(200), createdBy: 'أبو علي' }],
      shortages: [{ id: 'SH-1', name: 'زيت دوار الشمس', qty: 'صندوقين', status: 'needed', createdAt: iso(300), createdBy: 'مروان' }, { id: 'SH-2', name: 'سكر', qty: '3 أكياس', status: 'needed', createdAt: iso(900), createdBy: 'أبو علي' }, { id: 'SH-3', name: 'حفاضات رقم 4', qty: '', status: 'ordered', createdAt: iso(1600), createdBy: 'أبو علي' }, { id: 'SH-4', name: 'بطاريات', qty: '2', status: 'bought', createdAt: iso(4000), createdBy: 'مروان' }],
      settings: { autoRates: true, rateRefreshHours: 8, rateAlertTry: 0.25, requireBiometricPayment: false, requireBiometricPurchase: false, rateTemplate: 'سعر الصرف — {SHOP}\n1 دولار = {USD_TRY} ليرة تركية\nآخر تحديث: {TIME}', lockMinutes: 5, clientSort: 'pinned_name', theme: 'light', look: typeof process !== 'undefined' && process.argv?.includes('light') ? 'light' : 'dark' },
      cloud: { linked: true, storeId: d.store.id, storeName: d.store.name, inviteCode: '', userId: d.owner.id, email: '', role: 'owner', displayName: 'أبو علي', members: [], pending: [] }, cloudSync: { storeId: d.store.id, userId: d.owner.id, linked: true } };
  }
  /* The day book this phone kept: six weeks of cash sales, what left the box, and what stands on the shelves now. Small files by name. */
  function journal(d, o) {
    o = o || {}; let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)], now = new Date(o.now || Date.now()), p2 = (n) => String(n).padStart(2, '0'), key = (x) => x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()), files = {}; let seq = 0, no = 0, n = 0;
    const FAVE = [2, 13, 26, 0, 25, 12, 7, 20, 27, 6, 3, 21, 24, 16, 5, 18], WHO = ['', '', '', '', '', '', 'أبو سمير', 'جارنا محمود', 'أم حسن', 'أبو وليد', 'شغيلة الورشة', 'خالد السائق', 'طلبية المدرسة', 'أبو نزار'], id = (p) => p + '-' + (++n).toString(36).toUpperCase().padStart(5, '0');
    for (let back = o.days || 43; back >= 0; back--) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back), today = back === 0, f = { sales: [], moves: [], cash: [] }, busy = [1, .8, .85, .9, 1.25, .55, 1.1][day.getDay()], end = today ? +now - 4 * 6e4 : +day + 21.6 * 36e5, from = +day + 8 * 36e5, k = Math.max(today ? 3 : 0, Math.round((13 + rnd() * 9) * busy * Math.max(0, Math.min(1, (end - from) / 48e6))));
      if (end > from) {
        f.cash.push({ id: id('BOX'), rid: '', at: new Date(from).toISOString(), by: 'أبو علي', k: 'open', cur: 'SYP', amount: 500, note: '', s: ++seq });
        const times = Array.from({ length: k }, () => from + rnd() * (end - from)).sort((a, b) => a - b);
        for (const at of times) {
          const items = [], m = 1 + Math.floor(rnd() * rnd() * 5); for (let i = 0; i < m; i++) { const j = rnd() < .72 ? pick(FAVE) : Math.floor(rnd() * GOODS.length), g = GOODS[j]; if (items.some((x) => x.id === 'PRD-' + j)) continue; items.push({ id: 'PRD-' + j, name: g[1], barcode: g[0], price: g[2], cur: g[3], qty: rnd() < .7 ? 1 : 2 + Math.floor(rnd() * 3), cost: g[5], costCur: g[3], t: 1 }); }
          if (rnd() < .13) items.push({ id: '', name: pick(['خبز', 'خضرة', 'خبز', 'مبلغ']), barcode: '', price: pick([40, 60, 90, 120]), cur: 'SYP', qty: 1 });
          const usd = items.every((x) => x.cur === 'USD'), sum = Math.round(items.reduce((q, x) => q + x.price * x.qty * (x.cur === 'USD' ? d.pound : 1), 0)), dollars = usd || rnd() < .06, by = rnd() > .4 ? 'أبو علي' : 'مروان';
          f.sales.push({ id: id('SAL'), rid: '', no: ++no, at: new Date(at).toISOString(), by, cur: dollars ? 'USD' : 'SYP', amount: dollars ? Math.round(sum / d.pound * 100) / 100 : sum, note: pick(WHO), person: '', items, rate: { syp: d.pound, try: d.rate }, s: ++seq });
        }
        const out = (h, note, amount, cur) => { const at = +day + h * 36e5; if (at < end) f.cash.push({ id: id('BOX'), rid: '', at: new Date(at).toISOString(), by: 'أبو علي', k: 'out', cur: cur || 'SYP', amount, note, s: ++seq }); };
        if (back % 6 === 2) out(11, 'أجرة عامل', 700); if (back % 15 === 4) out(12.5, 'كهربا', 950); if (back % 9 === 3) out(10, 'مواصلات', 180); if (today) out(9.2, 'فراطة بنزين', 150);
        if (back % 7 === 5) { const ref = id('IN'); for (const j of [pick(FAVE), pick(FAVE), 13]) f.moves.push({ id: id('MOV'), rid: '', at: new Date(from + 5e6).toISOString(), by: 'أبو علي', p: 'PRD-' + j, q: 24, k: 'in', ref, note: 'تاجر الجملة', cost: GOODS[j][5], cur: GOODS[j][3], s: ++seq }); }
      }
      files['day-' + key(day)] = JSON.stringify(f);
    }
    files.stock = JSON.stringify({ seq, day: key(now), q: Object.fromEntries(GOODS.map((g, i) => ['PRD-' + i, g[6]])) }); return files;
  }
  /* The same day book on the shop's server, as if its devices had been sharing it all along. */
  function share(sim, d, files) {
    const uid = sim.constructor.uuid, there = (p) => d.goods[Number(String(p).slice(4))] || null, now = new Date().toISOString(), T = sim.t;
    for (const k of Object.keys(files)) {
      if (!/^day-/.test(k)) continue; const f = JSON.parse(files[k]), row = (r, x) => { r.rid = r.rid || uid(); r.up = 1; return { id: r.rid, store_id: d.store.id, note: r.note || '', recorded_by_name: r.by, created_at: r.at, updated_at: r.at, ...x }; }, open = { void_at: null, void_by_name: '' };
      for (const r of f.sales) T.pos_sales.push(row(r, { ...open, number: r.no, sold_at: r.at, currency: r.cur, amount: r.amount, person: r.person || '', customer_id: null, items: r.items.map((i) => ({ p: there(i.id), n: i.name, b: i.barcode, u: i.price, c: i.cur, q: i.qty, k: i.cost, kc: i.costCur, ...(i.t ? { t: 1 } : {}) })), rate_usd_syp: d.pound, rate_usd_try: d.rate, counted: true }));
      for (const r of f.moves) T.pos_moves.push(row(r, { product_id: there(r.p), kind: r.k, quantity: r.q, counted: true, counted_to: r.to === undefined ? null : r.to, cost: r.cost || null, cost_currency: r.cost ? r.cur : null, ref: r.ref || '', moved_at: r.at }));
      for (const r of f.cash) T.pos_cash.push(row(r, { ...open, kind: r.k, currency: r.cur, amount: r.amount, ref: r.ref || '', moved_at: r.at }));
      files[k] = JSON.stringify(f);
    }
    const q = JSON.parse(files.stock).q; GOODS.forEach((g, i) => { T.pos_stock.push({ product_id: d.goods[i], store_id: d.store.id, quantity: q['PRD-' + i] || 0, updated_at: now }); Object.assign(T.products.find((p) => p.id === d.goods[i]), { category: g[4], cost: g[5], cost_currency: g[3], min_quantity: g[7], track_quantity: true }); });
    const at = Date.parse(now); files.share = JSON.stringify({ store: d.store.id, from: 0, days: [], cur: { sales: at, moves: at, cash: at, stock: at } }); return files;
  }
  return { seed, phone, journal, share, GOODS };
});
