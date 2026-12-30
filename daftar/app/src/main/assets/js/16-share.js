/* Daftar 2.1 — the day book of a shared shop: what one device sells, takes in or takes out of the box is on the others in a moment.
   Rows go up once and never change, except to be called off or to get another note. How many are left is counted by the server alone, one
   sale after the other, so two devices that sell the same thing at once, even without internet, end with the right number. A server that has
   not been given these tables says so once; until then everything stays on this device and works as in a shop that is not shared. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, O = D.ops, J = D.journal, Y = D.sync, G = D.goods, q = encodeURIComponent;
const P = (D.share = {}); const cs = () => S.data.cloudSync || {};
const DAY = 864e5, FAR = 370, PAGE = 500, LOT = 80, LAP = 6e5, KINDS = ['sales', 'moves', 'cash'], TABLE = { sales: 'pos_sales', moves: 'pos_moves', cash: 'pos_cash' }, WHEN = { sales: 'sold_at', moves: 'moved_at', cash: 'moved_at' };
P.on = () => S.linked() && cs().pos === true;
/* 'solo' one device or not known yet, 'off' the server does not know these rows, 'on' shared. */
P.state = () => (!S.linked() || cs().pos === undefined ? 'solo' : cs().pos ? 'on' : 'off');

/* ---- what has not gone up yet: the days it lies in are remembered beside the day book ---- */
let st = null; const blank = () => ({ store: '', from: 0, days: [], cur: {} });
const load = () => st || (st = { ...blank(), ...(J.read('share') || {}) }), keep = () => J.keep('share', load());
P.reload = () => { st = null; waits = null; need = true; }; P.mark = () => { const s = load(); return s.store ? { store: s.store, from: s.from } : null; };
J.onWrite((keys) => { const s = load(), more = keys.filter((k) => !s.days.includes(k)); if (more.length) { s.days.push(...more); keep(); } waits = null; });
const open1 = (r) => !r.up || !!r.ch, going = new WeakSet(); P.sent = (r) => !!r.up || going.has(r);
let waits = null; P.pending = () => { if (!P.on()) return 0; if (waits === null) { waits = 0; for (const k of load().days) { const d = J.day(k); for (const x of KINDS) waits += d[x].filter(open1).length; } } return waits; };

/* ---- reading; a table that is no longer there turns sharing off instead of breaking the debts ---- */
class Gone extends Error {}
const missing = (m) => /find the table|relation .* does not exist/i.test(m), lost = (e) => { if (!(e instanceof Gone)) throw e; cs().pos = false; cs().posAt = Date.now(); Y.stream(); };
async function rows(path) { const r = await Y.call('GET', path); if (r.refused) throw new Gone(r.refused); return r.rows; }
async function every(path) { const out = []; for (let off = 0; ; off += 1000) { const a = await rows(path + '&limit=1000&offset=' + off); out.push(...a); if (a.length < 1000) return out; } }

/* ---- the first time in this shop ----
   What was sold before is sent as history and moves nothing on the server. The owner's device then says once how many of each product
   stand on the shelf now, where nobody has said it yet; a partner's device takes the numbers from there. */
