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
    serviceStatus: () => JSON.stringify({ available: true, ...service }),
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
    cloudRealtimeStart: (sid) => {
      if (stream === sid && es) return; stream = sid; if (es) es.close();
      es = new EventSource(base + '/sim/events?store=' + encodeURIComponent(sid));
      es.onopen = () => window.onCloudRealtimeEvent && window.onCloudRealtimeEvent('connected', '{}');
      es.onmessage = (e) => window.onCloudRealtimeEvent && window.onCloudRealtimeEvent('change', e.data);
      es.onerror = () => window.onCloudRealtimeEvent && window.onCloudRealtimeEvent('disconnected', '');
    },
    cloudRealtimeStop: () => { if (es) es.close(); es = null; stream = ''; },
    copyText: (t) => note('copyText', t), shareText: (a, b) => note('shareText', a, b),
    refreshRates: () => { note('refreshRates'); defer(() => window.onNativeRates && window.onNativeRates(cfg.rates || { ok: true, usdTry: 41.25, usdSyp: 13000, trySyp: 315, source: 'LiraScope', timestamp: new Date().toISOString() })); },
    exportCsv: (t, n) => note('exportCsv', t, n), exportBackup: (t, n) => note('exportBackup', t, n),
    exportPdf: (t, n) => note('exportPdf', t, n), exportDebtSummaryPdf: (t, n) => note('exportDebtSummaryPdf', t, n),
    exportShortagesPdf: (t, n) => note('exportShortagesPdf', t, n), exportInvoicePdf: (t, n) => note('exportInvoicePdf', t, n),
    driveBackupStatus: () => JSON.stringify(cfg.drive || { connected: false }), pickDriveBackup: () => { cfg.drive = { connected: true, place: cfg.drivePlace || 'drive', last_at: '' }; defer(() => window.onNativeDriveFolderSelected && window.onNativeDriveFolderSelected(true)); },
    disconnectDriveBackup: () => { cfg.drive = { connected: false }; }, driveBackup: (j) => { note('driveBackup', j.length); if (cfg.drive && cfg.drive.connected) cfg.drive.last_at = new Date().toISOString(); defer(() => window.onNativeDriveBackupResult && window.onNativeDriveBackupResult({ ok: true })); },
    scanBarcode: () => { note('scanBarcode'); const code = cfg.nextScan; if (code) defer(() => window.onNativeBarcodeScanned && window.onNativeBarcodeScanned(code)); },
    pickBackup: () => note('pickBackup'), pickDigitalProof: () => { note('pickDigitalProof'); defer(() => window.onDigitalProofPicked && window.onDigitalProofPicked('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'proof')); },
    qrDataUrl: () => '', notifyUser: (a, b) => note('notifyUser', a, b),
    requestBiometric: (cb) => { note('requestBiometric', cb); defer(() => window[cb] && window[cb](cfg.biometric !== false, cfg.biometric !== false ? 'biometric' : 'pin')); }
  };
  if (cfg.extraBridge) {
    window.Android.shareFile = (b64, name, mime) => { note('shareFile', name, mime, b64.length); (window.__files = window.__files || {})[name] = b64; };
    window.Android.insets = () => JSON.stringify(cfg.insets || { top: 0, bottom: 0 });
    window.Android.haptic = (k) => note('haptic', k);
  }
  window.__bridgeCfg = cfg;
})();
