/* Daftar 2.1 — the shop's day book: what was sold for cash, goods in and out, and money put in or taken from the box.
   The debt book stays one file. A shop adds hundreds of sales a day, so each day here is a small file of its own: writing the
   next sale costs the same on the first day and in the third year, and a sale is on the disk before the screen says so. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state;
const J = (D.journal = { rev: 0 });
const A = () => S.native() || {}, has = (k) => typeof A()[k] === 'function';

/* ---- small named files, sealed by the phone or the computer like the book itself ---- */
const LS = 'daftar-block-', mem = new Map();
const store = {
  save(name, text) { if (has('blockSave')) { try { return !!A().blockSave(name, text); } catch (_e) { return false; } } try { localStorage.setItem(LS + name, text); } catch (_e) { mem.set(name, text); } return true; },
  load(name) { if (has('blockLoad')) { try { return A().blockLoad(name) || ''; } catch (_e) { return ''; } } if (mem.has(name)) return mem.get(name); try { return localStorage.getItem(LS + name) || ''; } catch (_e) { return ''; } },
  list() { if (has('blockList')) { try { return JSON.parse(A().blockList() || '[]'); } catch (_e) { return []; } } const out = [...mem.keys()]; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(LS)) out.push(k.slice(LS.length)); } } catch (_e) {} return out; },
  clear() { if (has('blockClear')) { try { return !!A().blockClear(); } catch (_e) { return false; } } for (const n of store.list()) { mem.delete(n); try { localStorage.removeItem(LS + n); } catch (_e) {} } return true; }
};
const read = (name) => { const t = store.load(name); if (!t) return null; try { return JSON.parse(t); } catch (_e) { return null; } };
J.keep = (name, v) => store.save(name, JSON.stringify(v)); J.read = read;

/* ---- days ---- */
const KINDS = ['sales', 'moves', 'cash'], days = new Map(); let names = null, seq = 0, ready = false;
const blank = () => ({ sales: [], moves: [], cash: [] });
const DAY = /^day-(\d{4}-\d\d-\d\d)$/;
/* The days something is written in, oldest first. */
J.days = () => { if (!names) names = new Set(store.list().map((n) => DAY.exec(n)?.[1]).filter(Boolean)); return [...names].sort(); };
J.day = (k) => {
  let d = days.get(k); if (d) return d; J.days();
  d = names.has(k) ? read('day-' + k) : null; d = d && typeof d === 'object' ? { ...blank(), ...d } : blank(); for (const x of KINDS) { if (!Array.isArray(d[x])) d[x] = []; for (const r of d[x]) { if (r.s > seq) seq = r.s; if (r.void?.s > seq) seq = r.void.s; } }
  days.set(k, d); return d;
};
const touched = () => { J.rev++; S.rev++; for (const f of watchers) f(); };
const watchers = []; J.onChange = (f) => watchers.push(f);
/* Told which days were written by this device, for whoever carries them to the others. */
const writers = []; J.onWrite = (f) => writers.push(f); const wrote = (keys) => { for (const f of writers) f([...keys]); };
const save = (k) => { folded.delete(k); edits.set(k, (edits.get(k) || 0) + 1); const ok = store.save('day-' + k, JSON.stringify(J.day(k))); if (ok) { J.days(); names.add(k); } return ok; };
/* Adds rows, each to its own day: [kind, row]. All of them are on the disk when this answers true, and none is kept when it answers false.
   still: rows that only say what already stands on the shelf. */
