/* A sheet of the drawn icons, to look at them. node design/sheet.cjs out.png [kind: marks|icons|art] [names,…] [size] */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '../app/src/main/assets/js/'), [out, kind = 'marks', names = '', size = '96', bg = '#1D1D20'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1180, height: 700 }, deviceScaleFactor: 2 }), err = []; p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text()); });
  await p.setContent('<!doctype html><html dir="rtl"><style>body{margin:0;background:' + bg + ';color:#F5F3EF;font:12px sans-serif;padding:14px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (+size + 44) + 'px,1fr));gap:12px}.c{display:grid;justify-items:center;gap:6px;color:#B5B2AB}.inks{position:absolute;width:0;height:0}.r{display:flex;align-items:end;gap:8px}.s .fine{display:none}.a{fill:currentColor;fill-opacity:.2}.d{fill:currentColor;stroke:none}.p{fill:' + bg + '}</style><body></body></html>');
  for (const f of ['00-icons.js', '00-marks.js', '00-art.js']) if (fs.existsSync(A + f)) await p.addScriptTag({ content: fs.readFileSync(A + f, 'utf8') });
  await p.evaluate(([kind, names, size]) => {
    const want = names ? names.split(',') : null, z = +size; let h = window.DaftarInks || '';
    if (kind === 'marks') { const M = window.DaftarMarks, svg = (n, s, c) => '<svg class="' + (c || '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 48 48">' + M[n][1](M[n][0]) + '</svg>'; h += '<div class="g">' + (want || Object.keys(M)).map((n) => '<div class="c"><div class="r">' + svg(n, z) + '<span>' + svg(n, 40) + '<br>' + svg(n, 24, 's') + '</span></div>' + n + '</div>').join('') + '</div>'; }
    if (kind === 'icons') { const I = window.DaftarIcons, svg = (n, s) => '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + I[n] + '</svg>'; h += '<div class="g">' + (want || Object.keys(I)).map((n) => '<div class="c" style="color:#F5F3EF"><div class="r">' + svg(n, z) + svg(n, 24) + svg(n, 18) + '</div>' + n + '</div>').join('') + '</div>'; }
    if (kind === 'art') { const T = window.DaftarArt; h += '<div class="g">' + (want || Object.keys(T)).map((n) => '<div class="c"><svg width="' + z + '" height="' + z * .75 + '" viewBox="0 0 160 120">' + T[n]() + '</svg>' + n + '</div>').join('') + '</div>'; }
    document.body.innerHTML = h;
  }, [kind, names, size]);
  await p.screenshot({ path: out, fullPage: true }); if (err.length) console.log(err.slice(0, 5)); await b.close();
})();
