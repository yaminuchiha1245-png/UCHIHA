/* PDFs: made in the page, checked and rendered here. */
const look = require('./look.cjs'), fs = require('fs');
look(async (x) => {
  const { p } = x; await x.open(); fs.mkdirSync('/tmp/daftar-pdf', { recursive: true });
  const save = async (n) => { const b = await p.evaluate(() => { const b = Daftar.exports.last.bytes; let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); }); fs.writeFileSync('/tmp/daftar-pdf/' + n + '.pdf', Buffer.from(b, 'base64')); console.log(n, Math.round(b.length * 0.75 / 1024) + 'KB'); };
  const id = await p.evaluate(() => Daftar.state.data.clients.map((c) => [c.id, Daftar.ledger.rows(c.id).length]).sort((a, b) => b[1] - a[1])[0][0]);
  let t = Date.now(); await p.evaluate((id) => { const D = Daftar; return D.exports.draw(D.ops.client(id), D.ledger.of(id).lines, { SYP: 143, TRY: 50.9 }, false).then(() => 1); }, id); console.log('statement ms', Date.now() - t); await save('statement');
  await p.evaluate(() => { const D = Daftar, a = D.goods.all(), B = D.sale; B.clear(); B.add(a[0], 1); B.add(a[4], 3); B.add(a[1], 2); B.free(150, 'SYP', 'خضرة'); B.now().clientId = D.state.data.clients[2].id; B.note('تُسلّم يوم الخميس بعد العصر مع باقي الطلبية'); const r = B.debt(D.state.data.clients[2].id); const v = D.state.data.invoices[D.state.data.invoices.length - 1]; void r; return D.exports.invoice(v.id).then(() => 1); }); await save('invoice');
  await p.evaluate(() => Daftar.exports.summary().then(() => 1)); await save('summary'); await p.evaluate(() => Daftar.exports.shortages(true).then(() => 1)); await save('shortages');
  await p.evaluate((id) => Daftar.exports.statement(id), id); await x.shot('60-statement-sheet');
});