async function begin(store) {
  const s = load(), other = !!s.store && s.store !== store, oldest = U.dayKey(new Date(Date.now() - 100 * DAY)), days = [], own = S.storeOwner();
  /* Asked before anything is changed here, because the connection may break. */
  const said = own ? new Set((await every('/rest/v1/pos_moves?select=product_id&store_id=eq.' + q(store) + '&kind=in.(open,in,count)&order=id.asc')).map((r) => r.product_id)) : null;
  for (const k of J.days()) {
    if (k < oldest) continue; const d = J.day(k); let ch = false, any = false;
    for (const x of KINDS) for (const r of d[x]) { any = true; if (!r.rid || (other && r.up)) { r.rid = U.uuid(); ch = true; } if (other && r.up) { delete r.up; delete r.ch; } if (other && r.void?.up) delete r.void.up; if (r.err) { delete r.err; delete r.retry; ch = true; } }
    if (ch) J.saveDay(k); if (any) days.push(k);
  }
  st = { store, from: J.next(), days, cur: {} }; waits = null;
  if (own) {
    const at = O.stampNow(), by = S.currentAccount()?.name || '';
    const open = G.all().filter((p) => p.track && !said.has(p.remoteId)).map((p) => ['moves', { id: U.uid('MOV'), rid: U.uuid(), at, by, p: p.id, q: J.left(p.id), k: 'open' }]); if (open.length && !J.add(open, true)) { st = null; throw new Error('SAVE'); }
    for (const p of S.data.products) if (!said.has(p.remoteId) && (p.track || U.num(p.cost) > 0 || p.cat || U.num(p.min) > 0)) O.mark(p);
  }
  keep();
}
/* Whether this server shares the day book. Asked again now and then where it does not. */
P.open = async (store, full) => {
  const c = cs(); if (c.pos === true && load().store === store && !full) return true; if (c.pos === false && !full && Date.now() - U.num(c.posAt) < 36e5) return false;
  const r = await Y.call('GET', '/rest/v1/pos_stock?select=product_id&limit=1&store_id=eq.' + q(store)), was = c.pos; c.pos = !r.refused; c.posAt = Date.now(); if (c.pos && !was) { c.curP = 0; need = true; Y.stream(); }
  if (c.pos && load().store !== store) await begin(store); return c.pos;
};

