/* What the pages may ask of the computer. The names are those the phone answers to; what a computer has no use for (camera, vibration,
   fingerprint, turning the screen) is left out, and the pages then hide it. Questions are answered at once; what needs time comes back
   through a page function, as on the phone. */
(() => {
  'use strict';
  if (window.top !== window || !window.chrome || !chrome.webview) return;
  const pc = chrome.webview.hostObjects.sync.pc, text = (n, a, b, c, d) => String(pc.Do(n, String(a ?? ''), String(b ?? ''), String(c ?? ''), String(d ?? '')) ?? ''), yes = (...x) => text(...x) === '1';
  window.Android = {
    kind: () => 'windows', insets: () => '{"top":0,"bottom":0}', preserveLegacyState: () => true,
    loadSecureState: () => text('load'), saveSecureStateChecked: (t) => yes('save', t), restoreSecureState: (t) => yes('restore', t), hashPin: (p) => text('pin', p),
    blockSave: (n, t) => yes('blockSave', n, t), blockLoad: (n) => text('blockLoad', n), blockList: () => text('blockList'), blockClear: () => yes('blockClear'),
    cloudStatus: () => text('cloudStatus'), cloudAuth: (a, e, p, id) => { text('cloudAuth', a, e, p, id); }, cloudRequest: (m, p, b, id) => { text('cloudRequest', m, p, b, id); },
    cloudRealtimeStart: (s, more) => { text('liveStart', s, more); }, cloudRealtimeStop: () => { text('liveStop'); },
    serviceStatus: () => text('serviceStatus'), serviceRequest: (a, v, id) => { text('serviceRequest', a, v, id); },
    shareFile: (b64, name, mime) => { text('file', b64, name, mime); }, exportCsv: (t, n) => { text('csv', t, n); }, exportBackup: (t, n) => { text('backup', t, n); }, pickBackup: () => { text('pickBackup'); },
    driveBackupStatus: () => text('copyStatus'), pickDriveBackup: () => { text('copyPick'); }, disconnectDriveBackup: () => { text('copyDrop'); }, driveBackup: (t) => { text('copyWrite', t); },
    tint: (colour, light) => { text('tint', colour, light ? '1' : ''); },
    refreshRates: () => { text('rates'); }, notifyUser: (t, b) => { text('notice', t, b); }, copyText: (t) => { text('copy', t); }, shareText: (t, b) => { text('shareText', t, b); },
    printers: () => text('printers'), printImage: (b64, name, mm) => { text('print', b64, name, mm); }
  };
  chrome.webview.addEventListener('message', (e) => {
    const m = e.data; if (!m || typeof m.f !== 'string' || !Array.isArray(m.a)) return; if (m.f === 'toast') { window.Daftar?.ui?.toast?.(m.a[0], m.a[1] || {}); return; }
    const f = window[m.f]; if (typeof f === 'function') f(...m.a);
  });
  /* The window is closing: the pages do what they do on a phone when somebody leaves the app. */
  window.__leave = () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); return window.Daftar?.state?.flush?.() !== false; };
})();
