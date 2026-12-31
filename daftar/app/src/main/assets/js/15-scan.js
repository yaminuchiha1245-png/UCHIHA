/* Daftar 2.1 — reading barcodes. Three ways in, one way on: the phone's camera reading live inside the page, a hand scanner that types
   like a keyboard, and a code typed by a person. Whatever page is open decides what a code means there; elsewhere it starts a sale. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, UI = D.ui;
const N = (D.scan = { on: false, torch: false });
const A = () => S.native() || {}, has = (k) => typeof A()[k] === 'function';

/* ---- sounds: made here, so they come at once and need no file ---- */
let audio = null; const TONES = { ok: [[1560, 0, 0.055]], bad: [[240, 0, 0.13], [190, 0.15, 0.18]], done: [[1050, 0, 0.06], [1580, 0.075, 0.1]] };
N.ding = (kind) => {
  if (S.data.settings.sound === false) return; try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); const t0 = audio.currentTime + 0.004;
    for (const [f, at, len] of TONES[kind] || TONES.ok) { const o = audio.createOscillator(), g = audio.createGain(); o.type = kind === 'bad' ? 'square' : 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(kind === 'bad' ? 0.09 : 0.24, t0 + at + 0.006); g.gain.setValueAtTime(kind === 'bad' ? 0.09 : 0.24, t0 + at + len - 0.02); g.gain.linearRampToValueAtTime(0, t0 + at + len); o.connect(g).connect(audio.destination); o.start(t0 + at); o.stop(t0 + at + len + 0.02); } } catch (_e) {}
};

/* ---- what a code means ---- */
/* Sheets that only ask for a number or a choice give way to a scan; one with a form being filled does not. */
N.got = (code, from) => {
  code = U.latin(code).trim(); if (!code || D.gate?.open || !S.account) return false; UI.lastTouch = Date.now();
  const sh = UI.sheets[UI.sheets.length - 1]; if (sh) { if (sh.o.scan) { N.ding('ok'); sh.o.scan(code, sh); return true; } if (UI.$('form', sh.el)) { N.ding('bad'); return false; } UI.closeSheets(); }
  const pg = UI.top(), f = pg?.v.scan; const r = f ? f(code, pg, from) : N.sell(code);
  if (r === false) { N.ding('bad'); D.native.haptic('bad'); } else { N.ding('ok'); D.native.haptic('tick'); } return r !== false;
};
/* The usual meaning: put it in the basket, and show the basket. */
N.sell = (code) => {
  const ok = D.sale.scanned(code), pg = UI.top(); if (pg?.name !== 'sell') { if (!ok && !D.goods.all().length) return false; UI.acts.sell({}); }
  const now = UI.top(); if (now?.name === 'sell') { now.s.q = ''; if (ok) now.s.pane = 'cart'; } UI.now(); if (now?.name === 'sell' && ok && !UI.desk) { const sc = UI.$('.sc', now.el); if (sc) sc.scrollTop = 0; } if (!ok) { D.parts.unknownCode(code); return false; } return true;
};

/* ---- the camera: a live picture the phone lays over the space the page leaves for it ---- */
let shown = '', want = false;
const spot = () => { const sh = UI.sheets[UI.sheets.length - 1]; if (D.gate?.open || document.hidden || (sh ? !sh.camera : !N.on)) return null; const el = UI.$('#cam', sh ? sh.el : UI.top()?.el); if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 20 && r.height > 20 ? [r.left, r.top, r.width, r.height].map(Math.round) : null; };
/* Called whenever something may have moved or covered it. */
N.place = () => { if (want) return; want = true; requestAnimationFrame(() => { want = false; if (!has('scanShow')) return; const r = spot(), k = r ? r.join() : ''; if (k === shown) return; shown = k; try { if (r) A().scanShow(r[0], r[1], r[2], r[3]); else A().scanHide(); } catch (_e) {} }); };
N.start = async () => { if (!has('scanShow')) { const c = await D.native.scan(); if (c) N.got(c, 'photo'); return; } N.on = true; S.data.settings.camera = true; N.place(); };
N.stop = () => { N.on = false; S.data.settings.camera = false; N.torch = false; N.place(); };
/* The page that scans comes and goes; whoever used the camera last time finds it open again. */
N.enter = () => { if (S.data.settings.camera && has('scanShow')) N.on = true; setTimeout(N.place, UI.calm() ? 0 : 300); }; N.leave = () => { N.on = false; N.place(); };
/* One code for a form that asks for it, in a sheet of its own. */
N.once = () => new Promise((done) => { const h = UI.sheet({ title: 'وجّه الكاميرا على الباركود', tone: 'slate', scan: (code, x) => x.close(code), onClose: (v) => { done(typeof v === 'string' ? v : ''); }, render: () => '<div class="cam tall" id="cam" data-own="1"></div><p class="hint">قرّبه حتى يملأ عرض الصورة، ويُقرأ تلقائيًا.</p>' }); h.camera = true; setTimeout(N.place, UI.calm() ? 0 : 320); });
N.light = () => { N.torch = !N.torch; try { A().scanTorch?.(N.torch); } catch (_e) {} return N.torch; };
window.onScanCode = (code) => N.got(code, 'camera');
window.onScanState = (state, why) => { if (state === 'on') return; if (state === 'ready') { shown = ''; N.place(); return; } if (state === 'off') { shown = ''; return; } N.on = false; shown = ''; if (UI.sheets[UI.sheets.length - 1]?.camera) UI.sheets[UI.sheets.length - 1].close(); UI.now(); UI.toast(state === 'denied' ? 'اسمح للتطبيق باستخدام الكاميرا من إعدادات الهاتف، ثم جرّب من جديد.' : why || 'تعذر فتح الكاميرا.', { bad: true, long: true }); };
for (const e of ['resize', 'visibilitychange']) (e === 'resize' ? window : document).addEventListener(e, () => N.place());