/* ---- up ---- */
const text = (v, n) => String(v || '').slice(0, n), remote = (id) => (id ? O.product(id)?.remoteId || '' : '');
/* A product that has not reached the server yet holds back what speaks of it. */
const known = (id) => !id || !O.product(id) || !!remote(id);
/* From before the shop was shared and called off since: it goes up as it was sold, then it is called off there, so that its goods come back. */
const later = (r) => !r.up && !!r.void && r.s <= load().from && U.num(r.void.s) > load().from;
const SHAPE = {
  sales: (s, store) => (s.items.every((i) => !i.t || known(i.id)) ? { id: s.rid, store_id: store, number: U.num(s.no), sold_at: s.at, currency: s.cur, amount: U.num(s.amount), note: text(s.note, 200), person: text(s.person, 200), customer_id: O.client(s.clientId)?.cloudId || null, items: s.items.map((i) => ({ p: remote(i.id) || null, n: text(i.name, 120), b: text(i.barcode, 60), u: U.num(i.price), c: i.cur, q: U.num(i.qty), ...(U.num(i.cost) > 0 ? { k: U.num(i.cost), kc: i.costCur || i.cur } : {}), ...(i.t ? { t: 1 } : {}) })), rate_usd_syp: U.num(s.rate?.syp) || null, rate_usd_try: U.num(s.rate?.try) || null, counted: s.s > load().from, recorded_by_name: text(s.by, 120), void_at: later(s) ? null : s.void?.at || null, void_by_name: later(s) ? '' : text(s.void?.by, 120) } : null),
  moves: (r, store) => (remote(r.p) ? { id: r.rid, store_id: store, product_id: remote(r.p), kind: r.k, quantity: U.num(r.q), counted: r.s > load().from, counted_to: r.to === undefined ? null : U.num(r.to), cost: U.num(r.cost) > 0 ? U.num(r.cost) : null, cost_currency: U.num(r.cost) > 0 ? r.cur : null, note: text(r.note, 200), ref: text(O.invoice(r.ref)?.remoteId || r.ref, 80), moved_at: r.at, recorded_by_name: text(r.by, 120) } : null),
  cash: (r, store) => ({ id: r.rid, store_id: store, kind: r.k, currency: r.cur, amount: U.num(r.amount), note: text(r.note, 200), ref: text(r.ref, 80), moved_at: r.at, recorded_by_name: text(r.by, 120), void_at: r.void?.at || null, void_by_name: text(r.void?.by, 120) })
};
const NAMES = { sales: (r) => 'بيع رقم ' + r.no, moves: (r) => 'حركة ' + (O.product(r.p)?.name || 'صنف'), cash: () => 'حركة صندوق' };
P.push = (store, few) => quiet(async () => { try { return await push(store, few || 6); } catch (e) { need = true; lost(e); } });
/* Newest days first, and only a few requests at a time: what waits behind them, a payment for one, never waits for months of history. */
async function push(store, room) {
  if (!P.on() || load().store !== store) return; const s = load(), a = { moves: [], sales: [], cash: [] }, seen = new Set(), changed = new Set(); let n = 0; rest = false;
  for (const k of s.days.slice().sort().reverse()) {
    if (n >= room * LOT) { rest = true; break; } seen.add(k); const d = J.day(k); let named = true;
    for (const kind of KINDS) for (const r of d[kind]) if (open1(r) && !Y.isHeld(r.id) && !(r.err && U.num(r.retry) > Date.now())) { if (!r.rid) { r.rid = U.uuid(); named = false; } a[kind].push({ k, r }); n++; }
    if (!named) J.saveDay(k); /* a name is on the disk before it is sent, or the same row could go up twice under two names */
  }
  const good = (x) => { const r = x.r; r.up = 1; delete r.err; delete r.retry; if (x.more) r.ch = J.next(); else if (r.ch === x.ch) delete r.ch; if (x.gone && r.void) r.void.up = 1; changed.add(x.k); };
  const send = async (kind, rows) => {
    const url = '/rest/v1/' + TABLE[kind] + '?on_conflict=id';
    for (let i = 0; i < rows.length; i += LOT) {
      const part = []; for (const x of rows.slice(i, i + LOT)) { const body = SHAPE[kind](x.r, store); if (body) part.push(Object.assign(x, { body, ch: x.r.ch, gone: !!body.void_at, more: later(x.r) })); }
      if (!part.length) continue; for (const x of part) going.add(x.r);
      const r = await Y.call('POST', url, part.length === 1 ? part[0].body : part.map((x) => x.body)); if (!r.refused) { part.forEach(good); continue; } if (missing(r.refused)) throw new Gone(r.refused);
      for (const x of part) { const one = part.length === 1 ? r : await Y.call('POST', url, x.body); if (!one.refused || /POS_IMMUTABLE/.test(one.refused)) good(x); else { refuse(kind, x.r, one.refused); changed.add(x.k); } }
    }
  };
  try { for (const kind of ['moves', 'sales', 'cash']) { await send(kind, a[kind]); const twice = a[kind].filter((x) => x.more); if (twice.length) await send(kind, twice); } }
  finally { for (const k of changed) J.saveDay(k); const n0 = s.days.length; s.days = s.days.filter((k) => !seen.has(k) || KINDS.some((x) => J.day(k)[x].some(open1))); waits = null; if (changed.size || s.days.length !== n0) keep(); }
}
function refuse(kind, r, msg) {
  /* Called off here, but only the owner may do that: the sale stands again, as it does on the server. */
  if (/VOID_NOT_AUTHORIZED/.test(msg) && r.void) { J.change(kind, r, (x) => { delete x.void; delete x.ch; }); Y.issue('لم يُلغَ ' + NAMES[kind](r) + ': الإلغاء متاح لصاحب المحل.'); return; }
  if (r.err !== msg) Y.issue('لم يُرفع ' + NAMES[kind](r) + ': ' + (/BAD_TIME/.test(msg) ? 'تاريخ الجهاز غير صحيح' : Y.why(msg)) + '. باقٍ على هذا الجهاز.'); r.err = msg; r.retry = Date.now() + 36e5;
}

