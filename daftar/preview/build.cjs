/* One self-contained page: the app's own files as they are, plus a sample phone. node preview/build.cjs [out.html] */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), A = path.join(__dirname, '../app/src/main/assets'), out = process.argv[2] || '/tmp/daftar-preview.html';
const read = (p) => fs.readFileSync(p, 'utf8');
const html = read(path.join(A, 'index.html')), files = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const css = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]).map((f) => read(path.join(A, f))).join('\n');
/* The app's one picture travels inside the page. */
const inline = (s) => s.replace(/img\/([\w-]+\.webp)/g, (_m, f) => 'data:image/webp;base64,' + fs.readFileSync(path.join(A, 'img', f)).toString('base64'));
const js = files.map((f) => '/* ==== ' + f + ' ==== */\n' + inline(read(path.join(A, f))));
const own = ['../tests/sim.js', '../tests/demo.js', 'phone.js'].map((f) => read(path.join(__dirname, f)));
const build = crypto.createHash('sha1').update(css + js.join('') + own.join('')).digest('hex').slice(0, 10), body = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script'));
const page = `<!DOCTYPE html>
<html lang="ar" dir="rtl" class="boot">
<head>
<meta charset="utf-8">
<title>دفتر الديون</title>
<meta name="claude:search" content="Working phone and laptop preview of an Arabic shop app: quick sale by barcode paid at once or written on a customer, goods with quantities and costs, a cash box, reports, and a customer debt book in Syrian pounds and dollars, filled with invented sample data. A person unlocks it with a PIN. Dark interface with one colour for each section, five buttons at the bottom on a phone, and a control page with a side menu and wide tables on a laptop. Also: point of sale, POS, grocery till, customer credit ledger, app prototype.">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#151517">
<style>
${css}
${read(path.join(__dirname, 'phone.css'))}
</style>
</head>
<body>${body}<button id="pv" type="button" data-act="pv-tools" aria-label="أدوات المعاينة">معاينة</button><div id="pvh"></div><div id="pvn" role="status"></div>
<script>window.PREVIEW_BUILD = '${build}';</script>
${own.concat(js).map((s) => '<script>\n' + s + '\n</script>').join('\n')}
<script>previewReady();</script>
</body>
</html>
`;
if (own.concat(js).some((s) => /<\/script/i.test(s))) throw new Error('script text closes itself');
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, page); console.log(out, Math.round(page.length / 1024) + ' KB', 'build ' + build);
