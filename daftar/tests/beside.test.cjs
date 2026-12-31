/* The released app under its own name, beside the first one: it is not open to a computer that looks into it, so it is watched from outside.
   tests/phone.sh installs it, signed with the test key. */
const { wait, adb, shell, snap, album } = require('./phone-link.cjs'), fs = require('fs'), crypto = require('crypto');
const PKG = 'com.uchiha.daftar', MAIN = PKG + '/com.uchiha.debtstore.MainActivity', NAME = 'UCHIHA-backup-beside.json';
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n + (c ? '' : '   ' + JSON.stringify(i)?.slice(0, 500))); };
/* The words on the glass, as the phone reads them to somebody who cannot see. */
const words = () => { shell('uiautomator dump /sdcard/ui.xml'); return [...shell('cat /sdcard/ui.xml').matchAll(/(?:text|content-desc)="([^"]+)"[^>]*?bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"/g)].map((m) => ({ t: m[1], x: Math.round((+m[2] + +m[4]) / 2), y: Math.round((+m[3] + +m[5]) / 2) })); };
/* On Android 12 the reading of the glass sometimes stops at the title of the window when another screen handed over to it, though the page is
   drawn. Going home and back wakes it. */
const wake = async () => { if (words().length > 1) return; console.log('  the glass is read again after going home and back'); shell('input keyevent 3'); await wait(1200); shell('am start -W -n ' + MAIN); await wait(1800); };
const until = async (f, ms) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await wait(700); } }, find = (re) => words().find((w) => re.test(w.t)), press = async (re) => { const w = await until(() => find(re), 15000); if (!w) throw new Error('not on the glass: ' + re); shell('input tap ' + w.x + ' ' + w.y); await wait(1200); };
(async () => {
  shell('logcat -c'); for (const x of ['POST_NOTIFICATIONS', 'CAMERA']) shell('pm grant ' + PKG + ' android.permission.' + x); shell('am start -W -n ' + MAIN);
  ok('it starts and asks for its code', !!(await until(() => find(/كود التفعيل/), 40000)), words().map((w) => w.t).slice(0, 20)); await wait(800); snap('80-beside-start'); ok('the way over from the first app is offered', !!find(/نقل بيانات التطبيق القديم/));
  const book = JSON.parse(require('./fixtures/first-app.json').alone.text); for (const a of book.accounts) a.pinHash = 'v2$' + crypto.pbkdf2Sync('1234', 'UCHIHA-DEBT-STORE-PIN-v2', 60000, 32, 'sha256').toString('base64');
  fs.writeFileSync('/tmp/' + NAME, JSON.stringify(book)); shell('mkdir -p /sdcard/Download/first'); adb(['push', '/tmp/' + NAME, '/sdcard/Download/first/' + NAME]); shell('content call --uri content://media --method scan_volume --arg external_primary');
  const id = await until(() => (shell("content query --uri content://media/external/file --projection _id --where \"_display_name='" + NAME + "'\"").match(/_id=(\d+)/) || [])[1], 20000); const hand = () => shell('am start -W -a android.intent.action.VIEW -d content://media/external/file/' + id + ' -t application/json --grant-read-uri-permission -n ' + PKG + '/com.uchiha.debtstore.Door'); hand();
  await wait(2500); await wake();
  /* Still unreadable: the file is handed over once more, this time to an app that is not running, as when somebody shares it first thing. */
  if (words().length < 2) { snap('81a-unread'); console.log('  handed over again to a closed app'); shell('am force-stop ' + PKG); await wait(800); hand(); await wait(3500); }
  ok('the first app’s file is shown', !!(await until(() => find(/راجع ثم انقل/), 15000)) && !!find(/بقالة أبو علي/), words().map((w) => w.t).slice(0, 30)); await wait(600); snap('81-beside-arrived'); await press(/^نقل البيانات$/); ok('and moved', !!(await until(() => find(/انتقلت سجلاتك/), 15000)), words().map((w) => w.t).slice(0, 20)); snap('82-beside-moved'); await press(/متابعة إلى سجلاتي/);
  for (const k of '1234') await press(new RegExp('^' + k + '$')); await press(/^فتح$/); ok('the old code opens it', !!(await until(() => find(/ديون العملاء/), 15000)), words().map((w) => w.t).slice(0, 30)); await wait(1200); snap('83-beside-home');
  const crash = shell('logcat -d -b crash'); ok('nothing crashed', !/com\.uchiha/.test(crash), crash.slice(0, 1200)); await album(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(String(e.stack || e).slice(0, 1200)); snap('89-stopped'); console.log(words().map((w) => w.t).slice(0, 40)); await album(); process.exit(1); });
