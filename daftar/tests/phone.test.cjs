/* The test app on a real Android system (an emulator during the build): the bridge, the book after a restart, files, bars and the back button.
   Needs adb and one running device. It installs nothing: tests/phone.sh does. */
const { execFileSync } = require('child_process'), fs = require('fs');
const PKG = 'com.uchiha.debtstore.debug', OUT = process.env.SHOTS || '/tmp/phone-shots'; fs.mkdirSync(OUT, { recursive: true });
const WS = globalThis.WebSocket; /* Node 22 or later */
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n + (c ? '' : '   ' + JSON.stringify(i)?.slice(0, 400))); }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (a, raw) => execFileSync('adb', a, { encoding: raw ? 'buffer' : 'utf8', maxBuffer: 1e8, timeout: 90000 }), shell = (c) => { try { return String(adb(['shell', c])).trim(); } catch (e) { return 'ERR ' + e.message; } };
const shot = (n) => { try { fs.writeFileSync(OUT + '/' + n + '.png', adb(['exec-out', 'screencap', '-p'], true)); } catch (e) { console.log('no picture', n, e.message); } };
/* The page inside the app, reached through its debugging port. */
async function page() {
  for (let i = 0; i < 60; i++) {
    const pid = shell('pidof ' + PKG).split(/\s+/)[0];
    if (/^\d+$/.test(pid)) try {
      adb(['forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid]); const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((x) => /index\.html/.test(x.url));
      if (t) { const ws = new WS(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://127.0.0.1:9333')), asks = new Map(); let n = 0; await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && asks.has(d.id)) { asks.get(d.id)(d); asks.delete(d.id); } };
        const send = (method, params) => new Promise((r) => { const id = ++n; asks.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
        const ev = async (f, ...a) => { const r = await send('Runtime.evaluate', { expression: '(' + f + ')(' + a.map((x) => JSON.stringify(x)).join(',') + ')', awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
        for (let k = 0; k < 40; k++) { if (await ev(() => document.readyState === 'complete' && !!(window.Daftar && Daftar.gate)).catch(() => false)) return { ev, close: () => ws.close() }; await wait(250); } }
    } catch (_e) { /* not up yet */ }
    await wait(1000);
  }
  throw new Error('the app did not start');
}
const start = async () => { shell('am start -W -n ' + PKG + '/com.uchiha.debtstore.MainActivity'); return page(); };
(async () => {
  shell('logcat -c'); let p = await start(); await wait(1500); shot('01-first-start');
  console.log('Android', shell('getprop ro.build.version.release'), '| web engine', await p.ev(() => navigator.userAgent.match(/Chrome\/[\d.]+/)[0]));
  ok('a new phone asks for the activation code', await p.ev(() => Daftar.gate.name) === 'activate', await p.ev(() => Daftar.gate.name));
  const bars = await p.ev(() => JSON.parse(Android.insets())); ok('the page knows how much the phone’s bars cover', bars.top > 10 && bars.top < 80 && await p.ev(() => getComputedStyle(document.documentElement).getPropertyValue('--sat')) === bars.top + 'px', bars);
  ok('the app’s own fonts are used', await p.ev(async () => { await document.fonts.ready; return document.fonts.check('600 16px Plex', 'دفتر 123') && [...document.fonts].every((f) => f.status !== 'error'); }));
  ok('every method the pages call exists on the phone', (await p.ev(() => ['loadSecureState', 'saveSecureStateChecked', 'restoreSecureState', 'hashPin', 'cloudStatus', 'cloudRequest', 'cloudAuth', 'cloudRealtimeStart', 'cloudRealtimeStop', 'serviceStatus', 'serviceRequest', 'shareFile', 'exportCsv', 'exportBackup', 'pickBackup', 'driveBackupStatus', 'pickDriveBackup', 'disconnectDriveBackup', 'driveBackup', 'insets', 'refreshRates', 'notifyUser', 'copyText', 'shareText', 'haptic', 'scanBarcode', 'requestBiometric', 'preserveLegacyState'].filter((k) => typeof Android[k] !== 'function'))).length === 0);
  /* A book of its own, made through the same screens a shop owner uses. */
  await p.ev(() => { Daftar.gate.show('setup'); }); await wait(300); await p.ev(() => { const f = document.querySelector('#gate form'); f.querySelector('[name=shop]').value = 'محل الاختبار'; f.querySelector('[name=owner]').value = 'سامر'; f.requestSubmit(); }); await wait(500);
  const pin = async (v) => { for (const k of v) { await p.ev((k) => Daftar.gate.key(k), k); await wait(60); } }; await pin('2580'); await p.ev(() => Daftar.gate.key('Enter')); await wait(300); await pin('2580'); await wait(1500); shot('02-empty-home');
  ok('the first book is made and open', await p.ev(() => Daftar.state.data.setupDone && !Daftar.gate.open && Daftar.state.data.shop.name === 'محل الاختبار'));
  const made = await p.ev(() => { const O = Daftar.ops, S = Daftar.state.data; S.rates = { ...S.rates, usdTry: 41.25, manual: true, updatedAt: new Date().toISOString() }; const c = O.addClient({ name: 'أبو خالد', phone: '0930000000', maxDays: 30, debtLimit: 100 }).client; const t = performance.now(); for (let i = 0; i < 5; i++) O.addPurchase({ clientId: c.id, amount: 100 + i, currency: 'TRY', description: 'خبز ولبن' }); const each = (performance.now() - t) / 5; O.addPurchase({ clientId: c.id, amount: 12.5, currency: 'USD', description: 'رز' }); return { id: c.id, saved: Daftar.state.flush(), each: Math.round(each), due: Daftar.ledger.of(c.id).due }; });
  ok('records are saved on the phone, each in ' + made.each + ' ms', made.saved === true && made.due.TRY === 510 && made.due.USD === 12.5, made); await wait(600); shot('03-home');
  await p.ev((id) => Daftar.ui.go('client', { id }), made.id); await wait(700); shot('04-client'); shell('input keyevent 4'); await wait(900); ok('the phone’s back button goes back one page', await p.ev(() => Daftar.ui.top().name) === 'home', await p.ev(() => Daftar.ui.top().name));
  const kept = shell('run-as ' + PKG + ' ls files/book'); ok('the book is kept as files beside its earlier saves', /\bbook\b/.test(kept) && /book-1/.test(kept), kept); const raw = String(adb(['exec-out', 'run-as', PKG, 'cat', 'files/book/book'], true).toString('latin1')); ok('and is not readable from outside', raw.startsWith('UDB2') && !/setupDone|clients/.test(raw));
  /* The phone closes the app; the book must be there after. */
  p.close(); shell('am force-stop ' + PKG); await wait(800); p = await start(); await wait(1200); shot('05-lock'); ok('after a restart it is locked and the book is whole', await p.ev(() => Daftar.gate.name === 'lock' && Daftar.state.data.clients.length === 1 && Daftar.state.data.entries.length === 6)); await pin('1111'); await wait(500); ok('a wrong code does not open it', await p.ev(() => Daftar.gate.open)); await pin('2580'); await wait(900); ok('the right one does', await p.ev(() => !Daftar.gate.open));
  /* Files. */
  await p.ev((id) => Daftar.exports.statement(id), made.id).catch(() => {}); await wait(700); await p.ev(() => document.querySelector('#stform').requestSubmit()); await wait(5000); shot('06-share'); const files = shell('ls -la /sdcard/Download/UCHIHA-Debt-Store/'); ok('the statement is saved in Downloads as a PDF', /\.pdf/.test(files), files); shell('input keyevent 4'); await wait(1200);
  const pdf = shell("head -c 8 /sdcard/Download/UCHIHA-Debt-Store/*.pdf"); ok('and it is a real PDF', /%PDF-1/.test(pdf), pdf); await p.ev(() => Daftar.ui.closeSheets()); await wait(300);
  /* What the phone refuses must come back as an answer, never as silence. */
  const no = await p.ev(() => Daftar.sync.request('GET', '/rest/v1/stores?select=id&limit=1')); ok('a request without signing in says so', no.ok === false && /not signed in/.test(no.error), no); const bad = await p.ev(() => Daftar.sync.request('GET', '/rest/v1/secrets')); ok('and one outside the shop is refused', bad.ok === false && /not allowed/.test(bad.error), bad);
  const rate = await p.ev(() => new Promise((r) => { const t = setTimeout(() => r('no answer'), 30000), f = window.onNativeRates; window.onNativeRates = (x) => { clearTimeout(t); window.onNativeRates = f; r(x); }; Android.refreshRates(); })); ok('the exchange rate answers', !!rate && typeof rate.ok === 'boolean', rate); console.log('  rate:', JSON.stringify(rate));
  await p.ev(() => { Daftar.native.notify('تنبيه', 'اختبار الإشعار'); Daftar.native.haptic('ok'); Daftar.native.copy('نص'); }); await wait(900); ok('a notification is shown', /com\.uchiha\.debtstore\.debug/.test(shell('dumpsys notification --noredact | grep -i "pkg=com.uchiha" | head -3')));
  await p.ev(() => { Daftar.parts.record('purchase', { id: Daftar.state.data.clients[0].id }); }); await wait(700); shot('07-purchase'); await p.ev(() => { Daftar.ui.top().leaving = true; Daftar.ui.back2(); Daftar.ui.go('stats'); }); await wait(700); shot('08-stats');
  const crash = shell('logcat -d -b crash'); ok('nothing crashed', !/com\.uchiha\.debtstore/.test(crash), crash.slice(0, 1500)); p.close(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1500)); shot('99-stopped'); console.log(shell('logcat -d -t 200 AndroidRuntime:E chromium:I *:S')); process.exit(1); });
