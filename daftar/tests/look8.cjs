/* The pages as they are on a computer, inside the Windows program. */
const { start, wait } = require('./harness.cjs'); const Demo = require('./demo.js'), AUDIT = require('./audit.cjs'), fs = require('fs');
const OUT = (process.env.SHOTS || '/tmp/daftar-shots') + '/'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const w = await start(), demo = Demo.seed(w.sim), st = Demo.phone(demo, { pinHash: 'v2$' + Buffer.from('1234').toString('base64') }); w.sim.sessions.look = w.sim.licenses.find((l) => l.kind === 'owner').id; st.settings.desk = false; /* as a copy from a phone may say */
  const d = await w.device({ name: 'look', pc: true, printers: ['XP-80C', 'Microsoft Print to PDF'], session: { userId: demo.owner.id, email: 'x' }, state: st, blocks: Demo.share(w.sim, demo, Demo.journal(demo)), extraBridge: true, viewport: { width: 1366, height: 700 }, service: { license_id: 'L', active: true, role: 'owner', label: 'أوتشيها' } }), p = d.page;
  const ev = (f, a) => p.evaluate(f, a), shot = async (n) => { await wait(450); const out = await ev(AUDIT); if (out.length) console.log(n, JSON.stringify(out)); await p.screenshot({ path: OUT + n + '.png' }); };
  await wait(300); await p.keyboard.type('1234', { delay: 90 }); await wait(700); await ev(() => Daftar.ui.hideToast()); console.log('big view:', await ev(() => [Daftar.ui.pc, Daftar.ui.desk]), 'laptop buttons:', await p.locator('[data-act=desk-on]:visible,[data-act=desk-off]:visible').count()); await shot('pc-home');
  await ev(() => Daftar.ui.go('settings')); await shot('pc-settings'); console.log('laptop buttons:', await p.locator('[data-act=desk-on]:visible,[data-act=desk-off]:visible').count()); await ev(() => Daftar.ui.go('backup')); await shot('pc-backup'); await ev(() => Daftar.ui.go('sync')); await shot('pc-sync');
  await p.setViewportSize({ width: 620, height: 700 }); await wait(500); await ev(() => Daftar.ui.tab('home')); await shot('pc-narrow'); await ev(() => Daftar.ui.acts.drawer({})); await shot('pc-narrow-menu'); console.log('narrow:', await ev(() => Daftar.ui.desk), 'laptop buttons:', await p.locator('[data-act=desk-on]:visible').count());
  if (d.errors.length) console.log('ERRORS', d.errors.slice(0, 8)); await w.stop();
})();
