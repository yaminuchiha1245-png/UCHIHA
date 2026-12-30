/* Every small icon, picture and drawing that a screen asks for has been drawn. node tests/names.test.cjs */
const fs = require('fs'), path = require('path'), J = path.join(__dirname, '../app/src/main/assets/js/'); global.window = {}; for (const f of ['00-icons.js', '00-marks.js', '00-art.js']) require(J + f);
const I = window.DaftarIcons, M = window.DaftarMarks, T = window.DaftarArt, bad = [], used = new Set(); let n = 0;
const want = (kind, name, file) => { n++; used.add(name); const ok = kind === 'ic' ? I[name] : kind === 'pic' ? M[name] : kind === 'art' ? T[name] || M[name] : I[name] || M[name]; if (!ok) bad.push(kind + ' ' + name + ' in ' + file); };
for (const f of fs.readdirSync(J)) {
  if (/^00-/.test(f)) continue; const s = fs.readFileSync(J + f, 'utf8');
  for (const m of s.matchAll(/(?<![\w.$])(ic|pic|mk|ico|ib|art)\(\s*'([a-zA-Z0-9]+)'/g)) want(m[1] === 'mk' ? 'pic' : m[1] === 'ib' ? 'ic' : m[1], m[2], f);
  for (const m of s.matchAll(/UI\.(ic|pic|ico|art|empty)\(\s*'([a-zA-Z0-9]+)'/g)) want(m[1] === 'empty' || m[1], m[2], f);
  for (const m of s.matchAll(/(?<!\w)ic: '([a-zA-Z0-9]+)'/g)) want('ic', m[1], f); for (const m of s.matchAll(/(?<!\w)pic: '([a-zA-Z0-9]+)'/g)) want('pic', m[1], f);
  for (const m of s.matchAll(/\bnv\('([a-zA-Z0-9]+)'/g)) want('pic', m[1], f);
}
const inks = window.DaftarInks, ids = new Set([...inks.matchAll(/id="(u-[a-z0-9]+)"/g)].map((m) => m[1])), missing = new Set(); let size = 0;
for (const [k, [t, draw]] of Object.entries(M)) for (const c of ['r', 'b', 'g', 'a', 'v', 'c', 'q', t]) { const h = draw(c); size += c === t ? h.length : 0; if (/undefined|NaN/.test(h)) bad.push('broken picture ' + k + ' in ' + c); for (const m of h.matchAll(/url\(#([^)]+)\)/g)) if (!ids.has(m[1])) missing.add(m[1] + ' for ' + k); }
for (const [k, draw] of Object.entries(window.DaftarArt)) { const h = draw(); if (/undefined|NaN/.test(h)) bad.push('broken drawing ' + k); for (const m of h.matchAll(/url\(#([^)]+)\)/g)) if (!ids.has(m[1])) missing.add(m[1] + ' for ' + k); }
for (const [k, h] of Object.entries(I)) if (typeof h !== 'string' || /undefined|NaN/.test(h)) bad.push('broken icon ' + k);
bad.push(...[...missing].map((x) => 'no such ink: ' + x));
/* A class drawn into a picture must not be a name the pages use for something else: its rules would reach into the picture. */
const drawn = new Set(); for (const h of [...Object.values(I), ...Object.values(M).map(([t, f]) => f(t)), ...Object.values(window.DaftarArt).map((f) => f())]) for (const m of h.matchAll(/class="([^"]+)"/g)) for (const c of m[1].split(/\s+/)) drawn.add(c);
const OWN = /\.(ic|pic|art|now|mv|fine)(?![\w-])/; for (const f of ['app.css', 'screens.css', 'desk.css']) { const css = fs.readFileSync(J + '../' + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); for (const m of css.matchAll(/([^{}@;]+)\{/g)) for (const q of m[1].split(',')) for (const part of q.trim().split(/[\s>+~]+/)) { const own = [...part.matchAll(/\.([a-z][\w-]*)/gi)].map((x) => x[1]); if (own.length && own.every((x) => drawn.has(x)) && !OWN.test(q)) bad.push('the class «' + own.join('.') + '» of the drawings is also a rule of the pages: ' + q.trim() + ' (' + f + ')'); } }
console.log(Object.keys(I).length + ' small icons, ' + Object.keys(M).length + ' pictures, ' + Object.keys(window.DaftarArt).length + ' drawings; ' + n + ' uses'); if (bad.length) { console.log('✗ ' + [...new Set(bad)].join('\n✗ ')); process.exit(1); } console.log('✓ all of them exist');
