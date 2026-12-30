/* Preview only. Plays the phone and the server for the app's own code, with invented sample data.
   It uses no network and never touches the real shop. */
(function () {
'use strict';
const BUILD = window.PREVIEW_BUILD, KEY = 'daftar-preview', PARTS = ['t', 'users', 'licenses', 'sessions', 'backups', 'audit', 'wallets'], KINDS = ['demo', 'new-shop', 'new-partner'];
/* Some viewers give a page no storage at all; the app itself always has it on a phone. */
try { void window.localStorage.length; } catch (_e) { const m = new Map(); Object.defineProperty(window, 'localStorage', { value: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) } }); }
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const box = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (_e) { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_e) {} }, clear() { try { localStorage.removeItem(KEY); } catch (_e) {} } };
const asked = location.hash.slice(1), kind = KINDS.includes(asked) ? asked : 'demo', sim = new window.UchihaSim();
let dev = null, old = box.get();
if (old && old.build === BUILD && old.kind === kind && old.dev) { for (const k of PARTS) sim[k] = old.sim[k]; dev = old.dev; } else {
  const demo = window.Demo.seed(sim), own = sim.licenses.find((l) => l.kind === 'owner');
  sim.addLicense({ code: 'PARTNER-PREVIEW', kind: 'partner', label: 'مروان', phone: '0933 000 222', partner: { cloud_email: 'partner@preview', cloud_password: 'preview2', store_id: demo.store.id, store_name: demo.store.name } });
  const days = window.Demo.share(sim, demo, window.Demo.journal(demo));
  if (kind === 'demo') { sim.sessions.phone = own.id; dev = { state: JSON.stringify(window.Demo.phone(demo, { pinHash: 'v2$' + btoa('1234') })), session: { userId: demo.owner.id, email: 'owner@preview' }, service: { license_id: own.id, active: true, role: 'owner', label: own.label }, drive: { connected: false }, blocks: days }; }
  else dev = { state: '', session: null, service: {}, drive: { connected: false }, blocks: {} };
}
let timer = 0; const keep = () => { clearTimeout(timer); timer = setTimeout(save, 500); };
function save() { clearTimeout(timer); const s = {}; for (const k of PARTS) s[k] = sim[k]; s.backups = sim.backups.slice(0, 2); box.set({ build: BUILD, kind, dev, sim: s }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

/* The sample shop fills in at once the first time; after that answers take as long as a real connection. */
let asks = 0; const later = (f, ms) => setTimeout(f, ms === undefined ? (++asks < 14 && !old ? 4 : 130 + Math.random() * 150) : ms), ui = () => window.Daftar && window.Daftar.ui, toast = (t, o) => ui().toast(t, o);
let off = null, stream = '', files = null, pages = [], scans = 0;
const cloud = (id, r) => later(() => window.onCloudNativeResult && window.onCloudNativeResult(id, copy(r)));
const live = (type, body) => window.onCloudRealtimeEvent && window.onCloudRealtimeEvent(type, body || '{}');
const attempt = (f) => { try { return f(); } catch (e) { return { ok: false, status: 500, error: String(e && e.message || e) }; } };
if (window.claude && window.claude.use) window.claude.use('downloads').then((d) => { files = d; }, () => {});

/* A file the app has just made: its pages are shown here, and can be saved where the viewer allows it. */
let made = null;
function show(title, body, foot) { ui().sheet({ title, cls: 'pvs', render: () => body, foot: foot ? () => foot : undefined }); }
async function saveFile(name, data) { if (!files) { toast('داخل التطبيق يُحفظ الملف في التنزيلات وتفتح قائمة المشاركة', { ms: 4200 }); return; } try { await files.save({ filename: name, data }); } catch (e) { if (e && e.code !== 'declined') toast('الحفظ غير متاح داخل المعاينة. داخل التطبيق يُحفظ في التنزيلات.', { ms: 4200 }); } }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function message(title, text, where) { show(title, '<p class="pvt">' + esc(text) + '</p><p class="hint">' + where + '</p>'); }

window.Android = {
  loadSecureState: () => dev.state, saveSecureState: (j) => { dev.state = j; keep(); }, saveSecureStateChecked: (j) => { dev.state = j; keep(); return true; }, restoreSecureState: (j) => { dev.state = j; keep(); return true; }, preserveLegacyState: () => true,
  hashPin: (p) => 'v2$' + btoa(String(p)),
  serviceStatus: () => JSON.stringify(Object.assign({ available: true }, dev.service)),
  serviceRequest: (action, args, id) => later(() => { const r = attempt(() => sim.service({ device: 'phone' }, action, JSON.parse(args || '{}'))); if (r.ok && action === 'activate') { dev.service = Object.assign({}, r); delete dev.service.partner; } if (r.ok && action === 'status') Object.assign(dev.service, r); keep(); window.onDebtServiceResult(id, copy(r)); }),
  cloudStatus: () => JSON.stringify(dev.session ? { signedIn: true, userId: dev.session.userId, email: dev.session.email } : { signedIn: false }),
  cloudAuth: (action, email, password, id) => { const r = attempt(() => sim.auth(action, email, password)); if (r.ok) dev.session = { userId: r.userId, email: r.email }; keep(); cloud(id, r); },
  cloudRequest: (method, path, body, id) => { const r = attempt(() => sim.request(dev.session && dev.session.userId, method, path, body ? JSON.parse(body) : null)); if (method !== 'GET') keep(); cloud(id, r); },
  cloudSignOut: (id) => { dev.session = null; keep(); cloud(id, { ok: true }); },
  cloudRealtimeStart: (sid, more) => { if (stream === sid + more && off) return; if (off) off(); stream = sid + more; off = sim.subscribe(sid, (table, row) => { if (!sim.offline) later(() => live('change', JSON.stringify({ table, id: row.id, record: /^pos_/.test(table) ? row : undefined })), 80); }); later(() => live(sim.offline ? 'disconnected' : 'connected')); },
  cloudRealtimeStop: () => { if (off) off(); off = null; stream = ''; },
  copyText: (t) => { const p = navigator.clipboard && navigator.clipboard.writeText(t); if (p) p.catch(() => {}); toast('تم النسخ', { good: true }); },
  shareText: (title, text) => message(title || 'مشاركة', text, 'داخل التطبيق تفتح قائمة المشاركة ومعها هذا النص.'),
  /* The day book's small files. */
  blockSave: (k, v) => { dev.blocks[k] = v; keep(); return true; }, blockLoad: (k) => dev.blocks[k] || '', blockList: () => JSON.stringify(Object.keys(dev.blocks)), blockClear: () => { dev.blocks = {}; keep(); return true; },
  scanShow: () => camera(true), scanHide: () => camera(false), scanTorch: () => {},
  shareFile: (b64, name, mime) => { const raw = atob(b64), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); made = { name, bytes }; if (/^image/.test(mime || '')) pages = ['data:' + mime + ';base64,' + b64]; show(name.replace(/\.(pdf|png)$/, ''), '<div class="pvp" data-act="pv-zoom">' + pages.map((s, i) => '<img alt="صفحة ' + (i + 1) + '" src="' + s + '">').join('') + '</div><p class="hint">اضغط على الصفحة لتكبيرها.</p>', '<button type="button" class="btn ink" data-act="pv-save"><span>حفظ الملف</span></button>'); },
  exportCsv: (t, n) => saveFile(n, '\ufeff' + t), exportBackup: (t, n) => saveFile(n, t),
  refreshRates: () => later(() => window.onNativeRates(sim.offline ? { ok: false } : { ok: true, usdTry: 50.9, usdSyp: 143, trySyp: 2.81, source: 'LiraScope', timestamp: new Date().toISOString() }), 700),
  driveBackupStatus: () => JSON.stringify(dev.drive), pickDriveBackup: () => { dev.drive = { connected: true, place: 'drive', last_at: '' }; later(() => window.onNativeDriveFolderSelected(true)); }, disconnectDriveBackup: () => { dev.drive = { connected: false }; }, driveBackup: () => { if (dev.drive.connected) dev.drive.last_at = new Date().toISOString(); keep(); later(() => window.onNativeDriveBackupResult({ ok: true }), 600); },
  scanBarcode: async () => { const list = sim.t.products.filter((p) => p.active).slice(0, 5).map((p) => ({ v: p.barcode, t: esc(p.name), s: '<bdi dir="ltr">' + p.barcode + '</bdi>', ic: 'box' })); const v = await ui().choose({ title: 'الكاميرا تعمل داخل التطبيق. اختر باركودًا للتجربة', list: list.concat([{ v: 'new', t: 'باركود غير مسجل', s: 'لتجربة إضافة منتج', ic: 'barcode' }]) }); if (!v) window.onNativeBarcodeCancelled(); else window.onNativeBarcodeScanned(v === 'new' ? '86905050' + (10 + ++scans) : v); },
  pickBackup: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => window.onNativeBackupPicked(i.files[0] ? await i.files[0].text() : ''); i.oncancel = () => window.onNativeBackupCancelled(); i.click(); },
  qrDataUrl: () => '', notifyUser: (title, body) => banner(title, body), requestBiometric: (cb) => later(() => window[cb](true, 'biometric'), 420),
  insets: () => '{"top":' + (Number(window.PREVIEW_TOP) || 0) + ',"bottom":0}', haptic: (k) => { try { navigator.vibrate(k === 'bad' ? [18, 45, 18] : k === 'ok' ? 14 : 7); } catch (_e) {} }
};