J.add = (rows, still) => {
  const hit = new Set(); for (const [kind, r] of rows) { const k = U.dayKey(r.at); J.day(k); if (!r.s) r.s = ++seq; J.day(k)[kind].push(r); hit.add(k); }
  const drop = () => { for (const [kind, r] of rows) { const a = J.day(U.dayKey(r.at))[kind], i = a.indexOf(r); if (i >= 0) a.splice(i, 1); } };
  for (const k of hit) if (!save(k)) { drop(); for (const q of hit) if (q !== k) save(q); return false; }
  if (still) J.settle(); else { for (const [kind, r] of rows) weigh(kind, r, 1); early(hit); } wrote(hit); touched(); return true;
};
/* Rows from the other devices of the shop. The shelf does not move by them: the server has counted them, and says how many are left. */
J.merge = (kind, rows) => {
  const hit = new Set(), cold = new Set(), old = U.dayKey(new Date(Date.now() - 62 * 864e5));
  for (const r of rows) {
    const k = U.dayKey(r.at); if (k < old && !days.has(k)) cold.add(k); const a = J.day(k)[kind], was = a.find((x) => x.rid === r.rid);
    if (!was) { a.push({ ...r, s: ++seq, up: 1, ...(r.void ? { void: { ...r.void, s: seq } } : {}) }); hit.add(k); continue; }
    let ch = false; if (r.void && !was.void) { was.void = { ...r.void, s: ++seq }; ch = true; } else if (r.void && !was.void.up) { was.void.up = 1; ch = true; } if (was.ch && !was.void === !r.void && (was.note || '') === (r.note || '')) { delete was.ch; ch = true; } if (!was.ch && r.note !== undefined && was.note !== r.note) { was.note = r.note; ch = true; } if (!was.up) { was.up = 1; ch = true; } if (ch) hit.add(k);
  }
  for (const k of hit) save(k); for (const k of cold) days.delete(k); /* an old day nobody has open does not stay in memory */
  if (hit.size) { tidySoon(); touched(); } return hit.size;
};
/* A row in a day older than the base would be missed when the program opens: the base is written again with it counted. */
const early = (keys) => { for (const k of keys) if (k < base.day) { J.settle(); return; } };
/* Changes rows that are already written. f gets the row and may alter it. */
J.change = (kind, row, f) => { const k = U.dayKey(row.at), was = JSON.stringify(row); weigh(kind, row, -1); f(row); if (!save(k)) { for (const x in row) delete row[x]; Object.assign(row, JSON.parse(was)); weigh(kind, row, 1); return false; } weigh(kind, row, 1); early([k]); wrote([k]); touched(); return true; };
J.remove = (kind, row) => { const k = U.dayKey(row.at), a = J.day(k)[kind], i = a.indexOf(row); if (i < 0) return true; a.splice(i, 1); if (!save(k)) { a.splice(i, 0, row); return false; } weigh(kind, row, -1); if (k < base.day || row.s <= base.seq) J.settle(); touched(); return true; };
J.next = () => ++seq;
/* How many days have been read so far. */
J.known = () => days.size;
/* Rows between two days, both counted, newest day last. */
J.span = (from, to) => J.days().filter((k) => k >= from && k <= to).map((k) => [k, J.day(k)]);
/* Many days at once are read a few at a time, so that the screen never stands still. True when all of them are here. */
let reading = false;
J.near = (from, to) => {
  const a = J.days().filter((k) => k >= from && k <= to && !days.has(k)); if (a.length < 25) return true;
  if (!reading) { reading = true; (function more() { for (const k of a.splice(-12)) J.day(k); if (a.length) setTimeout(more, 6); else { reading = false; touched(); } })(); } return false;
};
J.find = (kind, id) => { for (const d of days.values()) { const r = d[kind].find((x) => x.id === id); if (r) return r; } for (const k of J.days().reverse()) { if (days.has(k)) continue; const r = J.day(k)[kind].find((x) => x.id === id); if (r) return r; } return null; };
J.saveDay = save; J.changed = touched;

/* ---- how much is on the shelf ----
   Every row says by how much it moved a product, so two devices can sell the same thing at once and both counts stay right.
   A base of all quantities is written now and then; what was written after it is added on top when the program opens. */
let shelf = new Map(), base = { seq: 0, day: '', q: {} };
const bump = (id, n) => { if (id && n) shelf.set(id, U.round2((shelf.get(id) || 0) + n)); };
function weigh(kind, r, way) { if (kind === 'moves') bump(r.p, way * r.q); else if (kind === 'sales' && !r.void) for (const i of r.items) if (i.t) bump(i.id, -way * i.qty); }
function count() {
  shelf = new Map(Object.entries(base.q || {}).map(([k, v]) => [k, U.num(v)])); const from = base.day || '';
  for (const [, d] of J.span(from, '9999')) {
    for (const r of d.moves) if (r.s > base.seq) bump(r.p, r.q);
    for (const r of d.sales) { const now = r.s > base.seq, gone = r.void && r.void.s > base.seq; for (const i of r.items) if (i.t) { if (now) bump(i.id, -i.qty); if (r.void ? (now || gone) : false) bump(i.id, i.qty); } }
  }
}
J.left = (id) => shelf.get(id) || 0;
/* Quantities another place is sure of (the shared shop's server), and what this device has not sent there yet, on top. */
J.setLeft = (q, waiting) => { let ch = false; for (const [id, n] of Object.entries(q)) { const v = U.round2(n + (waiting?.get(id) || 0)); if ((shelf.get(id) || 0) !== v) { shelf.set(id, v); ch = true; } } if (ch) { tidySoon(); touched(); } return ch; };
/* News from the other devices comes many at a time: the base is written once for all of them. Until then the old base with the rows after it is still true. */
let tidy = 0; const tidySoon = () => { if (!tidy) tidy = setTimeout(() => J.settle(), 2500); }; J.flush = () => { if (tidy) J.settle(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) J.flush(); });
J.settle = () => { clearTimeout(tidy); tidy = 0; const q = {}; for (const [k, v] of shelf) if (v) q[k] = v; base = { seq, day: U.today(), q }; return store.save('stock', JSON.stringify(base)); };

