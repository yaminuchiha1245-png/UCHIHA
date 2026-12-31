/* Test-only stand-in for the Android bridge. Runs in the page before the app loads. */
(function () {
  const cfg = window.__DEVICE__ || {};
  const base = cfg.base || '';
  const store = window.localStorage;
  const K = 'sim_state';
  if (cfg.state && !store.getItem('sim_seeded')) { store.setItem(K, JSON.stringify(cfg.state)); store.setItem('sim_seeded', '1'); }
  const calls = (window.__native = { calls: [], saves: 0, saveBytes: 0, toasts: [] });
  const note = (name, ...a) => { calls.calls.push([name, ...a]); };
  const post = (url, body) => fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ ok: false, error: 'network' }));
  let session = cfg.session || null, service = cfg.service || {}, es = null, stream = '';
  const cloudDone = (id, r) => window.onCloudNativeResult && window.onCloudNativeResult(id, r);
  const defer = (fn) => setTimeout(fn, cfg.delay || 0);
  window.Android = {
    loadSecureState: () => store.getItem(K) || '',
    saveSecureState: (j) => { store.setItem(K, j); calls.saves++; calls.saveBytes += j.length; },
    saveSecureStateChecked: (j) => { if (cfg.failSave) return false; store.setItem(K, j); calls.saves++; calls.saveBytes += j.length; return true; },
    restoreSecureState: (j) => { store.setItem(K, j); return true; },
    preserveLegacyState: () => true,
    hashPin: (p) => 'v2$' + btoa(String(p)),
    serviceStatus: () => JSON.stringify({ available: true, app_name: cfg.appName, ...service }),
    serviceRequest: (action, args, id) => {
      note('serviceRequest', action);
      post('/sim/service', { device: cfg.name, action, args: JSON.parse(args || '{}') }).then((r) => {
        if (r.ok && action === 'activate') { service = { ...r }; delete service.partner; }
        if (r.ok && action === 'status') service = { ...service, ...r };
        defer(() => window.onDebtServiceResult && window.onDebtServiceResult(id, r));
      });
    },
    cloudStatus: () => JSON.stringify(session ? { signedIn: true, userId: session.userId, email: session.email } : { signedIn: false }),
    cloudAuth: (action, email, password, id) => post('/sim/auth', { action, email, password }).then((r) => { if (r.ok) session = { userId: r.userId, email: r.email }; defer(() => cloudDone(id, r)); }),
    cloudRequest: (method, path, body, id) => {
      note('cloudRequest', method, path);
      post('/sim/cloud', { user: session && session.userId, method, path, body: body ? JSON.parse(body) : null }).then((r) => defer(() => cloudDone(id, r)));
    },
    cloudSignOut: (id) => { session = null; defer(() => cloudDone(id, { ok: true })); },
    cloudRealtimeStart: (sid, more) => {
      if (stream === sid + more && es) return; stream = sid + more; if (es) es.close();
      es = new EventSource(base + '/sim/events?store=' + encodeURIComponent(sid));
      es.onopen = () => window.onCloudRealtimeEvent && window.onCloudRealtimeEvent('connected', '{}');
      es.onmessage = (e) => window.onCloudRealtimeEvent && window.onCloudRealtimeEvent('change', e.data);
      es.onerror = () => window.onCloudRealtimeEvent && window.onCloudRealtimeEvent('disconnected', '');
    },
    cloudRealtimeStop: () => { if (es) es.close(); es = null; stream = ''; },
    copyText: (t) => note('copyText', t), shareText: (a, b) => note('shareText', a, b),
    refreshRates: () => { note('refreshRates'); defer(() => window.onNativeRates && window.onNativeRates(cfg.rates || { ok: true, usdTry: 41.25, usdSyp: 143, trySyp: 3.47, source: 'LiraScope', timestamp: new Date().toISOString() })); },
    exportCsv: (t, n) => note('exportCsv', t, n), exportBackup: (t, n) => note('exportBackup', t, n),
    exportPdf: (t, n) => note('exportPdf', t, n), exportDebtSummaryPdf: (t, n) => note('exportDebtSummaryPdf', t, n),
    exportShortagesPdf: (t, n) => note('exportShortagesPdf', t, n), exportInvoicePdf: (t, n) => note('exportInvoicePdf', t, n),
    driveBackupStatus: () => JSON.stringify(cfg.drive || { connected: false }), pickDriveBackup: () => { cfg.drive = { connected: true, place: cfg.drivePlace || 'drive', last_at: '' }; defer(() => window.onNativeDriveFolderSelected && window.onNativeDriveFolderSelected(true)); },
    disconnectDriveBackup: () => { cfg.drive = { connected: false }; }, driveBackup: (j) => { note('driveBackup', j.length); if (cfg.drive && cfg.drive.connected) cfg.drive.last_at = new Date().toISOString(); defer(() => window.onNativeDriveBackupResult && window.onNativeDriveBackupResult({ ok: true })); },
    scanBarcode: () => { note('scanBarcode'); const code = cfg.nextScan; if (code) defer(() => window.onNativeBarcodeScanned && window.onNativeBarcodeScanned(code)); },
    pickBackup: () => { note('pickBackup'); if (cfg.file !== undefined) defer(() => (cfg.file ? window.onNativeBackupPicked(cfg.file) : window.onNativeBackupCancelled())); }, pickDigitalProof: () => { note('pickDigitalProof'); defer(() => window.onDigitalProofPicked && window.onDigitalProofPicked('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'proof')); },
    qrDataUrl: () => '', notifyUser: (a, b) => note('notifyUser', a, b),
    requestBiometric: (cb) => { note('requestBiometric', cb); defer(() => window[cb] && window[cb](cfg.biometric !== false, cfg.biometric !== false ? 'biometric' : 'pin')); }
  };
  if (cfg.extraBridge) {
    window.Android.shareFile = (b64, name, mime) => { note('shareFile', name, mime, b64.length); (window.__files = window.__files || {})[name] = b64; };
    window.Android.insets = () => JSON.stringify(cfg.insets || { top: 0, bottom: 0 });
    window.Android.haptic = (k) => note('haptic', k); window.Android.bars = (light) => note('bars', light);
    /* The first app beside this one, and a copy that it hands over. */
    window.Android.takeIncoming = () => { const t = cfg.incoming || ''; cfg.incoming = ''; return t; }; window.Android.oldApp = () => !!cfg.oldApp; window.Android.openOldApp = () => note('openOldApp');
    /* The small files beside the book. */
    const B = 'blk_'; if (cfg.blocks && !cfg.memBlocks && !store.getItem('sim_blocks')) { for (const [k, v] of Object.entries(cfg.blocks)) store.setItem(B + k, v); store.setItem('sim_blocks', '1'); }
    window.Android.blockSave = (k, v) => { if (cfg.failSave || window.__failBlocks) return false; store.setItem(B + k, v); calls.blocks = (calls.blocks || 0) + 1; return true; }; window.Android.blockLoad = (k) => store.getItem(B + k) || '';
    window.Android.blockList = () => JSON.stringify(Object.keys(store).filter((k) => k.startsWith(B)).map((k) => k.slice(B.length))); window.Android.blockClear = () => { for (const k of Object.keys(store)) if (k.startsWith(B)) store.removeItem(k); return true; };
    if (cfg.memBlocks) { const M = new Map(Object.entries(cfg.blocks || {})); window.Android.blockSave = (k, v) => { M.set(k, v); calls.blocks = (calls.blocks || 0) + 1; return true; }; window.Android.blockLoad = (k) => M.get(k) || ''; window.Android.blockList = () => JSON.stringify([...M.keys()]); } /* a shop too big for this browser's own store */
    window.Android.scanShow = (...a) => note('scanShow', ...a); window.Android.scanHide = () => note('scanHide'); window.Android.scanTorch = (on) => note('scanTorch', on); if (cfg.wide !== false) window.Android.wide = (on) => note('wide', on);
    /* A computer: what only a phone has is not there. */
    if (cfg.pc) { window.Android.kind = () => 'windows'; for (const k of ['scanShow', 'scanHide', 'scanTorch', 'scanBarcode', 'wide', 'haptic', 'requestBiometric', 'bars', 'takeIncoming', 'oldApp', 'openOldApp']) delete window.Android[k]; }
    /* A computer with printers. */
    if (cfg.printers) { window.Android.printers = () => JSON.stringify({ list: cfg.printers, now: cfg.printers[0] }); window.Android.printImage = (b64, name, mm) => { note('printImage', name, mm); window.__slip = b64; defer(() => window.onPrinted && window.onPrinted(!cfg.noPaper, cfg.noPaper || '')); }; }
  }
  window.__bridgeCfg = cfg;
})();
