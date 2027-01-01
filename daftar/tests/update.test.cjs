/* The new app put over the first one, as an update on a phone that has it. node tests/update.test.cjs first.apk update.apk
   Both are signed with the same test key by tests/phone.sh. What an old book holds after it is opened is checked in PhoneTest and move.test. */
const { wait, adb, shell, snap, album } = require('./phone-link.cjs'), [first, next] = process.argv.slice(2), PKG = 'com.uchiha.debtstore';
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n + (c ? '' : '   ' + JSON.stringify(i)?.slice(0, 500))); };
const about = () => { const d = shell('dumpsys package ' + PKG), g = (k) => (d.match(new RegExp(k + '=(.+)')) || [])[1]?.trim(); return { name: g('versionName'), code: parseInt(g('versionCode')), born: g('firstInstallTime'), user: g('userId') || g('appId') }; };
const start = async (n) => { for (const x of ['POST_NOTIFICATIONS', 'CAMERA']) shell('pm grant ' + PKG + ' android.permission.' + x); shell('logcat -c'); const said = shell('am start -W ' + shell('cmd package resolve-activity --brief -c android.intent.category.LAUNCHER ' + PKG).split('\n').pop().trim().replace(/^/, '-n ')); await wait(9000); snap(n); return said; };
(async () => {
  shell('pm uninstall ' + PKG); adb(['install', first]); const a = about(); await start('90-first'); ok('the first app runs', /^\d+$/.test(shell('pidof ' + PKG)) && /^1\./.test(a.name), a);
  let said = ''; try { said = adb(['install', '-r', next]); } catch (e) { said = String(e.stderr || e.message); } const b = about();
  ok('the new one is accepted as its update', /Success/.test(said) && b.name === '2.3.0' && b.code > a.code, { said, a, b }); ok('over the same installation, whose data stays', b.born === a.born && b.user === a.user, { a, b });
  await start('91-updated'); const crash = shell('logcat -d -b crash'); ok('it opens without a crash', /^\d+$/.test(shell('pidof ' + PKG)) && !/com\.uchiha/.test(crash), crash.slice(0, 900));
  await album(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(String(e.stack || e).slice(0, 1200)); await album(); process.exit(1); });
