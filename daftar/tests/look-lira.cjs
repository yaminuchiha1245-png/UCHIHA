/* What is left of the Turkish lira, put in order for the whole shop. node tests/look-lira.cjs name[,name] [WxH] [light] */
require('./look.cjs')(async (x) => {
  const ev = (f, a) => x.p.evaluate(f, a); await x.open(); await ev(() => Daftar.parts.lira()); await x.wait(400); await x.shot('l1-ask'); await x.close();
  await ev(() => { const D = Daftar, O = D.ops, d = (n) => new Date(Date.now() - n * 864e5).toISOString(), c = D.state.data.clients; for (let i = 0; i < 24; i++) O.addPurchase({ clientId: c[i % 9].id, amount: 420 + i * 30, currency: 'TRY', createdAt: d(1) }); D.parts.liraSame(); }); await x.wait(400); await x.shot('l2-same'); await x.tap('[data-act=lira-day]'); await x.wait(300); await x.shot('l3-day'); await x.close(); await x.close();
  await ev(() => Daftar.parts.liraReal()); await x.wait(400); await x.shot('l4-real'); await x.close(); await ev(() => Daftar.parts.goodsFx()); await x.wait(300); await ev(() => document.querySelector('#sheets [data-act=gfx-into][data-v=SAME]').click()); await x.wait(300); await x.shot('l5-goods');
});
