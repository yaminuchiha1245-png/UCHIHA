/* The slip: on the phone's screen, and sent to a printer by the computer. */
const { start, wait } = require('./harness.cjs'); const Demo = require('./demo.js'), AUDIT = require('./audit.cjs'), fs = require('fs');
const OUT = (process.env.SHOTS || '/tmp/daftar-shots') + '/'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  for (const desk of [false, true]) {
    const w = await start(), demo = Demo.seed(w.sim), st = Demo.phone(demo, { pinHash: 'v2$' + Buffer.from('1234').toString('base64') }); w.sim.sessions.look = w.sim.licenses.find((l) => l.kind === 'owner').id;
    const d = await w.device({ name: 'look', desk, dpr: 2, session: { userId: demo.owner.id, email: 'x' }, state: st, blocks: Demo.journal(demo), extraBridge: true, printers: desk ? ['XP-80C', 'Microsoft Print to PDF'] : null, biometric: false, viewport: desk ? { width: 1366, height: 700 } : { width: 390, height: 844 }, service: { license_id: 'L', active: true, role: 'owner', label: 'أوتشيها' } }), p = d.page; p.setDefaultTimeout(5000);
    const ev = (f, a) => p.evaluate(f, a), shot = async (n) => { await wait(400); const out = await ev(AUDIT); if (out.length) console.log(n, JSON.stringify(out)); await p.screenshot({ path: OUT + n + '.png' }); };
    try {
      await wait(300); await p.keyboard.type('1234', { delay: 90 }); await wait(700); await ev(() => Daftar.ui.hideToast());
      const id = await ev(() => { const J = Daftar.journal; for (const k of J.days().reverse()) { const s = J.day(k).sales.filter((x) => x.items.length > 3 && !x.void)[0]; if (s) return s.id; } });
      await ev((id) => Daftar.ui.go('sale', { id }), id); await wait(400); await ev((id) => Daftar.ui.acts['sale-slip']({ id }), id); await wait(500); await shot('slip-' + (desk ? 'desk' : 'phone'));
      if (desk) { await p.click('[data-act=slip-print]'); await wait(400); fs.writeFileSync(OUT + 'slip-80.png', Buffer.from(await ev(() => window.__slip), 'base64')); console.log(await ev(() => window.__calls?.printImage || window.__bridge?.printImage)); await ev(() => { Daftar.state.data.settings.paper = 58; const s = Daftar.sale, G = Daftar.goods; s.add(G.all()[2], 3); s.free(150, 'SYP', 'خضرة'); s.person(Daftar.state.data.clients[2].id); s.note('عن طريق ابنه أحمد'); }); await ev(() => Daftar.ui.acts.sell({})); await p.keyboard.press('F8'); await wait(500); await p.keyboard.press('F10'); await wait(500); fs.writeFileSync(OUT + 'slip-58.png', Buffer.from(await ev(() => window.__slip), 'base64')); await ev(() => Daftar.ui.tab('settings')); await shot('slip-settings'); await p.click('[data-act=set-printer]'); await shot('slip-printer'); }
    } catch (e) { console.log('STEP FAILED', desk, e.message.split('\n').slice(0, 4).join(' | ')); await p.screenshot({ path: OUT + 'slipfail.png' }); }
    if (d.errors.length) console.log('ERRORS', d.errors.slice(0, 8)); await w.stop();
  }
})();
