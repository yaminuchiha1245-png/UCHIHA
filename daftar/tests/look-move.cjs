/* Pictures of the way from the first app into this one: what a person sees at each step. node tests/look-move.cjs "" [WxH] [light] */
const { start, wait } = require('./harness.cjs'), Demo = require('./demo.js'), AUDIT = require('./audit.cjs'), fs = require('fs');
const OUT = (process.env.SHOTS || '/tmp/daftar-shots') + '/'; fs.mkdirSync(OUT, { recursive: true });
const [W, H] = (process.argv.find((a) => /^\d+x\d+$/.test(a)) || '390x844').split('x').map(Number), light = process.argv.includes('light'), want = (process.argv[2] || '').split(',').filter(Boolean);
(async () => {
  const w = await start(), demo = Demo.seed(w.sim), st = Demo.phone(demo, { pinHash: 'v2$' + Buffer.from('1234').toString('base64') });
  /* What the first app hands over is its whole book: here the demo shop's, with what its server holds. */
  const S = w.sim.t; st.clients = S.customers.map((c) => ({ id: 'C' + c.id.slice(0, 8), name: c.name, phone: c.phone || '', address: c.address || '', area: 'inside', debtLimit: 0, maxDays: 30, createdAt: c.created_at, cloudId: c.id, remoteId: c.id, syncKey: 'cloud-client:' + c.id }));
  st.entries = S.transactions.map((r) => ({ id: 'E' + r.id.slice(0, 8), clientId: 'C' + r.customer_id.slice(0, 8), type: r.kind === 'payment' ? 'payment' : 'purchase', date: r.created_at.slice(0, 10), createdAt: r.created_at, description: r.description || '', originalAmount: r.original_amount, originalCurrency: r.original_currency, usdAmount: r.usd_amount, rateUsdTry: r.rate_usd_try, rateUsdSyp: r.rate_usd_syp, cloudId: r.id, remoteId: r.id, syncKey: 'cloud-entry:' + r.id, createdBy: r.recorded_by_name }));
  st.cloud.email = 'abu.ali@example.com'; delete st.settings.theme; if (light) st.settings.look = 'light'; const file = JSON.stringify(st);
  const dev = (o) => w.device({ extraBridge: true, viewport: { width: W, height: H }, biometric: false, desk: !!o.pc, ...o }), tag = (light ? '-l' : '') + (W === 390 ? '' : '-' + W + 'x' + H);
  const shot = async (d, n) => { if (want.length && !want.some((x) => n.startsWith(x))) return; await wait(420); const a = await d.page.evaluate(AUDIT); if (a.length) console.log(n, JSON.stringify(a).slice(0, 700)); await d.page.screenshot({ path: OUT + n + tag + '.png' }); };
  const dim = async (d) => { if (light) await d.page.evaluate(() => document.documentElement.classList.add('light')); };
  /* a new phone, with the first app on it */
  const a = await dev({ name: 'a', oldApp: true, appName: 'دفتر الديون 2' }), p = a.page, tap = async (s) => { await p.locator(s).last().tap(); await wait(320); }; await dim(a); await shot(a, 'm1-activate');
  await tap('[data-act=move-open]'); await shot(a, 'm2-steps'); await p.evaluate(() => { document.querySelector('#gate .sc').scrollTop = 9999; }); await shot(a, 'm2b-steps-end');
  await p.evaluate((f) => { window.__DEVICE__.incoming = f; window.onNativeIncoming(); }, file); await shot(a, 'm3-arrived'); await p.evaluate(() => { document.querySelector('#gate .sc').scrollTop = 9999; }); await tap('[data-act=move-take]'); await shot(a, 'm4-moved');
  await tap('[data-act=gate-go]'); await shot(a, 'm5-lock'); for (const k of '1234') await p.evaluate((k) => Daftar.gate.key(k), k); await wait(900); await shot(a, 'm6-home'); await p.evaluate(() => Daftar.ui.go('alerts')); await shot(a, 'm7-alerts'); await p.evaluate(() => { Daftar.ui.tab('home'); Daftar.ui.go('sync'); }); await shot(a, 'm8-sync');
  await tap('.page[data-page=sync] [data-act=relogin]'); await shot(a, 'm9-sign-in'); await p.evaluate(() => Daftar.ui.closeSheets()); await wait(300); await tap('[data-act=was-stay]'); await shot(a, 'm10-stay'); await p.evaluate(() => Daftar.ui.closeSheets()); await p.evaluate(() => { Daftar.ui.tab('home'); Daftar.ui.go('backup'); }); await shot(a, 'm11-backup');
  if (a.errors.length) console.log('ERRORS', a.errors.slice(0, 6));
  /* a phone without the first app, a wrong file, a code that belongs to the first app's phone */
  const b = await dev({ name: 'b', file: '{"x":1}' }), q = b.page; await dim(b); await q.locator('[data-act=move-open]').last().tap(); await shot(b, 'm12-other-phone'); await q.locator('[data-act=move-file]').last().tap(); await shot(b, 'm13-wrong-file');
  await q.evaluate(() => Daftar.gate.back()); await q.evaluate(() => { Daftar.service.activate = async () => ({ ok: false, code: 'DEVICE_LIMIT', error: 'هذا الكود مرتبط بجهاز آخر. تواصل مع الإدارة لنقل التفعيل.' }); }); await q.fill('#gate [name=code]', 'ABCD-1234-EFGH'); await q.evaluate(() => document.querySelector('#gate form').requestSubmit()); await shot(b, 'm14-code-elsewhere'); if (b.errors.length) console.log('ERRORS', b.errors.slice(0, 6));
  await w.stop();
})().catch((e) => { console.error(e); process.exit(1); });
