/* Is what stands on the glass what the page holds? Every page is photographed as it came to be painted, step after step, and once more after everything
   on it was painted anew: both must be the same. A plain page without one line of the app goes through the same, so a fault of the phone's own painting
   can be told from a fault of the app. Needs one running device with the test app on it. */
const STEPS = require('./phone-steps.cjs'), { wait, shell, start, glass, snap, album } = require('./phone-link.cjs');
const W = 270, H = 600, TOP = 38, LOW = 566;
const apart = (a, b) => { let n = 0; for (let y = TOP; y < LOW; y++) for (let x = 0; x < W; x++) if (Math.abs(a[y * W + x] - b[y * W + x]) > 22) n++; return Math.round(n / ((LOW - TOP) * W) * 10000) / 100; };
const anew = () => new Promise((r) => { const h = document.documentElement, next = (f) => requestAnimationFrame(() => requestAnimationFrame(f)); h.style.visibility = 'hidden'; next(() => setTimeout(() => { h.style.visibility = ''; next(() => setTimeout(r, 150)); }, 250)); });
/* A page as simple as a page can be: one dark sheet, a title and a few boxes that change from step to step. */
const plain = (k) => {
  if (!window.__plain) { window.__plain = true; document.querySelectorAll('link,style').forEach((x) => x.remove()); document.body.replaceChildren(); document.body.removeAttribute('style'); document.documentElement.removeAttribute('style'); const b = document.createElement('div'); b.id = 'plain'; b.style.cssText = 'position:fixed;inset:0;background:#0b1622;color:#fff;font:700 22px sans-serif;overflow:hidden'; b.innerHTML = '<p style="margin:0;padding:52px 20px 14px;border-bottom:1px solid #48607a">First</p><div></div>'; document.body.append(b); }
  const b = document.getElementById('plain'), n = [3, 8, 5, 9, 2, 7][k], h = [150, 60, 92, 54, 190, 70][k]; b.firstChild.textContent = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][k];
  b.lastChild.innerHTML = Array.from({ length: n }, (_, i) => '<div style="margin:12px 16px;height:' + h + 'px;border:1px solid #5b7d9c;border-radius:14px;background:' + ['#173a5e', '#1d5a44', '#4a2c6b'][(i + k) % 3] + ';padding:8px 14px">Row ' + (k * 100 + i) + '</div>').join('');
};
(async () => {
  let p = await start(); await wait(1500); const quiet = async () => p.ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));
  console.log('Android', shell('getprop ro.build.version.release'), '| web engine', await p.ev(() => navigator.userAgent.match(/Chrome\/[\d.]+/)[0]), '| painter', shell('getprop debug.hwui.renderer') || '-', '| vulkan', shell('getprop ro.hardware.vulkan') || '-', shell('getprop ro.hwui.use_vulkan') || '-', '|', shell('dumpsys SurfaceFlinger | grep -m1 "^GLES"').slice(0, 220));
  await p.ev(() => { Daftar.gate.show('setup'); }); await wait(300); await p.ev(() => { const f = document.querySelector('#gate form'); f.querySelector('[name=shop]').value = 'محل الاختبار'; f.querySelector('[name=owner]').value = 'سامر'; f.requestSubmit(); }); await wait(600);
  const pin = async () => { for (const k of '2580') { await p.ev((k) => Daftar.gate.key(k), k); await wait(60); } }; await pin(); await p.ev(() => Daftar.gate.key('Enter')); await wait(400); await pin(); await wait(1500);
  await p.ev(() => { const S = Daftar.state.data; S.rates = { ...S.rates, usdTry: 41.25, manual: true, updatedAt: new Date().toISOString() }; const c = Daftar.ops.addClient({ name: 'أبو خالد', phone: '0930000000', maxDays: 30, debtLimit: 100 }).client; Daftar.ops.addPurchase({ clientId: c.id, amount: 12.5, currency: 'USD', description: 'رز' }); }); await wait(700);
  console.log('filled', JSON.stringify(await p.ev(STEPS.fill))); await wait(1500); const seen = [], kept = {}; let shown = 0;
  const check = async (n) => { await quiet(); await wait(900); const a = await glass(W, H); await wait(1200); const later = await glass(W, H), first = shown < 7; if (first) snap('p-' + n + '-1was'); await p.ev(anew); await wait(900); const b = await glass(W, H), d = [apart(a, b), apart(later, b)]; if (first && d[1] > 0.3) { snap('p-' + n + '-2anew'); shown++; } else if (first) try { require('fs').unlinkSync((process.env.SHOTS || '/tmp/phone-shots') + '/p-' + n + '-1was.png'); } catch { /* none */ } seen.push(n + ' ' + d[0] + (d[0] !== d[1] ? '→' + d[1] : '')); (kept[n.replace(/\d+$/, '')] ||= []).push(d[1]); };
  const pages = STEPS.PAGES.filter((n) => !/^(pick|form)$/.test(n)); let k = 0;
  for (const n of pages) { if (n === 'sort') await p.ev(() => Daftar.ui.tab('clients')); await p.ev(STEPS.open, n); await check(n + (k++ > 17 ? '2' : '')); await p.ev(() => { const u = Daftar.ui; u.closeSheets(); u.tab('home'); }); await wait(500); }
  const app = seen.splice(0); console.log('THE APP, share of the glass that was wrong (%):', app.join(' | '));
  for (let s = 0; s < 6; s++) { await p.ev(plain, s); await check('plain' + s); }
  console.log('A PLAIN PAGE, share of the glass that was wrong (%):', seen.join(' | ')); const all = (x) => Object.entries(kept).filter(([n]) => /^plain/.test(n) === x).flatMap(([, v]) => v), bad = (v) => v.filter((x) => x > 0.3).length;
  console.log('RESULT app ' + bad(all(false)) + ' of ' + all(false).length + ' wrong, plain page ' + bad(all(true)) + ' of ' + all(true).length + ' wrong'); p.close(); await album(); process.exit(0);
})().catch(async (e) => { console.error(String(e.stack || e).slice(0, 1200)); snap('p-99-stopped'); await album(); process.exit(1); });
