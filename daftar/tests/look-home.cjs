/* The home page, the bottom squares, and what is left of old Turkish balances. node tests/look-home.cjs name[,name] [WxH] [light] */
require('./look.cjs')(async (x) => {
  const { p } = x, ev = (f, a) => p.evaluate(f, a); await x.open(); await x.shot('h1-home');
  await ev(() => { document.querySelector('.page[data-page=home] .sc').scrollTop = 520; }); await x.shot('h2-down'); await x.tap('[data-act=home-f][data-v=cash]'); await x.shot('h3-cash'); await x.home();
  await x.tap('#nav [data-v=clients]'); await x.shot('h4-clients'); await ev(() => Daftar.ui.tab('clients', { s: { f: 'lira', q: '', by: '' } })); await x.wait(300); await x.shot('h5-lira');
  const id = await ev(() => Daftar.state.data.clients.find((c) => Daftar.ledger.of(c.id).due.TRY > 0 && Daftar.ledger.of(c.id).due.SYP > 0).id);
  await ev((id) => Daftar.ui.go('client', { id }), id); await x.wait(400); await x.shot('h6-client'); await x.tap('[data-act=client-fx]'); await x.shot('h7-fx'); await x.close(); await x.home();
  await ev((id) => Daftar.parts.record('payment', { id }), id); await x.wait(300); await x.shot('h8-pay'); await x.home(); await ev(() => Daftar.parts.record('purchase')); await x.wait(300); await x.shot('h8b-pick'); await x.close(); await x.home();
  await x.tap('#nav [data-v=goods]'); await x.shot('h9-goods'); await ev(() => Daftar.ui.go('rates')); await x.wait(300); await x.shot('ha-rates'); await x.home();
  await x.tap('#nav [data-v=cash]'); await x.shot('hb-cash'); await ev(() => Daftar.ui.go('sales')); await x.wait(400); await x.shot('hc-sales'); await x.home(); await ev(() => Daftar.ui.go('alerts')); await x.wait(300); await x.shot('hd-alerts'); await x.home(); await ev(() => Daftar.ui.go('stats')); await x.wait(400); await x.shot('he-stats');
});