/* The camera. A page cannot open the real one here, so a label passes in front of it and a tap reads it. */
const L = '0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011'.split(' '), PAR = 'LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL'.split(' ');
function bars(code) { const inv = (s) => s.replace(/./g, (c) => (c === '0' ? '1' : '0')), rev = (s) => [...s].reverse().join(''), d = [...code].map(Number); let b = '101'; for (let i = 1; i < 7; i++) b += PAR[d[0]][i - 1] === 'L' ? L[d[i]] : rev(inv(L[d[i]])); b += '01010'; for (let i = 7; i < 13; i++) b += inv(L[d[i]]); b += '101'; let out = ''; for (let i = 0; i < 95; i++) if (b[i] === '1') out += '<rect x="' + i + '" width="1.02" height="30"/>'; return '<svg viewBox="0 0 95 30" preserveAspectRatio="none">' + out + '</svg>'; }
let nth = 0; const next = () => { const a = window.Daftar.goods.all().filter((p) => /^\d{13}$/.test(p.barcode || '')); return a.length ? a[(3 + 5 * nth++) % a.length] : null; };
function camera(on) {
  const el = document.querySelector('#sheets #cam') || document.querySelector('.page:not([hidden]) #cam'); if (!on || !el) return; if (el.firstChild) return;
  const draw = () => { const p = next(); el.innerHTML = '<button type="button" class="pvc" aria-label="قراءة">' + (p ? '<span class="lab"><b>' + esc(p.name) + '</b>' + bars(p.barcode) + '<small>' + p.barcode + '</small></span>' : '') + '<i></i><em>كاميرا تجريبية، اضغط لقراءة الصنف</em></button>'; el.firstChild.onclick = (e) => { e.stopPropagation(); if (!p) return; const c = el.firstChild; c.classList.add('hit'); setTimeout(() => { window.onScanCode(p.barcode); if (el.isConnected) draw(); }, 90); }; }; draw();
}