/* ---- down ---- */
const ms = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; }, iso = (t) => q(new Date(t).toISOString());
let here = null, hereRev = ''; const local = () => { const r = S.data.products.length + ':' + G.rev; if (!here || hereRev !== r) { hereRev = r; here = new Map(S.data.products.filter((p) => p.remoteId).map((p) => [p.remoteId, p.id])); } return here; };
const things = (r) => { let a = r.items; if (typeof a === 'string') try { a = JSON.parse(a); } catch (_e) { a = null; } return Array.isArray(a) ? a : []; };
const gone = (r) => (r.void_at ? { void: { at: r.void_at, by: r.void_by_name || '', up: 1 } } : {}), opt = (k, v) => (v ? { [k]: v } : {});
const INTO = {
  sales: (r) => { const c = r.customer_id ? S.data.clients.find((x) => x.cloudId === r.customer_id) : null; return { id: r.id, rid: r.id, no: U.num(r.number), at: r.sold_at, by: r.recorded_by_name || '', cur: r.currency, amount: U.num(r.amount), note: r.note || '', person: r.person || '', ...opt('clientId', c?.id), items: things(r).map((i) => ({ id: local().get(i.p) || '', name: i.n || '', barcode: i.b || '', price: U.num(i.u), cur: i.c, qty: U.num(i.q), ...(U.num(i.k) > 0 ? { cost: U.num(i.k), costCur: i.kc } : {}), ...(i.t ? { t: 1 } : {}) })), rate: { syp: U.num(r.rate_usd_syp), try: U.num(r.rate_usd_try) }, ...gone(r) }; },
  moves: (r) => ({ id: r.id, rid: r.id, at: r.moved_at, by: r.recorded_by_name || '', p: local().get(r.product_id) || '', q: U.num(r.quantity), k: r.kind, ...opt('note', r.note), ...opt('ref', O.invoiceByRemote(r.ref)?.id || r.ref), ...(r.counted_to === null || r.counted_to === undefined ? {} : { to: U.num(r.counted_to) }), ...(U.num(r.cost) > 0 ? { cost: U.num(r.cost), cur: r.cost_currency } : {}) }),
  cash: (r) => ({ id: r.id, rid: r.id, at: r.moved_at, by: r.recorded_by_name || '', k: r.kind, cur: r.currency, amount: U.num(r.amount), note: r.note || '', ...opt('ref', r.ref), ...gone(r) })
};
/* How far what is still waiting here will move each product once it goes up. */
function waiting() {
  const m = new Map(), s = load(), add = (id, n) => { if (id && n) m.set(id, U.round2((m.get(id) || 0) + n)); };
  for (const k of s.days) {
    const d = J.day(k); for (const r of d.moves) if (!r.up && r.s > s.from && r.k !== 'open') add(r.p, r.q);
    for (const x of d.sales) { const way = x.up ? (x.void && !x.void.up ? 1 : 0) : x.s > s.from ? (x.void ? 0 : -1) : later(x) ? 1 : 0; if (way) for (const i of x.items) if (i.t) add(i.id, way * i.qty); }
  } return m;
}
/* The newest number of each product; an older one that arrives late is not taken. */
const stamps = new Map();
function takeStock(a) { const v = {}; let any = false; for (const r of a) { const id = local().get(r.product_id), t = ms(r.updated_at); if (!id || t < (stamps.get(id) || 0)) continue; stamps.set(id, t); v[id] = U.num(r.quantity); any = true; } return any && J.setLeft(v, waiting()); }
const breathe = () => new Promise((f) => setTimeout(f, 0));
/* Rows into their days, a few days at a time so that the screen never stands still. */
async function put(kind, a) {
  if (!a.length) return 0; const by = new Map(); for (const r of a) { const x = INTO[kind](r), k = U.dayKey(x.at); (by.get(k) || by.set(k, []).get(k)).push(x); }
  let n = 0; const days = [...by.values()]; for (let i = 0; i < days.length; i += 6) { if (i) await breathe(); n += J.merge(kind, days.slice(i, i + 6).flat()); } return n;
}
const goodsOf = (kind, a) => (kind === 'moves' ? a.map((r) => r.product_id) : kind === 'sales' ? a.flatMap((r) => things(r).map((i) => i.p)) : []);
/* What was written since last time. A device that has just joined gets the newest rows first, and the older ones page after page on the turns after it.
   The places it has read to are the server's own times, so a wrong clock here changes nothing. */
