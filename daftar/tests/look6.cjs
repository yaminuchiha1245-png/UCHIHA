/* The laptop view on a phone: turned by the page itself, and lying on its side as the app does it. */
const { start, wait } = require('./harness.cjs'); const Demo = require('./demo.js'), AUDIT = require('./audit.cjs');
const OUT = (process.env.SHOTS || '/tmp/daftar-shots') + '/'; require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  for (const [name, vp, wide] of [['turned', { width: 390, height: 844 }, false], ['lying', { width: 844, height: 390 }, true]]) {
    const w = await start(), demo = Demo.seed(w.sim), st = Demo.phone(demo, { pinHash: 'v2$' + Buffer.from('1234').toString('base64') }); w.sim.sessions.look = w.sim.licenses.find((l) => l.kind === 'owner').id; st.settings = { ...st.settings, desk: true };
    const d = await w.device({ name: 'look', dpr: 2, session: { userId: demo.owner.id, email: 'x' }, state: st, blocks: Demo.journal(demo), extraBridge: true, wide, biometric: false, viewport: vp, insets: wide ? { top: 24, bottom: 0 } : undefined, service: { license_id: 'L', active: true, role: 'owner', label: 'أوتشيها' } }), p = d.page; p.setDefaultTimeout(5000);
    const ev = (f, a) => p.evaluate(f, a), shot = async (n) => { await wait(350); const out = await ev(AUDIT); if (out.length) console.log(name, n, JSON.stringify(out)); await p.screenshot({ path: OUT + 'p-' + name + '-' + n + '.png' }); }, tap = async (s) => { await p.locator(s).last().tap(); await wait(260); };
    try {
      await wait(300); await shot('0lock'); console.log(name, await ev(() => [Daftar.ui.desk, Daftar.ui.w, Daftar.ui.h, document.documentElement.className]));
      for (const k of '1234') await tap('.lock .keys [data-k="' + k + '"], .lock .keys button:text-is("' + k + '")'); await wait(500); await ev(() => Daftar.sync.run({ full: true })); await wait(500); await ev(() => Daftar.ui.hideToast()); await shot('1home');
      await tap('#side [data-act=sell]'); await tap('.tile >> nth=2'); await tap('.tile >> nth=5'); await shot('2sell'); await tap('#side [data-to=clients]'); await shot('3clients'); await tap('#side [data-act=desk-off]'); await shot('4back');
    } catch (e) { console.log('STEP FAILED', name, e.message.split('\n').slice(0, 4).join(' | ')); await p.screenshot({ path: OUT + 'pfail-' + name + '.png' }); }
    if (d.errors.length) console.log('ERRORS', d.errors.slice(0, 8)); await w.stop();
  }
})();
