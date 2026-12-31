/* Every name a script uses is defined, and nothing it takes in is left unused. node tests/undef.cjs (needs the typescript package) */
const ts = require('typescript'), fs = require('fs'), path = require('path'), J = path.join(__dirname, '../app/src/main/assets/js/'), files = fs.readdirSync(J).filter((f) => f.endsWith('.js')); let bad = 0;
for (const f of files) {
  const host = ts.createCompilerHost({}), p = ts.createProgram([J + f], { allowJs: true, checkJs: true, noEmit: true, noUnusedLocals: true, lib: ['lib.dom.d.ts', 'lib.esnext.d.ts', 'lib.dom.iterable.d.ts'], target: ts.ScriptTarget.ESNext, types: [] }, host);
  for (const d of [...p.getSemanticDiagnostics(p.getSourceFile(J + f)), ...p.getSyntacticDiagnostics()]) { if (![2304, 2552, 6133, 6192, 6198].includes(d.code) || /'Android'/.test(String(d.messageText))) continue; const at = d.file.getLineAndCharacterOfPosition(d.start); console.log((d.code < 6000 ? '✗ ' : '· ') + f + ':' + (at.line + 1) + ' ' + ts.flattenDiagnosticMessageText(d.messageText, ' ')); if (d.code < 6000) bad++; }
}
console.log(bad ? '✗ ' + bad + ' undefined' : '✓ every name is defined'); process.exit(bad ? 1 : 0);
