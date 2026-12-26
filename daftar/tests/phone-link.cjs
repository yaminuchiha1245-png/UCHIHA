/* The road to the app on a phone: adb, the page inside the app, and pictures of the glass. Shared by the phone test and the paint test. */
const { execFileSync } = require('child_process'), fs = require('fs'), AUDIT = require('./audit.cjs');
const PKG = 'com.uchiha.debtstore.debug', OUT = process.env.SHOTS || '/tmp/phone-shots'; fs.mkdirSync(OUT, { recursive: true });
const WS = globalThis.WebSocket; /* Node 22 or later */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (a, raw) => execFileSync('adb', a, { encoding: raw ? 'buffer' : 'utf8', maxBuffer: 1e8, timeout: 90000 }), shell = (c) => { try { return String(adb(['shell', c])).trim(); } catch (e) { return 'ERR ' + e.message; } };
const snap = (n) => { try { fs.writeFileSync(OUT + '/' + n + '.png', adb(['exec-out', 'screencap', '-p'], true)); } catch (e) { console.log('no picture', n, e.message); } };
/* Small copies of the pictures go into the log of the build, where they can be seen without downloading anything. */
const album = async () => { let sharp; try { sharp = require('sharp'); } catch { return; } for (const f of fs.readdirSync(OUT).filter((x) => x.endsWith('.png')).sort()) try { const b = (await sharp(OUT + '/' + f).resize({ width: 432 }).webp({ quality: 64 }).toBuffer()).toString('base64'); for (let i = 0; i < b.length; i += 6000) console.log('PIC ' + f.slice(0, -4) + ' ' + b.slice(i, i + 6000)); } catch (e) { console.log('no copy of', f, e.message); } };
/* The page inside the app, reached through its debugging port. */
async function page() {
  for (let i = 0; i < 60; i++) {
    const pid = shell('pidof ' + PKG).split(/\s+/)[0];
    if (/^\d+$/.test(pid)) try {
      adb(['forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid]); const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((x) => /index\.html/.test(x.url));
      if (t) { const ws = new WS(t.webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, 'ws://127.0.0.1:9333')), asks = new Map(); let n = 0; await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && asks.has(d.id)) { asks.get(d.id)(d); asks.delete(d.id); } };
        let over = false; const lost = () => { over = true; for (const f of asks.values()) f({ gone: true }); asks.clear(); }; ws.onclose = lost; ws.onerror = lost;
        const send = (method, params) => new Promise((r, j) => { const back = (d) => (d.gone ? j(new Error('the page went away')) : r(d)); if (over) { back({ gone: true }); return; } const id = ++n; asks.set(id, back); ws.send(JSON.stringify({ id, method, params })); });
        const ev = async (f, ...a) => { const r = await send('Runtime.evaluate', { expression: '(' + f + ')(' + a.map((x) => JSON.stringify(x)).join(',') + ')', awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
        for (let k = 0; k < 40; k++) { if (await ev(() => document.readyState === 'complete' && !!(window.Daftar && Daftar.gate)).catch(() => false)) return { ev, look: async () => (await send('Runtime.evaluate', { expression: AUDIT, returnByValue: true })).result?.result?.value, close: () => ws.close() }; await wait(250); } }
    } catch (_e) { /* not up yet */ }
    await wait(1000);
  }
  throw new Error('the app did not start');
}
const start = async () => { shell('am start -W -n ' + PKG + '/com.uchiha.debtstore.MainActivity'); return page(); };
let sharp = null; try { sharp = require('sharp'); } catch { /* only in the build */ }
/* The glass itself, as grey points: enough to tell two pictures apart. */
const glass = async (width, height) => (sharp ? sharp(adb(['exec-out', 'screencap', '-p'], true)).resize({ width, height, fit: 'fill' }).greyscale().raw().toBuffer() : null);
module.exports = { PKG, OUT, wait, adb, shell, snap, album, page, start, sharp, glass };