/* ---- the hand scanner ----
   It types a whole code in a few hundredths of a second and then presses Enter. No person types like that, and that is how it is known.
   Keys are read by their place on the keyboard, so an Arabic layout changes nothing. */
const GAP = 48, SURE = 3; let buf = '', last = 0, box = null, before = '', passed = 0, wait = 0;
/* A key without a place, as some phones report it, is read by its letter or its number. */
const byName = (e) => { const k = e.keyCode, d = '٠١٢٣٤٥٦٧٨٩'.indexOf(e.key); return /^[!-~]$/.test(e.key) ? e.key : d >= 0 ? String(d) : k >= 48 && k <= 57 ? String(k - 48) : k >= 96 && k <= 105 ? String(k - 96) : null; };
const PLACE = { Minus: '-', Period: '.', NumpadDecimal: '.', Slash: '/', NumpadDivide: '/', Space: ' ', NumpadAdd: '+', NumpadSubtract: '-' };
function letter(e) { const c = e.code || ''; let m = /^(?:Digit|Numpad)(\d)$/.exec(c); if (m) return e.shiftKey && c[0] === 'D' ? null : m[1]; m = /^Key([A-Z])$/.exec(c); if (m) return e.shiftKey !== e.getModifierState?.('CapsLock') ? m[1] : m[1].toLowerCase(); return PLACE[c] || (c && c !== 'Unidentified' ? null : byName(e)); }
/* Quick fingers on the number keys are not a scanner after all: what was held back goes where it was meant to. */
const replay = (t) => { const sh = UI.sheets[UI.sheets.length - 1], h = sh ? [sh.o, sh] : [UI.top()?.v, UI.top()]; for (const c of t) if (/[\d.]/.test(c)) h[0]?.key?.(c, h[1]); };
const forget = () => { buf = ''; box = null; before = ''; passed = 0; clearTimeout(wait); wait = 0; };
const settle = () => { const rest = buf.slice(passed), el = box; forget(); if (!rest) return; if (!el || !el.isConnected) { replay(rest); return; } try { el.setRangeText(rest, el.selectionStart, el.selectionEnd, 'end'); } catch (_e) { el.value += rest; } el.dispatchEvent(new Event('input', { bubbles: true })); };
function finish() {
  const code = buf, el = box, was = before, n = passed; forget();
  /* The first two letters had already been typed somewhere before it was clear who was typing. */
  if (el && el.isConnected) { el.value = was; el.dispatchEvent(new Event('input', { bubbles: true })); } else if (n) { const h = UI.sheets.length ? [UI.sheets[UI.sheets.length - 1].o, UI.sheets[UI.sheets.length - 1]] : [UI.top()?.v, UI.top()]; for (let i = 0; i < n; i++) if (/\d/.test(code[i])) h[0]?.key?.('del', h[1]); }
  N.last = { code, at: performance.now() }; N.got(code, 'hand');
}
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.repeat || D.gate?.open) return; const now = e.timeStamp, gap = now - last;
  if (e.key === 'Enter' || e.key === 'Tab') {
    if (buf.length >= 4 && gap < GAP * 2) { e.preventDefault(); e.stopImmediatePropagation(); finish(); return; }
    /* A scanner whose Enter comes late: the code is already in, and Enter must not press whatever was touched last. */
    if (!buf && N.last && performance.now() - N.last.at < 700) { e.preventDefault(); e.stopImmediatePropagation(); return; } settle(); return;
  }
  if (e.key === 'Shift' || e.key === 'CapsLock') return; const ch = letter(e); if (ch === null) { settle(); return; }
  if (gap > GAP || !buf) {
    settle(); const a = document.activeElement; box = a && /^(input|textarea)$/.test(a.localName) ? a : null; before = box ? box.value : '';
  }
  /* The page may have moved the first letter into a box of its own accord; it is taken out of there again. */
  else if (!box) { const a = document.activeElement; if (a && /^(input|textarea)$/.test(a.localName)) { box = a; before = a.value.endsWith(buf) ? a.value.slice(0, -buf.length) : a.value; } }
  /* Letters alone are a word being typed, never a code: they are not held back at all. */
  buf += ch; last = now; if (buf.length < SURE || !/\d/.test(buf)) { passed++; return; }
  e.preventDefault(); e.stopImmediatePropagation(); clearTimeout(wait); wait = setTimeout(() => { if (buf.length >= 6) finish(); else settle(); }, GAP * 2 + 20);
}, true);
})();