async function pull(store, full) {
  const c = load().cur, base = '&store_id=eq.' + q(store), got = {};
  for (const kind of KINDS) {
    const url = '/rest/v1/' + TABLE[kind] + '?select=*' + base, w = WHEN[kind];
    if (c[kind]) { got[kind] = await every(url + '&updated_at=gt.' + iso(c[kind] - LAP) + '&order=updated_at.asc,id.asc'); continue; }
    got[kind] = await rows(url + '&order=' + w + '.desc,id.desc&limit=' + PAGE); if (got[kind].length === PAGE) c['old_' + kind] = ms(got[kind][PAGE - 1][w]);
  }
  await Y.newGoods(KINDS.flatMap((k) => goodsOf(k, got[k])));
  const stock = await every('/rest/v1/pos_stock?select=product_id,quantity,updated_at' + base + (c.stock && !full ? '&updated_at=gt.' + iso(c.stock - LAP) : '') + '&order=updated_at.asc,product_id.asc');
  let n = 0; for (const kind of KINDS) { n += await put(kind, got[kind]); for (const r of got[kind]) c[kind] = Math.max(U.num(c[kind]), ms(r.updated_at)); }
  if (takeStock(stock)) n++; for (const r of stock) c.stock = Math.max(U.num(c.stock), ms(r.updated_at)); need = false; last = Date.now(); keep(); return n;
}
const behind = () => KINDS.some((k) => load().cur['old_' + k]);
async function older(store) {
  const c = load().cur; let n = 0;
  for (const kind of KINDS) {
    const at = c['old_' + kind], w = WHEN[kind]; if (!at) continue; const a = await rows('/rest/v1/' + TABLE[kind] + '?select=*&store_id=eq.' + q(store) + '&' + w + '=lte.' + iso(at) + '&order=' + w + '.desc,id.desc&limit=' + PAGE), end = a.length === PAGE ? ms(a[PAGE - 1][w]) : 0;
    await Y.newGoods(goodsOf(kind, a)); n += await put(kind, a); if (end > Date.now() - FAR * DAY) c['old_' + kind] = end < at ? end : at - 1; else delete c['old_' + kind];
  } keep(); return n;
}

/* ---- one turn ----
   Rows of this device go up. The others' come down at once through the live line, so the server is asked only when that line was cut, when an
   invoice came whose goods must come with it, and every few minutes to be sure. */
let need = true, last = 0, busy = 0, heard = [], rest = false;
/* News that comes while rows are on their way waits until it is known whether they arrived. */
async function quiet(f) { busy++; try { return await f(); } finally { if (!--busy) { const a = heard; heard = []; let n = 0; for (const x of a) if (take(...x)) n++; if (n) D.ui?.refresh?.(); } } }
P.pass = (store, o) => quiet(async () => {
  o = o || {}; if (!P.on() || load().store !== store) return; let n = 0;
  try {
    await P.push(store); if (need || o.full || o.deep || Date.now() - last > (Y.net.realtime ? 15e4 : 2e4)) n = await pull(store, !!o.full); if (behind()) n += await older(store);
  } catch (e) { need = true; lost(e); }
  if (n) D.ui?.refresh?.(); if (rest || behind() || heldFor()) P.soon(rest ? 900 : behind() ? 2500 : heldFor() + 100);
});
/* The live line was down for a while. */
P.missed = () => { need = true; };

/* ---- the moment something happens ---- */
let timer = 0, due = 0; const heldFor = () => { let t = 0; if (P.on()) for (const k of load().days.slice(-2)) for (const x of J.day(k).sales) if (!x.up) t = Math.max(t, Y.heldLeft(x.id)); return t; };
/* Soon after a sale: what can still be undone waits, and nothing competes with a finger on the screen. */
P.soon = (msec) => { if (!P.on()) return; waits = null; const at = Date.now() + (msec || 700); if (timer && due <= at) return; clearTimeout(timer); due = at; timer = setTimeout(fire, msec || 700); };
function fire(n) {
  timer = 0; if (document.hidden || !P.on()) return; if (n > 0 !== true) n = 0;
  if (n < 30 && Date.now() - (D.ui?.lastTouch || 0) < 450) { due = Date.now() + 300; timer = setTimeout(() => fire(n + 1), 300); return; } Y.turn((store) => P.pass(store));
}
function take(table, row) {
  if (table === 'pos_stock') return row.product_id && row.quantity !== undefined && row.quantity !== null ? takeStock([row]) : false;
  const kind = table === 'pos_sales' ? 'sales' : 'cash'; if (!row.id || !row[WHEN[kind]] || (kind === 'sales' && (!things(row).length || things(row).some((i) => i.p && !local().has(i.p))))) { need = true; P.soon(400); return false; }
  return J.merge(kind, [INTO[kind](row)]) > 0;
}
/* Another device wrote something, and the whole of it came with the news. */
P.heard = (table, row) => { if (!P.on()) return; if (busy) { heard.push([table, row]); return; } if (take(table, row)) D.ui?.refresh?.(); };
})();
