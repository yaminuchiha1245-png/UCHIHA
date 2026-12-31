/* Two-device test harness: serves an assets folder and the simulated backend. */
process.env.TZ = 'Asia/Damascus'; /* the same clock as the test phones */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = (() => { try { return require('playwright'); } catch (_e) { return require('playwright-core'); } })();
const Sim = require('./sim.js');
const bridge = fs.readFileSync(path.join(__dirname, 'bridge.js'), 'utf8');
/* The real bridge refuses a call whose number of values differs from the Java method, so the pages are held to that here too. */
const JAVA = path.join(__dirname, '../app/src/main/java/com/uchiha/debtstore/MainActivity.java');
const CLOUD = path.join(__dirname, '../app/src/main/java/com/uchiha/debtstore/Cloud.java'), ALLOWED = fs.existsSync(CLOUD) ? new Set([...fs.readFileSync(CLOUD, 'utf8').matchAll(/"(\/(?:rest|functions)\/v1\/[^"]+)"/g)].map((m) => m[1])) : null;
const METHODS = fs.existsSync(JAVA) ? Object.fromEntries([...fs.readFileSync(JAVA, 'utf8').matchAll(/@JavascriptInterface\s+public\s+\w+\s+(\w+)\(([^)]*)\)/g)].map((m) => [m[1], m[2].trim() ? m[2].split(',').length : 0])) : null;
const strict = METHODS && 'if (!(window.__DEVICE__ || {}).old) { const M = ' + JSON.stringify(METHODS) + ', A = window.Android; for (const k of Object.keys(A)) { if (!(k in M)) { if (!/^print|^kind$/.test(k)) delete A[k]; continue; } const f = A[k]; A[k] = (...a) => { if (a.length !== M[k]) { console.error("bridge: " + k + " takes " + M[k] + " values, not " + a.length); throw new Error("Method not found"); } return f(...a); }; } if (!(window.__DEVICE__ || {}).pc) for (const k in M) if (!(k in A)) console.error("bridge: the test phone lacks " + k); }';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

const APP = path.join(__dirname, '../app/src/main/assets');
/* The engine without its screens, for tests about data only. */
const CORE = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><body>' + ['01-util', '02-state', '03-ledger', '04-ops', '05-sync', '06-native', '07-service', '08-journal', '12-periods', '14-sale', '16-share'].map((f) => '<script src="js/' + f + '.js"></script>').join('') +
  '<script>Daftar.ui={toast:(t)=>{(window.__toasts=window.__toasts||[]).push(t)},refresh(){},lastTouch:0};Daftar.state.load();Daftar.state.account=Daftar.state.data.activeAccountId;Daftar.journal.boot();</script></body></html>';
