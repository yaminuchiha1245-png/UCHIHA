/* Sample shop for screenshots and for the phone preview. Every name and number here is invented. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Demo = make(); })(typeof self !== 'undefined' ? self : this, function () {
  const NAMES = [['أبو خالد الحلبي', 1, 200], ['أم ياسر', 0, 100], ['أحمد الخطيب', 1, 150], ['إبراهيم درويش', 0, 100], ['بشار العلي', 0, 100], ['جمال نجار', 0, 0], ['حسن قاسم', 0, 150], ['خالد شحادة', 0, 100], ['رامي الأحمد', 0, 100], ['زياد حمود', 0, 200], ['سامر الخطيب', 0, 100], ['سعيد مرعي', 0, 100], ['طارق الحسين', 0, 50], ['عمر النجار', 0, 100], ['علاء برهوم', 0, 100], ['فادي سليمان', 0, 150], ['فاطمة الأحمد', 0, 100], ['قاسم الزين', 0, 100], ['كريم عبود', 0, 100], ['محمد الصالح', 0, 100], ['محمود زكور', 0, 200], ['مصطفى جبر', 0, 100], ['نزار حاج علي', 0, 100], ['هيثم معروف', 0, 100], ['وليد السيد', 0, 100], ['يوسف كنعان', 0, 150]];
  const ITEMS = ['خبز', 'خبز ولبن', 'سكر وشاي', 'رز وسمنة', 'زيت', 'دخان', 'منظفات', 'حليب أطفال', 'بيض', 'غاز', 'معلبات', 'شراء', 'شراء', 'قهوة', 'حلويات'];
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
    const P = [['8690504013', 'رز بسمتي 5 كغ', 900, 'SYP'], ['8690504020', 'سكر 1 كغ', 120, 'SYP'], ['8690504037', 'زيت دوار الشمس 1 ل', 270, 'SYP'], ['8690504044', 'شاي 500 غ', 365, 'SYP'], ['8690504051', 'حليب مجفف 400 غ', 4.5, 'USD'], ['8690504068', 'معكرونة 500 غ', 70, 'SYP'], ['8690504075', 'سائل جلي', 155, 'SYP'], ['8690504082', 'قهوة 200 غ', 325, 'SYP']];
    for (const [barcode, name, price, currency] of P) sim.t.products.push({ id: uid(), store_id: store.id, barcode, name, price, currency, active: true, created_by_name: 'أبو علي', created_at: at(now - 60 * DAY), updated_at: at(now - 20 * DAY) });
    const own = sim.addLicense({ code: 'OWNER-PREVIEW', kind: 'owner', label: 'أوتشيها' }); sim.addLicense({ code: 'SHOP-PREVIEW', kind: 'customer', label: 'بقالة أبو علي', phone: '0933 000 111', balance: 12.4 }); void own;
    return { owner, partner, store, customers, rate, pound };
  }
  /* What the phone itself holds before its first sync. */
  function phone(d, o) {
    const now = Date.now(), id = 'ACC-OWNER', iso = (m) => new Date(now - m * 6e4).toISOString(); o = o || {};
    return { version: 1, setupDone: true, shop: { name: 'بقالة أبو علي', phone: '0933 000 111', village: 'القرية', address: '', pdfFooter: 'شكرًا لتعاملكم معنا' }, rates: { usdTry: d.rate, usdSyp: d.pound, trySyp: d.pound / d.rate, updatedAt: iso(95), source: 'LiraScope', manual: false },
      accounts: [{ id, name: 'أبو علي', role: 'owner', pinHash: o.pinHash, pinLen: 4, remoteUserId: d.owner.id, permissions: { purchase: true, payment: true, clients: true } }], activeAccountId: id, clients: [], entries: [], products: [], invoices: [], audit: [],
      deferred: [{ id: 'DEF-1', type: 'purchase', clientId: null, clientName: '', amount: 240, currency: 'SYP', note: 'زبون من بيت الجيران، أسأل عن اسمه', createdAt: iso(200), createdBy: 'أبو علي' }],
      shortages: [{ id: 'SH-1', name: 'زيت دوار الشمس', qty: 'صندوقين', status: 'needed', createdAt: iso(300), createdBy: 'مروان' }, { id: 'SH-2', name: 'سكر', qty: '3 أكياس', status: 'needed', createdAt: iso(900), createdBy: 'أبو علي' }, { id: 'SH-3', name: 'حفاضات رقم 4', qty: '', status: 'ordered', createdAt: iso(1600), createdBy: 'أبو علي' }, { id: 'SH-4', name: 'بطاريات', qty: '2', status: 'bought', createdAt: iso(4000), createdBy: 'مروان' }],
      settings: { autoRates: true, rateRefreshHours: 8, rateAlertTry: 0.25, requireBiometricPayment: false, requireBiometricPurchase: false, rateTemplate: 'سعر الصرف — {SHOP}\n1 دولار = {USD_TRY} ليرة تركية\nآخر تحديث: {TIME}', lockMinutes: 5, clientSort: 'pinned_name', theme: 'light' },
      cloud: { linked: true, storeId: d.store.id, storeName: d.store.name, inviteCode: '', userId: d.owner.id, email: '', role: 'owner', displayName: 'أبو علي', members: [], pending: [] }, cloudSync: { storeId: d.store.id, userId: d.owner.id, linked: true } };
  }
  return { seed, phone };
});