/* A notification as the phone shows it. */
let gone = 0; function banner(title, body) { const n = document.getElementById('pvn'); n.replaceChildren(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: body })); n.className = 'on'; clearTimeout(gone); gone = setTimeout(() => { n.className = ''; }, 5200); }

/* Calls and WhatsApp leave the app; the numbers here are invented, so the preview only says what would happen. */
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; const u = a.getAttribute('href');
  if (/^tel:/.test(u)) { e.preventDefault(); toast('داخل التطبيق يفتح الاتصال على ' + u.slice(4)); }
  else if (/^https:\/\/wa\.me/.test(u)) { e.preventDefault(); const t = new URL(u).searchParams.get('text'); if (t) message('رسالة واتساب', t, 'داخل التطبيق يفتح واتساب ومعه هذا النص.'); else toast('داخل التطبيق يفتح واتساب'); }
}, true);

const restart = (to) => { box.clear(); if (to) location.hash = to; location.reload(); };
/* The partner's phone: once a debt, once a sale for cash, and so on. */
let turn = 0; function partnerSells() {
  const st = sim.t.stores[0], who = sim.users.find((u) => u.email === 'partner@preview'), all = sim.t.products.filter((p) => p.currency === 'SYP' && p.track_quantity), a = [3, 7, 11].map((k) => all[(k * ++nth + turn) % all.length]).filter((p, i, x) => x.indexOf(p) === i).slice(0, 2), sum = a.reduce((n, p) => n + p.price, 0), now = new Date().toISOString();
  sim.request(who.id, 'POST', '/rest/v1/pos_sales?on_conflict=id', { id: sim.constructor.uuid(), store_id: st.id, number: 0, sold_at: now, currency: 'SYP', amount: sum, note: '', person: '', customer_id: null, items: a.map((p) => ({ p: p.id, n: p.name, b: p.barcode, u: p.price, c: p.currency, q: 1, k: p.cost, kc: p.cost_currency, t: 1 })), rate_usd_syp: 143, rate_usd_try: 50.9, counted: true, recorded_by_name: 'مروان', void_at: null, void_by_name: '' }); keep();
  toast('مروان باع بـ ' + sum + ' ل.س مقبوض. انظر الصندوق والبضاعة', { ms: 4200 });
}
function partnerBuys() {
  if (turn++ % 2) return partnerSells();
  const st = sim.t.stores[0], who = sim.users.find((u) => u.email === 'partner@preview'), list = sim.t.customers.filter((c) => c.store_id === st.id && !c.is_deleted), c = list[Math.floor(Math.random() * Math.min(12, list.length))], what = [['خبز ولبن', 150], ['رز وسمنة', 760], ['منظفات', 320], ['دخان', 175], ['بيض', 460]][Math.floor(Math.random() * 5)], id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  sim.request(who.id, 'POST', '/rest/v1/transactions', { store_id: st.id, customer_id: c.id, source_key: 'entry:' + id, kind: 'purchase', description: what[0], original_currency: 'SYP', original_amount: what[1], usd_amount: Math.round(what[1] / 143 * 100) / 100, rate_usd_try: 50.9, rate_usd_syp: 143, recorded_by: who.id, recorded_by_name: 'مروان', auth_method: 'none', created_at: new Date().toISOString() }); keep();
  toast('مروان سجّل ' + what[1] + ' ل.س على ' + c.name + ' من هاتفه', { ms: 4200 });
}
async function tools() {
  const demo = kind === 'demo', cut = sim.offline, v = await ui().choose({ title: 'تجربة ببيانات غير حقيقية', list: [
    demo && window.Daftar.state.account && !cut && { v: 'partner', t: turn % 2 ? 'شريكك يبيع مقبوض الآن' : 'شريكك يسجّل دينًا الآن', s: 'من جهاز ثانٍ، ويصلك مباشرة', ic: 'handshake' },
    demo && { v: 'net', t: cut ? 'إعادة الإنترنت' : 'قطع الإنترنت', s: cut ? 'يُرفع كل ما سجّلته وهو مقطوع' : 'سجّل واشتغل، ثم أعده', ic: cut ? 'cloud' : 'wifiOff', box: cut ? 'g' : 'r' },
    kind !== 'new-shop' && { v: 'new-shop', t: 'هاتف جديد لصاحب محل', s: 'التفعيل ثم إنشاء الدفتر', ic: 'store' }, kind !== 'new-partner' && { v: 'new-partner', t: 'هاتف جديد لشريك', s: 'ينضم بكود إلى بقالة أبو علي', ic: 'userPlus' },
    demo && window.Daftar.state.account && { v: 'desk', t: window.Daftar.ui.desk ? 'وضع الهاتف' : 'وضع اللابتوب', s: window.Daftar.ui.desk ? 'الواجهة البسيطة' : 'لوحة التحكم الكبيرة، ويفتح وحده على شاشة عريضة', ic: 'laptop' },
    { v: 'demo', t: demo ? 'إعادة البيانات كما كانت' : 'العودة إلى المحل التجريبي', s: 'الرمز 1234', ic: 'undo' }].filter(Boolean) });
  if (v === 'desk') window.Daftar.ui.acts[window.Daftar.ui.desk ? 'desk-off' : 'desk-on'](); else if (v === 'partner') partnerBuys(); else if (v === 'net') { sim.offline = !cut; live(sim.offline ? 'disconnected' : 'connected'); window.Daftar.sync.run({}); toast(sim.offline ? 'الإنترنت مقطوع الآن' : 'عاد الإنترنت', { good: !sim.offline }); } else if (v) restart(v);
}
/* Once the app has started. */
window.previewReady = () => {
  const D = window.Daftar; D.exports.onPages = (list) => { pages = list.slice(0, 10).map((c) => { const k = 1000 / c.width, q = document.createElement('canvas'); q.width = 1000; q.height = Math.round(c.height * k); const g = q.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, q.width, q.height); return q.toDataURL('image/jpeg', 0.86); }); };
  D.ui.on({ 'pv-tools': tools, 'pv-save': () => made && saveFile(made.name, made.bytes.slice()), 'pv-zoom': () => { const b = document.querySelector('.pvp'); b.classList.toggle('pan', b.classList.toggle('big')); b.scrollLeft = b.classList.contains('big') ? -1 : 0; } });
  const hint = document.getElementById('pvh'), code = { 'new-shop': 'SHOP-PREVIEW', 'new-partner': 'PARTNER-PREVIEW' }[kind], gate = document.getElementById('gate');
  const look = () => { const at = D.gate.open ? D.gate.name : ''; hint.textContent = at === 'lock' && kind === 'demo' ? 'معاينة ببيانات تجريبية. الرمز 1234' : at === 'activate' && code ? 'كود التجربة مكتوب، اضغط تفعيل' : at === 'newpin' || at === 'setup' ? 'معاينة، اكتب ما تريد' : ''; const room = hint.textContent ? 34 : 0; if (room !== look.room) { look.room = room; D.ui.fit(room, 0); } if (at === 'activate' && code) { const i = gate.querySelector('[name=code]'); if (i && !i.value) i.value = code; } };
  /* The sample shop is already complete when the lock opens. */
  if (kind === 'demo' && !old) { const S = D.state; S.account = S.data.accounts[0].id; D.sync.run({ full: true }).then(() => { D.ui.hideToast(); if (D.gate.open && D.gate.name === 'lock') S.account = null; S.flush(); }); }
  new MutationObserver(look).observe(gate, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); look();
};
})();