/* ---- opening ---- */
J.boot = () => {
  names = null; days.clear(); folded.clear(); seq = 0; base = read('stock') || { seq: 0, day: '', q: {} }; seq = U.num(base.seq);
  const all = J.days(); for (const k of all.slice(-3)) J.day(k); count(); ready = true; J.rev++; D.share?.reload();
  if (!base.day || U.daysBetween(base.day, new Date()) > 1) J.settle();
  /* The last weeks are read while nobody waits for them: the figures and the most sold goods come from there. */
  const rest = all.slice(-46, -3).reverse(); (function more() { const k = rest.shift(); if (!k) { if (all.length > 3) touched(); return; } J.day(k); setTimeout(more, 4); })();
};
J.ready = () => ready;

/* ---- the whole of it, for a backup and back ----
   A day that is over hardly ever changes, so it is folded small once and kept: a copy of many months is ready at any moment, and light to send. */
const folded = new Map(), edits = new Map(), small = typeof CompressionStream === 'function';
const through = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
const fold = async (text) => { const u = await through(new TextEncoder().encode(text), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return 'z:' + btoa(s); };
const unfold = async (z) => new TextDecoder().decode(await through(Uint8Array.from(atob(z.slice(2)), (c) => c.charCodeAt(0)), new DecompressionStream('gzip')));
J.fold = async (from) => {
  if (!small) return; for (const k of J.days()) {
    if (k < from || k >= U.today() || folded.has(k)) continue; const cold = !days.has(k), d = J.day(k), n = edits.get(k), text = JSON.stringify(d), sales = d.sales.length; if (cold) days.delete(k);
    const z = await fold(text); if (edits.get(k) === n) folded.set(k, { z, n: sales });
  }
};
J.export = (from) => {
  const o = { v: 1, sales: 0, stock: { ...base, q: Object.fromEntries(shelf), seq, day: U.today() }, share: D.share?.mark() || null, days: {} };
  for (const k of J.days()) { if (k < (from || '')) continue; const f = folded.get(k), d = f ? null : J.day(k); if (f) { o.days[k] = f.z; o.sales += f.n; } else if (KINDS.some((x) => d[x].length)) { o.days[k] = d; o.sales += d.sales.length; } } return o;
};
/* Puts a copy in place of what is here. Answers a function that brings the old one back, or null when nothing was changed. */
J.import = async (o) => {
  if (!o || o.v !== 1 || !o.days || typeof o.days !== 'object') return null; const put = [], wait = [];
  try { for (const [k, d] of Object.entries(o.days)) if (/^\d{4}-\d\d-\d\d$/.test(k)) { const v = typeof d === 'string' ? JSON.parse(await unfold(d)) : d; put.push(['day-' + k, JSON.stringify({ ...blank(), ...v })]); if (KINDS.some((x) => (v[x] || []).some((r) => !r.up || r.ch))) wait.push(k); } } catch (_e) { return null; }
  put.push(['stock', JSON.stringify(o.stock || { seq: 0, day: '', q: {} })]); if (o.share?.store) put.push(['share', JSON.stringify({ store: o.share.store, from: U.num(o.share.from), days: wait, cur: {} })]);
  clearTimeout(tidy); tidy = 0; const was = store.list().map((n) => [n, store.load(n)]), write = (a) => store.clear() && a.every(([n, v]) => store.save(n, v)), back = () => { const ok = write(was); J.boot(); return ok; };
  if (!write(put)) { back(); return null; } J.boot(); return back;
};
J.reset = () => { clearTimeout(tidy); tidy = 0; const ok = store.clear(); J.boot(); return ok; };
})();