/* start('core') serves that page; start() serves the app; start(folder) serves another version of it. */
async function start(assets, simOpts) {
  const sim = new Sim(simOpts), core = assets === 'core', root = path.resolve(!assets || core ? APP : assets);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/sim/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': ok\n\n');
      const off = sim.subscribe(url.searchParams.get('store'), (t, row) => res.write('data: ' + JSON.stringify({ table: t, id: row.id, ...(/^pos_/.test(t) ? { record: row } : {}) }) + '\n\n'));
      req.on('close', off); return;
    }
    if (url.pathname.startsWith('/sim/')) {
      let body = ''; req.on('data', (d) => (body += d)); req.on('end', () => {
        const b = body ? JSON.parse(body) : {}; let out;
        try {
          if (url.pathname === '/sim/cloud') { if (ALLOWED && !ALLOWED.has(String(b.path).split('?')[0])) { console.log('✗ the phone does not let through ' + b.path); process.exitCode = 1; out = { ok: false, error: 'cloud path not allowed' }; } else out = sim.request(b.user, b.method, b.path, b.body); }
          else if (url.pathname === '/sim/auth') out = sim.auth(b.action, b.email, b.password);
          else out = sim.service({ device: b.device }, b.action, b.args || {});
        } catch (e) { out = { ok: false, status: 500, error: String(e && e.message || e) }; }
        setTimeout(() => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(out)); }, sim.latency || 0);
      }); return;
    }
    const file = path.join(root, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root) || !fs.existsSync(file)) { res.statusCode = 404; res.end('nf'); return; }
    res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
    let data = core && file.endsWith('index.html') ? Buffer.from(CORE) : fs.readFileSync(file);
    if (file.endsWith('index.html')) data = Buffer.from(data.toString('utf8').replace("connect-src 'none'", "connect-src 'self'"));
    res.end(data);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find((f) => fs.existsSync(f)), args: ['--no-sandbox'] });
  const devices = [];
  async function device(cfg) {
    const ctx = await browser.newContext({ viewport: cfg.viewport || { width: 390, height: 844 }, ...(cfg.desk ? { screen: { width: Math.max(1366, cfg.viewport?.width || 0), height: Math.max(768, cfg.viewport?.height || 0) } } : {}), deviceScaleFactor: cfg.dpr || 2, isMobile: !cfg.desk, hasTouch: !cfg.desk, locale: 'ar', timezoneId: cfg.tz || 'Asia/Damascus', colorScheme: cfg.dark ? 'dark' : 'light', reducedMotion: cfg.calm || process.env.CALM ? 'reduce' : 'no-preference' });
    /* A page outside the app never leaves the computer: its address is what is checked. */
    await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (r) => r.fulfill({ contentType: 'text/html', body: '<title>WhatsApp</title>' }));
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
    if (cfg.clock) await page.clock.install({ time: cfg.clock });
    await page.addInitScript({ content: 'window.__DEVICE__=' + JSON.stringify({ base, name: cfg.name, session: cfg.session, state: cfg.state, service: cfg.service, delay: cfg.delay, biometric: cfg.biometric, rates: cfg.rates, nextScan: cfg.nextScan, wide: cfg.wide, pc: cfg.pc, printers: cfg.printers, noPaper: cfg.noPaper, memBlocks: cfg.memBlocks, extraBridge: cfg.extraBridge, drive: cfg.drive, drivePlace: cfg.drivePlace, insets: cfg.insets, blocks: cfg.blocks, incoming: cfg.incoming, oldApp: cfg.oldApp, appName: cfg.appName, file: cfg.file }) + ';' });
    if (cfg.throttle) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.throttle }); }
    await page.addInitScript({ content: bridge });
    if (strict && !cfg.old && !/debt-app/.test(root)) await page.addInitScript({ content: strict });
    await page.goto(base + '/index.html');
    const d = { page, ctx, errors, cfg }; devices.push(d); return d;
  }
  return { sim, base, browser, device, stop: async () => { await browser.close(); server.closeAllConnections && server.closeAllConnections(); server.close(); } };
}
/* A state shaped like the ones the released app writes. */
function appState(o) {
  const acc = { id: 'ACC-' + (o.role || 'owner'), name: o.name || 'المالك', role: o.role || 'owner', pinHash: 'v2$' + Buffer.from('1234').toString('base64'), permissions: { purchase: true, payment: true, clients: true } };
  if (o.role === 'partner') acc.cloudPartner = true; if (o.userId) acc.remoteUserId = o.userId;
  const s = { version: 1, setupDone: true, shop: { name: o.shop || 'متجر التجربة', phone: '', village: '', address: '', pdfFooter: 'شكراً لتعاملكم معنا' }, rates: { usdTry: 40, usdSyp: 0, trySyp: 0, updatedAt: new Date().toISOString(), source: 'يدوي', manual: true }, accounts: [acc], activeAccountId: acc.id, clients: o.clients || [], entries: o.entries || [], deferred: [], shortages: [], settings: { autoRates: false, rateRefreshHours: 8, rateAlertTry: 0.25, requireBiometricPayment: false, requireBiometricPurchase: false, rateTemplate: 'x {SHOP} {USD_TRY}', lockMinutes: 5, clientSort: 'pinned_name' }, audit: [], products: [], invoices: [] };
  if (o.storeId && o.link !== 'code') s.cloud = { linked: true, storeId: o.storeId, storeName: s.shop.name, inviteCode: '', userId: o.userId, email: '', role: o.role || 'owner', displayName: acc.name, members: [], pending: [], online: true, lastSyncAt: null, lastError: '' };
  if (o.storeId && o.link === 'code') s.cloudSync = { storeId: o.storeId, userId: o.userId, linked: true, version: '1.5.30' };
  return s;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { start, appState, wait, Sim, APP };
