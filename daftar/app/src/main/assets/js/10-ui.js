/* Daftar 2.2 — interface engine: pages that stay alive, sheets you can pull down, messages with undo.
   Screens return HTML text; only the parts that differ are changed, so typing, scroll and focus are never lost. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, S = D.state, esc = U.esc;
const UI = (D.ui = { lastTouch: 0, fresh: new Map() });
const $ = (s, r) => (r || document).querySelector(s);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const tpl = document.createElement('template');

/* ---- small building blocks ---- */
const ic = (n, c) => '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 32 32" aria-hidden="true">' + (window.DaftarIcons[n] || '') + '</svg>';
/* The seven colours by their letter, and the one a small icon usually stands in at the head of a row. Red is kept for what takes away and for what is wrong. */
const INK = { r: 'red', b: 'blue', g: 'green', a: 'amber', v: 'violet', c: 'cyan', q: 'slate' };
const USUAL = {}; for (const [k, a] of Object.entries({ r: 'cashOut alert dn trash undo', b: 'ledger users user userPlus debt move link cloud refresh shield building clock', g: 'cash cashIn pay wallet chat headset sheet unlock send', a: 'goods box clip key truck tally tag bell cloudOff note pad pin', v: 'receipt cloudUp drive download upload', c: 'chart exchange laptop mobile up', q: 'home store sell bag settings history print sound search pencil lock finger file barcode' })) for (const n of a.split(' ')) USUAL[n] = k;
/* The picture of a section in its own full colours; where there is none, the plain icon. */
const pic = (n, c) => { const m = window.DaftarMarks[n]; return m ? '<svg class="pic' + (c ? ' ' + c : '') + '" viewBox="0 0 32 32" aria-hidden="true">' + m[1] + '</svg>' : ic(n, c); };
/* A place with nothing in it shows the thing that would be there, on a round of the shop's colour. */
const art = (n) => '<span class="art">' + ic(n) + '</span>';
/* The cover of a thing for sale, or of a section: its icon in white on a field of its colour. */
const cov = (n, tone, c) => '<span class="cov' + (tone ? ' k-' + tone : '') + (c ? ' ' + c : '') + '">' + ic(n) + '</span>';
const data = (d) => Object.entries(d || {}).map(([k, v]) => (v === undefined || v === null || v === false ? '' : ' data-' + k + '="' + esc(v) + '"')).join('');
/* An amount. In a column that has cents, whole amounts carry a dim ".00", so the units stand under each other. */
const amt = (cur, v, c, dot) => { const n = U.round2(v), a = U.fmt(Math.abs(n)) + (dot && Number.isInteger(n) ? '<s>.00</s>' : ''), sg = n < 0 ? '−' : ''; return '<bdi class="amt' + (c ? ' ' + c : '') + '" data-c="' + cur + '" dir="' + (cur === 'SYP' ? 'rtl"><span dir="ltr">' + sg + a + '</span> <i>ل.س</i>' : 'ltr">' + sg + '<i>' + U.CUR[cur].sym + '</i>' + a) + '</bdi>'; };
/* Every currency there is something of; with none at all, a zero. Those after the first are quieter. */
function pair(b, o) { o = o || {}; const show = U.CURS.filter((c) => b[c]); return (show.length ? show : [o.zero || 'SYP']).map((c, i) => amt(c, b[c] || 0, (o.cls || '') + (i && !o.sep ? ' second' : ''))).join(o.sep || ''); }
const btn = (label, act, o) => { o = o || {}; return '<button type="' + (o.submit ? 'submit' : 'button') + '" class="btn' + (o.cls ? ' ' + o.cls : '') + '"' + (act ? ' data-act="' + act + '"' : '') + data(o.d) + (o.form ? ' form="' + o.form + '"' : '') + (o.off ? ' disabled' : '') + (o.k ? ' data-k="' + o.k + '"' : '') + '>' + (o.ic ? ic(o.ic) : '') + '<span>' + label + '</span>' + (o.kbd ? '<kbd>' + o.kbd + '</kbd>' : '') + '</button>'; };
const ib = (icon, act, label, o) => { o = o || {}; return '<button type="button" class="sq' + (o.cls ? ' ' + o.cls : '') + '" data-act="' + act + '"' + data(o.d) + ' aria-label="' + esc(label) + '" data-hint="' + esc(label) + '"' + (o.off ? ' disabled' : '') + '>' + ic(icon) + (o.n ? '<em class="n">' + o.n + '</em>' : o.dot ? '<em></em>' : '') + '</button>'; };
/* The head of a row: a small icon, a letter or the sign of a currency, on a quiet tile. "tone" is the letter of an ink, with s for the small size;
   where none is given it is the usual one of that icon, marked "own", and a list of choices leaves it out. */
const ico = (name, tone) => { const w = String(tone || '').split(' ').filter(Boolean), t = w.find((x) => INK[x]), k = t || USUAL[name], known = window.DaftarIcons[name]; return '<span class="ico' + (k ? ' k-' + INK[k] : '') + (t ? '' : ' own') + (known ? '' : ' sym') + w.filter((x) => !INK[x]).map((x) => ' ' + x).join('') + '">' + (known ? ic(name) : esc(name)) + '</span>'; };
/* The first letter of a name, in a round. Letters that hang under the line would look low there, so each is moved by what was measured in the font. */
const DROP = { 'ب': -.23, 'ج': -.28, 'ح': -.28, 'خ': -.17, 'د': -.11, 'ر': -.24, 'ز': -.14, 'س': -.24, 'ش': -.06, 'ص': -.24, 'ض': -.13, 'ع': -.28, 'غ': -.17, 'ق': -.14, 'ل': -.14, 'م': -.28, 'ن': -.15, 'ه': -.11, 'و': -.24, 'ي': -.35, 'أ': .14, 'إ': -.17, 'آ': .09, 'ئ': -.24 };
const face = (name, c) => { const x = U.initials(name), y = DROP[x]; return '<span class="av' + (c ? ' ' + c : '') + '">' + (y ? '<i style="transform:translateY(' + y + 'em)">' + esc(x) + '</i>' : esc(x)) + '</span>'; };
/* At the head of a line that opens something: the thing in its own full colours, with nothing around it. */
const lead = (n) => '<span class="ico pl' + (USUAL[n] ? ' k-' + INK[USUAL[n]] : '') + (window.DaftarIcons[n] || window.DaftarMarks[n] ? '">' + pic(n) : ' sym">' + esc(n)) + '</span>';
/* One line per field, its name inside it. "pre" keeps the name in view at the start once a value is typed, "after" is a unit at the end. */
function fld(name, o) {
  o = o || {}; const id = o.id || 'f-' + name;
  return '<label class="fld' + (o.pre ? ' named' : '') + (o.srch ? ' srch' : '') + (o.cls ? ' ' + o.cls : '') + (o.bad ? ' bad' : '') + '" data-k="' + id + '">' + (o.ic ? ic(o.ic) : '') + (o.pre ? '<span class="pre">' + o.pre + '</span>' : '') +
    (o.area ? '<textarea' : '<input type="' + (o.type || 'text') + '"') + ' name="' + name + '" id="' + id + '" placeholder="' + esc(o.ph || '') + '" aria-label="' + esc(o.label || o.pre || o.ph || '') + '"' + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.dir ? ' dir="' + o.dir + '"' : '') +
    (o.max ? ' maxlength="' + o.max + '"' : '') + (o.on ? ' data-in="' + o.on + '"' : '') + (o.auto ? ' autocomplete="' + o.auto + '"' : ' autocomplete="off"') + (o.caps ? ' autocapitalize="characters"' : '') + (o.off ? ' disabled' : '') + ' spellcheck="false" enterkeyhint="' + (o.enter || 'done') + '"' + (o.area ? ' rows="' + (o.rows || 3) + '">' + esc(o.v) + '</textarea>' : ' value="' + esc(o.v) + '">') +
    (o.clear && o.v ? '<button type="button" class="sq mini" data-act="clear" data-for="' + id + '" aria-label="مسح">' + ic('x') + '</button>' : '') + (o.after ? '<span class="sfx">' + o.after + '</span>' : '') + (o.end || '') + (o.srch ? '<span class="go1">' + ic('search') + '</span>' : '') + '</label>';
}
const seg = (name, list, cur, o) => '<div class="seg' + (list.length === 4 && !(o && o.line) ? ' four' : '') + (o && o.cls ? ' ' + o.cls : '') + '"' + (o && o.k ? ' data-k="' + o.k + '"' : '') + ' role="radiogroup"' + (o && o.label ? ' aria-label="' + esc(o.label) + '"' : '') + '><i style="--of:' + list.length + ';--at:' + Math.max(0, list.findIndex((x) => x[0] === cur)) + '"' + (list.some((x) => x[0] === cur) ? '' : ' data-off="1"') + '></i>' + list.map(([k, t, off]) => '<button type="button" role="radio" aria-checked="' + (k === cur) + '" data-act="' + name + '" data-v="' + k + '"' + (off ? ' disabled' : '') + '>' + t + '</button>').join('') + '</div>';
const toggle = (act, on, title, sub, d, pic) => '<button type="button" class="tgl" role="switch" aria-checked="' + !!on + '" data-act="' + act + '"' + data(d) + '>' + (pic ? lead(pic) : '') + '<span><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i></i></button>';
const empty = (icon, title, text, action) => '<div class="empty">' + art(icon) + '<b>' + title + '</b>' + (text ? '<p>' + text + '</p>' : '') + (action || '') + '</div>';
const note = (kind, text, action, k) => '<div class="note' + (kind ? ' ' + kind : '') + '"' + (k ? ' data-k="' + esc(k) + '"' : '') + '>' + ic(kind === 'good' ? 'done' : kind ? 'alert' : 'info') + '<p>' + text + '</p>' + (action || '') + '</div>';
/* A row: an icon or a letter on the right, the words, and the money or a state at the far end. With "md" it is as the store lists its orders: the words,
   in the middle how it stands and when, and the money. */
function row(o) {
  const b = o.act ? 'button' : 'div';
  return '<' + b + (o.act ? ' type="button"' : '') + ' class="row' + (o.md ? ' mid' : o.lead ? '' : ' bare') + (o.cls ? ' ' + o.cls : '') + '"' + (o.act ? ' data-act="' + o.act + '"' : '') + data(o.d) + (o.k ? ' data-k="' + esc(o.k) + '"' : '') + '>' + (o.lead || '') + '<span class="tx"><b>' + o.t + '</b>' + (o.s ? '<small' + (/class="tag/.test(o.s) ? ' class="marks"' : '') + '>' + o.s + '</small>' : '') + '</span>' + (o.md ? '<span class="md">' + o.md + '</span>' : '') + (o.m ? '<span class="mn">' + o.m + '</span>' : o.end || '') + '</' + b + '>';
}
/* Rows inside one card, or each row a card of its own. */
const list = (rows, cls, k) => '<div class="card list' + (cls ? ' ' + cls : '') + '"' + (k ? ' data-k="' + k + '"' : '') + '>' + (Array.isArray(rows) ? rows.join('') : rows) + '</div>';
const strips = (rows, k) => '<div class="strips"' + (k ? ' data-k="' + k + '"' : '') + '>' + rows.join('') + '</div>';
const sec = (title, end) => '<div class="sec"><h2>' + title + '</h2>' + (end || '') + '</div>';
const skeleton = (n) => list(Array.from({ length: n || 6 }, (_x, i) => '<div class="row sk" data-k="sk' + i + '"><span class="ico"></span><span class="tx"><b></b><small></small></span></div>'));
Object.assign(UI, { ic, pic, art, cov, ico, lead, face, INK, data, amt, pair, btn, ib, fld, seg, toggle, empty, note, row, list, strips, sec, skeleton });

/* ---- patching ---- */
const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-k') : null);
function patch(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  const v = b.getAttribute('data-ver'); if (v && v === a.getAttribute('data-ver')) return;
  const oldValue = a.getAttribute('value'), wasChecked = a.hasAttribute('checked');
  for (const x of [...a.attributes]) if (!b.hasAttribute(x.name) && x.name !== 'style' && x.name !== 'data-busy' && x.name !== 'data-wait') a.removeAttribute(x.name);
  for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
  if (a.localName === 'input' || a.localName === 'textarea') {
    const nv = a.localName === 'input' ? b.getAttribute('value') || '' : b.textContent;
    if (a !== document.activeElement && a.type !== 'checkbox' && a.value !== nv && (oldValue !== nv || a.localName === 'textarea')) a.value = nv;
    if (a.type === 'checkbox' && wasChecked !== b.hasAttribute('checked')) a.checked = b.hasAttribute('checked');
    if (a.localName === 'textarea') return;
  }
  if (a.hasAttribute('data-own')) return;
  kids(a, b);
}
function kids(a, b) {
  const keyed = new Map(), want = new Set();
  for (let n = a.firstChild; n; n = n.nextSibling) { const k = keyOf(n); if (k) keyed.set(k, n); }
  for (let n = b.firstChild; n; n = n.nextSibling) { const k = keyOf(n); if (k) want.add(k); }
  let cur = a.firstChild;
  const drop = () => { while (cur && keyOf(cur) && !want.has(keyOf(cur))) { const x = cur.nextSibling; cur.remove(); cur = x; } };
  for (let n = b.firstChild; n;) {
    drop(); const next = n.nextSibling, k = keyOf(n); let hit = null;
    if (k) { const c = keyed.get(k); if (c && c.parentNode === a && c.localName === n.localName) hit = c; keyed.delete(k); }
    else { let c = cur; while (c && keyOf(c)) c = c.nextSibling; if (c && c.nodeType === n.nodeType && c.localName === n.localName) hit = c; }
    if (!hit) a.insertBefore(n, cur);
    else {
      /* The box being typed in never moves: the nodes in front of it move instead. */
      if (hit !== cur && hit.contains(document.activeElement)) while (cur !== hit) { const x = cur.nextSibling; a.appendChild(cur); cur = x; }
      if (hit === cur) cur = cur.nextSibling; else a.insertBefore(hit, cur);
      patch(hit, n);
    }
    n = next;
  }
  while (cur) { const x = cur.nextSibling; cur.remove(); cur = x; }
}
function draw(o, html) {
  if (o.html === html) return false; const first = o.html === undefined; o.html = html; tpl.innerHTML = html;
  if (first) o.el.replaceChildren(tpl.content); else kids(o.el, tpl.content); return true;
}

/* ---- pages ---- */
const views = {}, tabs = {}; let stack = [], tab = ''; UI.views = views;
UI.view = (name, v) => { views[name] = v; };
const top = () => stack[stack.length - 1] || tabs[tab] || null;
function makePage(name, p, main) {
  const v = views[name], el = document.createElement('section'); el.className = 'page k-' + (v.tone || 'violet') + (v.cls ? ' ' + v.cls : '') + (main ? ' tabpage' : ''); el.dataset.page = name;
  const pg = { name, p: p || {}, s: v.state ? v.state(p || {}) : {}, el, v, scroll: 0 }; $('#pages').append(el); return pg;
}
/* A sum that has changed moves a little, so that the eye finds it. */
const said = new WeakMap(), ticks = (root) => { const still = calm(); for (const x of root.querySelectorAll('.sumb,.ct .amt,.bn .amt,.boxes .amt,.kv,.back1 b')) { const t = x.textContent, was = said.get(x); said.set(x, t); if (was !== undefined && was !== t && !still) x.animate?.([{ transform: 'translateY(6px)', opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }); } };
function drawPage(pg) {
  if (!pg) return; pg.rev = S.rev; const wide = UI.desk && !!pg.v.wide; if (pg.wide !== wide) { pg.wide = wide; pg.html = undefined; pg.bound = false; pg.el.classList.toggle('wide', wide); }
  UI.col = UI.desk && !wide ? (pg.v.dialog ? 460 : Math.min(760, UI.w - (UI.rail ? 122 : 300))) : 0; let html = (wide ? pg.v.wide : pg.v.render)(pg.p, pg.s, pg); if (UI.desk && UI.hub) html = UI.hub(pg, html); draw(pg, html); UI.col = 0; if (!pg.bound) { pg.bound = true; watchScroll(pg); } pg.v.after?.(pg); D.chart?.grow(pg.el); ticks(pg.el);
}
/* Panels of the laptop view that scroll by themselves ask for more the same way: data-more names what to call on the page. */
document.addEventListener('scroll', (e) => { const el = e.target, k = el.dataset?.more, pg = k && top(); if (!pg || !pg.mores?.[k] || el.scrollTop + el.clientHeight < el.scrollHeight - 700) return; const f = pg.mores[k]; pg.mores[k] = null; f(); }, { capture: true, passive: true });
/* A thin line appears under the bar once the content moves beneath it; long lists load as they are reached. */
function watchScroll(pg) {
  const sc = $('.sc', pg.el); if (!sc) return;
  sc.addEventListener('scroll', () => { const y = sc.scrollTop; if (y > 6 !== pg.lifted) { pg.lifted = y > 6; pg.el.classList.toggle('lifted', pg.lifted); } const c = pg.v.foldAt || 0; if (c && y > c !== pg.folded) { pg.folded = y > c; pg.el.classList.toggle('folded', pg.folded); } if (pg.more && y + sc.clientHeight > sc.scrollHeight - 900) { const f = pg.more; pg.more = null; f(); } }, { passive: true });
}
function hide(pg) { if (!pg) return; const sc = $('.sc', pg.el); pg.scroll = sc ? sc.scrollTop : 0; pg.el.hidden = true; pg.v.leave?.(pg); }
function show(pg) { pg.el.hidden = false; if (pg.rev !== S.rev || pg.html === undefined) drawPage(pg); const sc = $('.sc', pg.el); if (sc && pg.scroll) sc.scrollTop = pg.scroll; pg.v.enter?.(pg); }
function motion(el, cls, done) { if (calm()) { done?.(); return; } el.classList.add(cls); const end = () => { el.classList.remove(cls); el.removeEventListener('animationend', end); clearTimeout(t); done?.(); }; const t = setTimeout(end, 420); el.addEventListener('animationend', end); }
function go(name, p, o) {
  if (UI.desk && !o?.stay && UI.route?.(name, p || {}, o)) return top();
  const from = top(), pg = makePage(name, p); blur(); if (views[name].quiet) hideToast(); if (o?.replace && stack.length) { const old = stack.pop(); old.el.remove(); }
  stack.push(pg); show(pg); UI.frame(); motion(pg.el, UI.desk ? 'fade' : 'push', () => { if (from && from !== top() && !(UI.desk && top()?.v.dialog)) hide(from); }); return pg;
}
function back(n) {
  if (!stack.length) { if (tab !== 'home' && !UI.desk) { setTab('home'); return true; } return false; }
  blur(); const old = stack.pop(); for (let i = 1; i < (n || 1) && stack.length; i++) stack.pop().el.remove();
  const to = top(); show(to); UI.frame(); old.el.classList.add('leaving'); if (UI.desk) old.el.remove(); else motion(old.el, 'pop', () => old.el.remove()); return true;
}
/* Goes back to an open page by name, or to the tab under the stack. */
function backTo(name) { let i = stack.length - 1; while (i >= 0 && stack[i].name !== name) i--; const n = stack.length - 1 - i; if (n > 0) back(n); }
function setTab(name, o) {
  const from = top(); if (from && from === tabs[name] && !stack.length) { if (o?.s) { Object.assign(from.s, o.s); drawPage(from); } if (o?.keep) return from; const sc = $('.sc', from.el); sc?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); return from; }
  blur(); for (const p of stack) if (p !== from) p.el.remove(); const pushed = stack.length > 0; stack = []; tab = name; if (!tabs[name]) tabs[name] = makePage(name, {}, true);
  const pg = tabs[name]; if (o?.s) { Object.assign(pg.s, o.s); pg.rev = -1; pg.scroll = 0; }
  pg.el.classList.add('over'); show(pg); if (o?.s) { const sc = $('.sc', pg.el); if (sc) sc.scrollTop = 0; } UI.frame();
  motion(pg.el, 'fade', () => { pg.el.classList.remove('over'); if (!from || from === pg) return; if (pushed) from.el.remove(); else if (from !== top()) hide(from); }); return pg;
}
function resetPages() { for (const p of [...stack, ...Object.values(tabs)]) p.el.remove(); stack = []; tab = ''; for (const k in tabs) delete tabs[k]; closeSheets(); }
const blur = () => { const a = document.activeElement; if (a && a !== document.body && !a.closest?.('#sheets')) a.blur(); };

/* ---- the bar at the foot: five sections under their pictures. Selling is the round key in the middle and opens over any of them. It stays on
   every page, but for those that have keys of their own there ---- */
const NAV = [['home', 'home', 'الرئيسية'], ['clients', 'users', 'العملاء'], ['sell', 'sell', 'بيع'], ['goods', 'goods', 'البضاعة'], ['cash', 'cash', 'الصندوق']];
UI.nav = () => {
  const n = $('#nav'), v = top()?.v, main = !!tab && !D.gate?.open && !UI.desk && !(stack.length && (v?.foot || v?.quiet)); if (!n) return;
  if (!n.firstChild) n.innerHTML = '<div>' + NAV.map(([k, i, t]) => '<button type="button"' + (k === 'sell' ? ' class="mid"' : '') + ' data-act="' + (k === 'sell' ? 'sell' : 'tab') + '" data-v="' + k + '"><i>' + (k === 'sell' ? ic(i) : pic(i)) + '</i><span>' + t + '</span></button>').join('') + '</div>';
  n.classList.toggle('away', !main); top()?.el.classList.toggle('tabpage', UI.desk ? !stack.length : main); const badge = UI.badges?.() || {};
  for (const b of n.querySelectorAll('button')) { const k = b.dataset.v, e = b.querySelector('em'), v = badge[k] || ''; if (k === tab && !stack.length) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); if (!v) e?.remove(); else if (e) { if (e.textContent !== v) e.textContent = v; } else b.insertAdjacentHTML('beforeend', '<em>' + v + '</em>'); }
  UI.side?.();
};
/* ---- the bar at the top: the menu, the rate, what waits for a look, and the shop. The same on every page; away from home it also goes back ---- */
UI.head = () => {
  const t = $('#top'); if (!t || UI.desk || !tab) return; /* the laptop view draws its own */ const n = UI.alerts?.().length || 0, c = S.hasRate('SYP') ? 'SYP' : S.hasRate('TRY') ? 'TRY' : '', name = S.data.shop.name || 'دفتر الديون';
  const html = '<button type="button" class="hb burger" data-act="drawer" aria-label="القائمة">' + ic('menu') + '</button><button type="button" class="hrate" data-act="menu-go" data-to="rates" aria-label="سعر الدولار">' + ic('exchange') + (c ? amt(c, S.rate(c)) : '<span>السعر</span>') + '</button><button type="button" class="hb" data-act="menu-go" data-to="alerts" aria-label="التنبيهات">' + ic('bell') + (n ? '<em>' + n + '</em>' : '') + '</button>' +
    '<button type="button" class="hshop" data-act="tab" data-v="home" aria-label="' + esc(name) + '"><b>' + esc(name) + '</b><img src="img/icon.webp" alt="" width="38" height="38"></button>' + (stack.length || tab !== 'home' ? '<button type="button" class="hb goback" data-act="back" aria-label="رجوع">' + ic('arrowL') + '</button>' : '');
  if (t.dataset.is === html) return; t.dataset.is = html; tpl.innerHTML = html; kids(t, tpl.content);
};
UI.isTab = (name) => UI.desk || NAV.some((x) => x[0] === name && name !== 'sell');
/* The colour a sheet opened from here takes. */
const toneNow = () => (D.gate?.open ? 'blue' : top()?.v.tone || 'blue');

/* ---- refresh: one redraw per frame, however many changes arrive ---- */
let queued = 0;
UI.refresh = () => { if (queued) return; queued = requestAnimationFrame(() => { queued = 0; redraw(); }); };
function redraw() { const g = D.gate, sh = sheets[sheets.length - 1]; if (sh) sh.update(); if (g?.open) { g.draw(); return; } if (tab) { drawPage(top()); UI.head(); } }
UI.now = () => { cancelAnimationFrame(queued); queued = 0; redraw(); };
/* The open page follows the book: whatever changed it, a page that still shows older numbers is drawn again in the next frame. */
let behind = 0;
UI.follow = () => { if (behind) return; behind = requestAnimationFrame(() => { behind = 0; const pg = top(); if (pg && !D.gate?.open && pg.rev !== S.rev) { drawPage(pg); UI.head(); } }); };

/* ---- sheets ---- */
const sheets = [];
/* What was pressed last. On the laptop a short list of choices opens beside it: under it where there is room, else above it, never past the edge. */
let pressed = null; UI.press = (x) => { pressed = { ...x, t: Date.now() }; };
function beside(box, p) {
  const st = $('#stage').getBoundingClientRect(), a = p.el ? p.el.getBoundingClientRect() : { left: p.x, right: p.x, top: p.y, bottom: p.y }, w = box.offsetWidth, h = box.offsetHeight, keep = (v, max) => Math.round(Math.max(10, Math.min(max, v)));
  box.style.left = keep(a.left + w + 10 <= st.width ? a.left : a.right - w, st.width - w - 10) + 'px'; box.style.top = keep(a.bottom + 6 + h <= st.height - 10 ? a.bottom + 6 : a.top - h - 6 >= 10 ? a.top - h - 6 : st.height - h - 10, st.height - h - 10) + 'px';
}
function sheet(o) {
  const at = o.menu && UI.desk && !small && pressed && Date.now() - pressed.t < 1200 && (!pressed.el || pressed.el.isConnected) ? pressed : null, from = document.activeElement?.matches?.('button:focus-visible') ? document.activeElement : null;
  blur(); hideToast(); unhint(); const wrap = document.createElement('div'); wrap.className = 'shw k-' + (o.tone || toneNow()) + (o.side ? ' side' : '') + (at ? ' menu' : ''); wrap.innerHTML = '<div class="dim" data-act="sheet-close"></div><section class="sh ' + (o.cls || '') + '" role="dialog" aria-modal="true" aria-label="' + String(o.label || o.title || '').replace(/<[^>]*>/g, '') + '" tabindex="-1"></section>'; $('#sheets').append(wrap);
  const box = wrap.lastChild, h = { s: o.state || {}, el: box, wrap, o, closed: false };
  h.update = () => { if (h.closed) return; const body = o.render(h.s, h); draw(h, '<header class="shh" data-k="h">' + (o.head ? o.head(h.s) : '<i class="grab"></i><div class="sht"><h2>' + (o.title || '') + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</h2>' + (o.ask ? '' : ib('x', 'sheet-close', 'إغلاق')) + '</div>') + (o.bar ? o.bar(h.s) : '') + '</header><div class="shb sc" data-k="b">' + body + '</div>' + (o.foot ? '<footer class="shf" data-k="f">' + o.foot(h.s) + '</footer>' : '')); box.classList.toggle('pads', !!$('.shb>.keys', box)); };
  h.close = (value) => { if (h.closed) return; h.closed = true; sheets.splice(sheets.indexOf(h), 1); wrap.classList.add('out'); UI.frame(); if (UI.desk && !sheets.length && !D.gate?.open) $('#app').inert = false; if (from?.isConnected && !sheets.length) from.focus({ preventScroll: true }); const end = () => wrap.remove(); if (calm()) end(); else setTimeout(end, 260); blurIn(wrap); o.onClose?.(value); h.done?.(value); if (!sheets.length && tab) drawPage(top()); };
  h.value = new Promise((r) => (h.done = r)); sheets.push(h); h.update(); if (at) beside(box, at); drag(h); UI.frame(); if (UI.desk) $('#app').inert = true; if (o.focus) $(o.focus, box)?.focus({ preventScroll: true }); else box.focus({ preventScroll: true }); return h;
}
const blurIn = (el) => { if (el.contains(document.activeElement)) document.activeElement.blur(); };
function closeSheets() { while (sheets.length) sheets[sheets.length - 1].close(); }
/* In every drag the lift says where the finger ended: a busy phone may not have reported its last steps.
   A drag is ours from its first move, by preventDefault: once the browser takes it for a scroll it reports the finger only
   now and then. The CSS way (touch-action: pan-y or none) is not used: after a flick it swallows the next tap. */
function drag(h) {
  const el = h.el; let y0 = 0, dy = 0, t0 = 0, on = false, ok = false; if (UI.desk) return; if (h.o.side) { dragSide(h); return; }
  el.addEventListener('touchstart', (e) => { if (e.touches.length > 1) return; const sc = e.target.closest('.sc'); ok = !e.target.closest('[data-nodrag]') && (!sc || sc.scrollTop <= 0); y0 = e.touches[0].clientY; t0 = e.timeStamp; dy = 0; on = false; }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (!ok) return; dy = e.touches[0].clientY - y0; if (!on) { if (dy < -4) { ok = false; return; } if (dy > 0 && e.cancelable) e.preventDefault(); if (dy < 9) return; on = true; el.style.transition = 'none'; blurIn(el); } if (e.cancelable) e.preventDefault(); el.style.transform = 'translateY(' + Math.max(0, dy - 9) + 'px)'; }, { passive: false });
  const end = (e) => { if (!on) return; on = false; el.style.transition = ''; if (e.type === 'touchend') dy = e.changedTouches[0].clientY - y0; const fast = dy > 40 && dy / Math.max(1, e.timeStamp - t0) > 0.55; if (e.type === 'touchend' && (dy > el.offsetHeight * 0.34 || fast)) { el.style.transform = 'translateY(100%)'; h.close(); } else el.style.transform = ''; };
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
}
/* The side menu follows the finger to the right and closes. */
function dragSide(h) {
  const el = h.el; let x0 = 0, y0 = 0, dx = 0, t0 = 0, on = false, ok = false;
  h.wrap.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = e.timeStamp; dx = 0; on = false; ok = true; }, { passive: true });
  h.wrap.addEventListener('touchmove', (e) => { if (!ok) return; dx = e.touches[0].clientX - x0; if (!on) { const v = Math.abs(e.touches[0].clientY - y0); if (v > 12) { ok = false; return; } if (dx > v && e.cancelable) e.preventDefault(); if (dx < 10) return; on = true; el.style.transition = 'none'; } if (e.cancelable) e.preventDefault(); el.style.transform = 'translateX(' + Math.max(0, dx - 10) + 'px)'; }, { passive: false });
  const end = (e) => { if (!on) return; on = false; el.style.transition = ''; if (e.type === 'touchend') dx = e.changedTouches[0].clientX - x0; if (e.type === 'touchend' && (dx > el.offsetWidth * 0.32 || (dx > 40 && dx / Math.max(1, e.timeStamp - t0) > 0.5))) { el.style.transform = 'translateX(100%)'; h.close(); } else el.style.transform = ''; };
  h.wrap.addEventListener('touchend', end); h.wrap.addEventListener('touchcancel', end);
}
/* On the main pages a finger drawn in from the right edge pulls the side menu with it. Phones that use the very edge
   for "back" take the first 24 to 40 points for themselves, so it answers from further in as well. */
(function pullMenu() {
  let x0 = 0, y0 = 0, t0 = 0, dx = 0, ok = false, h = null; const w = () => document.querySelector('#app').getBoundingClientRect().right;
  document.addEventListener('touchstart', (e) => { ok = e.touches.length === 1 && !UI.desk && !sheets.length && !stack.length && !!tab && !D.gate?.open && !!acts.drawer && e.touches[0].clientX > w() - 60 && !e.target.closest('[data-scrub]'); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = e.timeStamp; h = null; dx = 0; }, { passive: true });
  document.addEventListener('touchmove', (e) => { if (!ok) return; dx = x0 - e.touches[0].clientX; if (!h) { const v = Math.abs(e.touches[0].clientY - y0); if (v > 14) { ok = false; return; } if (dx > v && e.cancelable) e.preventDefault(); if (dx < 12) return; h = acts.drawer(); h.el.style.animation = 'none'; h.el.style.transition = 'none'; } else if (e.cancelable) e.preventDefault(); h.el.style.transform = 'translateX(' + Math.max(0, h.el.offsetWidth - dx) + 'px)'; }, { passive: false });
  const end = (e) => { if (!ok) return; ok = false; if (!h) return; const q = h; h = null; q.el.style.transition = ''; if (e.type === 'touchend') dx = x0 - e.changedTouches[0].clientX; if (e.type === 'touchend' && (dx > q.el.offsetWidth * 0.4 || dx / Math.max(1, e.timeStamp - t0) > 0.4)) requestAnimationFrame(() => { q.el.style.transform = ''; }); else { q.el.style.transform = 'translateX(100%)'; q.close(); } };
  document.addEventListener('touchend', end, { passive: true }); document.addEventListener('touchcancel', end, { passive: true });
})();
/* A question with one clear answer button. Resolves true only when it is pressed. */
const confirm = (o) => sheet({ title: o.title, ask: true, render: () => (o.text ? '<p class="say">' + o.text + '</p>' : '') + '<div class="two">' + btn(o.cancel || 'رجوع', 'sheet-close') + btn(o.ok, 'sheet-yes', { cls: o.bad ? 'bad' : o.cls || 'ink', ic: o.ic }) + '</div>' }).value.then((v) => v === true);
/* A list of choices, one under the other, or two abreast ("duo"). When one of them is in force it carries the mark. */
const choose = (o) => sheet({ title: o.title, sub: o.sub, menu: true, render: () => (o.top || '') + '<div class="opts' + (o.duo && !UI.desk ? ' duo' : '') + '">' + o.list.map((x) => '<button type="button" class="opt" data-act="sheet-pick" data-v="' + esc(x.v) + '"' + (x.v === o.cur ? ' aria-current="true"' : '') + '>' + (x.ic ? '<span class="ico t ' + (x.box || (x.tone === 'badt' ? 'r' : x.tone === 'go' ? 'g' : '')) + (window.DaftarIcons[x.ic] ? '">' + ic(x.ic) : ' sym">' + esc(x.ic)) + '</span>' : '') + '<span><b class="' + (x.tone || '') + '">' + x.t + '</b>' + (x.s ? '<small>' + x.s + '</small>' : '') + '</span>' + (o.cur !== undefined ? '<i class="ok">' + ic('check') + '</i>' : '') + '</button>').join('') + '</div>' }).value;

/* ---- the name of a button that has only a picture: beside it, for a mouse that rests there and for the keyboard ---- */
let hintT = null, hintEl = null; const unhint = () => { clearTimeout(hintT); if (hintEl) { hintEl.remove(); hintEl = null; } };
const hint = (el) => { unhint(); if (!el.isConnected || !el.dataset.hint || small) return; hintEl = document.createElement('div'); hintEl.className = 'hint1'; hintEl.setAttribute('role', 'tooltip'); hintEl.textContent = el.dataset.hint; $('#stage').append(hintEl); const a = el.getBoundingClientRect(), st = $('#stage').getBoundingClientRect(), w = hintEl.offsetWidth, h = hintEl.offsetHeight; hintEl.style.left = Math.max(8, Math.min(st.width - w - 8, a.left + a.width / 2 - w / 2)) + 'px'; hintEl.style.top = (a.bottom + h + 14 < st.height ? a.bottom + 7 : a.top - h - 7) + 'px'; };
document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const el = e.target.closest?.('[data-hint]'); unhint(); if (el) hintT = setTimeout(hint, 420, el); }, { passive: true });
document.addEventListener('focusin', (e) => { if (e.target.matches?.('[data-hint]:focus-visible')) hint(e.target); }); for (const n of ['pointerdown', 'wheel', 'keydown', 'focusout']) document.addEventListener(n, unhint, { capture: true, passive: true });

/* ---- toast ---- */
let toastTimer = null, toastRun = null;
function toast(text, o) {
  o = o || {}; const t = $('#toast'), ft = !sheets.length && !UI.desk && $('.foot', top()?.el); clearTimeout(toastTimer); toastRun = o.run || null; t.style.bottom = ft ? ft.offsetHeight + 12 + 'px' : top()?.v.quiet ? '20px' : '';
  t.innerHTML = '<div class="toast ' + (o.bad ? 'bad' : o.good ? 'good' : '') + '">' + (o.bad ? ic('alert') : o.good ? ic('done') : '') + '<p>' + esc(text) + '</p>' + (o.action ? '<button type="button" data-act="toast-run">' + esc(o.action) + '</button>' : '') + '</div>';
  if (o.bad) D.native?.haptic('bad'); toastTimer = setTimeout(hideToast, o.ms || (o.action ? 6200 : o.long ? 6500 : 3200));
}
function hideToast() { clearTimeout(toastTimer); const b = $('#toast .toast'); toastRun = null; if (!b) return; b.classList.add('out'); setTimeout(() => b.remove(), 220); }

/* ---- one listener for every tap, key and form ---- */
const acts = {}, inputs = {}, forms = {};
UI.on = (map) => Object.assign(acts, map); UI.input = (map) => Object.assign(inputs, map); UI.form = (map) => Object.assign(forms, map);
const live2 = () => { UI.lastTouch = Date.now(); };
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (el.localName === 'label' || el.localName === 'button') e.preventDefault();
  if (el.dataset.busy) return; pressed = { el, t: Date.now() }; if (el.matches('#nav button,.seg button,.tgl,.act,.qk')) D.native?.haptic('tick'); const fn = acts[el.dataset.act]; if (fn) { const n = sheets.length, r = fn(el.dataset, el, e); if (r && r.then && el.localName === 'button') busy(el, r, n); }
});
/* While a request runs its button shows it and ignores more taps. */
/* A button that is still working takes no second tap. It shows a ring if that lasts, unless what it waits for is an answer in a sheet. */
function busy(el, p, n) { const t = setTimeout(() => { if (sheets.length <= n) el.dataset.wait = '1'; }, 160), done = () => { clearTimeout(t); delete el.dataset.busy; delete el.dataset.wait; }; el.dataset.busy = '1'; p.then(done, (e) => { done(); throw e; }); }
document.addEventListener('input', (e) => { const n = e.target.dataset?.in; if (n && inputs[n]) inputs[n](e.target.value, e.target, e); });
document.addEventListener('submit', (e) => {
  e.preventDefault(); const f = e.target, fn = forms[f.dataset.form]; if (!fn || f.dataset.busy) return; const v = {}; for (const x of f.elements) if (x.name) v[x.name] = x.type === 'checkbox' ? x.checked : x.value;
  const n = sheets.length, r = fn(v, f), b = f.querySelector('[type=submit]'); if (r && r.then) { f.dataset.busy = '1'; if (b) busy(b, r, n); const done = () => { delete f.dataset.busy; }; r.then(done, (x) => { done(); throw x; }); }
});
/* Number keys answer on touch, not on release. */
document.addEventListener('pointerdown', (e) => { live2(); const k = e.target.closest?.('[data-key]'); if (!k || k.disabled) return; e.preventDefault(); D.native?.haptic('tick'); k.classList.add('hit'); setTimeout(() => k.classList.remove('hit'), 90); const [h, x] = keyHost(); h?.key?.(k.dataset.key, x); if (k.dataset.key === 'del') { clearTimeout(holdT); holdT = setTimeout(() => h?.key?.('clear', x), 480); } }, { passive: false });
let holdT = null; const keyHost = () => (sheets.length ? [sheets[sheets.length - 1].o, sheets[sheets.length - 1]] : D.gate?.open ? [D.gate, null] : [top()?.v, top()]);
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => clearTimeout(holdT), { passive: true });
/* A finger that slides on a key does not scroll the page under it. */
document.addEventListener('touchmove', (e) => { if (e.cancelable && e.target.closest?.('[data-key]')) e.preventDefault(); }, { passive: false });
document.addEventListener('keydown', (e) => {
  live2(); if (e.key === 'Escape') { UI.back(); return; } if (e.target.matches?.('input,textarea')) { if (e.key === 'Enter' && e.target.localName === 'input' && !e.target.form) e.target.blur(); return; }
  const map = { Backspace: 'del', '*': '×', '/': '÷', '-': '−', ',': '.' }, key = map[e.key] || e.key; if (!/^([0-9.+×÷−]|del|Enter)$/.test(key)) return;
  const [h, x] = keyHost(); if (h?.key && (key !== 'Enter' || e.target === document.body || e.target.classList?.contains('sh'))) h.key(key, x);
});
UI.on({
  back: () => UI.back(), tab: (d) => setTab(d.v), go: (d) => go(d.to, { ...d }), 'sheet-close': () => sheets[sheets.length - 1]?.close(), 'sheet-yes': () => sheets[sheets.length - 1]?.close(true), 'sheet-pick': (d) => sheets[sheets.length - 1]?.close(d.v),
  'toast-run': () => { const f = toastRun; hideToast(); f?.(); },
  clear: (d) => { const i = document.getElementById(d.for); if (!i) return; i.value = ''; i.focus(); i.dispatchEvent(new Event('input', { bubbles: true })); }
});
UI.back = () => { if (sheets.length) { sheets[sheets.length - 1].close(); return true; } if (D.gate?.open) return D.gate.back(); if (top()?.v.back?.(top())) return true; return back(); };
window.appBack = () => { live2(); return UI.back(); };

/* Nothing here scrolls sideways, so a sideways finger is kept from the browser: it would start an empty fling, and the tap after
   it would be lost. As soon as the finger goes up or down enough, the page scrolls as always. */
(function sideways() {
  let x0 = 0, y0 = 0, way = 0; const FREE = 2;
  document.addEventListener('touchstart', (e) => { way = e.touches.length === 1 && !UI.desk && !e.target.closest?.('input,textarea,.banr,.chips') ? 0 : FREE; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchmove', (e) => { if (way === FREE || !e.cancelable) return; if (!way) { const dx = Math.abs(e.touches[0].clientX - x0), dy = Math.abs(e.touches[0].clientY - y0); if (dx < 3 && dy < 3) return; if (dy > dx * 0.6) { way = FREE; return; } if (dx > 30) way = 1; } e.preventDefault(); }, { passive: false });
})();

/* ---- pull down to sync ---- */
(function pull() {
  let y0 = 0, on = false, ok = false, dy = 0, pg = null; const host = () => $('#pages'), mark = () => $('#pull');
  document.addEventListener('touchstart', (e) => { ok = false; if (UI.desk || sheets.length || D.gate?.open || !S.linked()) return; pg = top(); const sc = pg && $('.sc', pg.el); if (!pg?.v.pull || !sc || sc.scrollTop > 0 || !sc.contains(e.target) || !host().contains(e.target)) return; ok = true; on = false; dy = 0; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchmove', (e) => { if (!ok) return; dy = e.touches[0].clientY - y0; if (!on) { if (dy < 0) { ok = false; return; } if (dy > 0 && e.cancelable) e.preventDefault(); if (dy < 14) return; on = true; } else if (e.cancelable) e.preventDefault(); const k = Math.min(1, dy / 130); mark().style.transform = 'translate(-50%,' + (k * 74 - 52) + 'px) rotate(' + k * 270 + 'deg)'; mark().style.opacity = k; }, { passive: false });
  const end = (e) => { if (!ok || !on) return; ok = on = false; const m = mark(); if (e.type === 'touchend') dy = e.changedTouches[0].clientY - y0; if (dy > 105 && e.type === 'touchend') { D.native?.haptic('tick'); m.classList.add('spin'); D.sync.run({}).then((r) => { m.classList.remove('spin'); m.style.opacity = 0; m.style.transform = ''; toast(r ? 'كل شيء مزامن' : D.sync.statusView().title, r ? { good: true } : {}); }); } else { m.style.opacity = 0; m.style.transform = ''; } };
  document.addEventListener('touchend', end, { passive: true }); document.addEventListener('touchcancel', end, { passive: true });
})();

/* ---- around the pages: bottom navigation, the phone's own bars, and the room left for content ---- */
UI.frame = () => { UI.nav(); UI.head(); D.scan?.place(); const pull = $('#pull'); if (pull && !pull.firstChild) pull.innerHTML = ic('refresh'); };
/* ---- the stage: the phone view, or the laptop view ----
   A wide window opens in the laptop view by itself; under ROOM the sections stand in a narrow strip, and on a tablet held upright an open record slides over its list. Either view can be asked for anywhere. On a phone, however it is held, the long side
   of the screen becomes a laptop's width and everything is drawn a little smaller; an app that can turn its own screen turns it, a web page turns the picture. */
const WIDE = 1000, TABLET = 720, ROOM = 1180, phone = () => Math.min(window.screen?.width || TABLET, window.screen?.height || TABLET) < 560; UI.desk = false; UI.flat = false; UI.pc = S.native()?.kind?.() === 'windows'; UI.w = window.innerWidth; UI.h = window.innerHeight; UI.col = 0;
let above = 0, below = 0, small = false, base = 0;
/* On a phone the keyboard covers half of the laptop view. The view keeps its size then, and moves up until the box being written in is seen. */
const lift = () => { const st = $('#stage'), was = parseFloat(st.style.top) || 0, b = document.activeElement.getBoundingClientRect().bottom - was; st.style.top = Math.min(base, Math.round(window.innerHeight - 14 - b)) + 'px'; };
UI.stage = () => {
  const r = document.documentElement, W = window.innerWidth, H = window.innerHeight, want = UI.pc ? null : S.data.settings?.desk, on = want === undefined || want === null ? !phone() && (W >= WIDE || (W >= TABLET && (H >= 560 || UI.desk))) : !!want, st = $('#stage'); if (!st) return;
  /* The laptop view stands between the phone's bars, not under them. */
  let w = W, h = on ? H - above - below : H, t = '';
  if (on && (W < TABLET || phone())) { const turn = H > W && !S.native()?.wide, long = turn ? H : W, k = Math.max(.5, Math.min(1, long / ROOM, (turn ? W : h) / 500)); /* and never lower than a page can use */ w = Math.round(long / k); h = Math.round((turn ? W : h) / k); t = turn ? 'translate(' + W + 'px,0) rotate(90deg) scale(' + k + ')' : k < 1 ? 'scale(' + k + ')' : ''; }
  base = on && !/rotate/.test(t) ? above : 0; st.style.cssText = t || (on && above + below) ? 'inset:auto;left:0;top:' + base + 'px;width:' + w + 'px;height:' + h + 'px;' + (t ? 'transform-origin:0 0;transform:' + t : '') : ''; UI.w = w; UI.h = h; small = !!t; UI.rail = on && w < ROOM; UI.xs = on && w < WIDE; r.classList.toggle('d-r', UI.rail); r.classList.toggle('d-xs', UI.xs); r.classList.toggle('d-s', on && w < 1320); r.classList.toggle('d-l', on && w >= 1700); r.classList.toggle('d-low', on && h < 720); UI.flat = on && h < 600; r.classList.toggle('d-flat', UI.flat);
  if (on !== UI.desk) { UI.desk = on; r.classList.toggle('desk', on); closeSheets(); UI.moved?.(on); }
  r.style.setProperty('--sat', (on ? 0 : above) + 'px'); r.style.setProperty('--sab', (on ? 0 : below) + 'px'); r.style.setProperty('--wh', h + 'px');
};
/* The app draws behind the status bar and the phone's navigation; the phone tells how much they cover. */
UI.fit = (top, bottom) => {
  const r = document.documentElement; if (typeof top === 'number') { above = top; below = bottom; }
  const typing = /^(input|textarea)$/.test(document.activeElement?.localName || ''); if (typing && UI.desk && small) { lift(); return; }
  if (typing && !UI.desk) { r.style.setProperty('--sat', above + 'px'); r.style.setProperty('--sab', below + 'px'); return; } /* the keyboard is up; keep the layout as it is */
  UI.stage(); const h = UI.h - above - below; r.classList.toggle('h-short', !UI.desk && h <= 660); r.classList.toggle('h-mid', !UI.desk && h <= 740); r.classList.toggle('h-tall', !UI.desk && h >= 800);
};
/* How much the phone enlarges text (100% to 115%); columns of numbers are measured with it. */
UI.zoom = 1; UI.measure = () => { const x = document.createElement('div'); x.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;line-height:1'; x.textContent = '0'; document.body.append(x); UI.zoom = Math.max(1, x.offsetHeight / 100 || 1); x.remove(); document.documentElement.style.setProperty('--zoom', UI.zoom); };
UI.measure();
window.onInsets = (top, bottom) => UI.fit(Number(top) || 0, Number(bottom) || 0);
/* From one view to the other. The page that is open stays open; what was on top of it is put away. */
UI.view2 = (on) => { S.data.settings.desk = on; S.touch(); try { S.native()?.wide?.(on); } catch (_e) {} UI.stage(); UI.fit(); };
UI.moved = (on) => { const name = tab; if (!name) return; for (const p of stack) p.el.remove(); stack = []; for (const k in tabs) { tabs[k].el.remove(); delete tabs[k]; } tab = ''; setTab(on || NAV.some((x) => x[0] === name && name !== 'sell') ? name : 'home'); };
window.addEventListener('resize', () => UI.fit());
/* ---- the look: dark, as the store opens, or light; and the colour of the shop, on the bars and the keys. The page keeps it for its next
   opening, so that the first thing seen is already right; the phone turns the icons of its own bar with it ---- */
UI.BRANDS = { blue: '#2F5BC7', indigo: '#4F46E5', teal: '#0B7285', green: '#0B7A4B', violet: '#7C3AED', red: '#C8293E' };
UI.look = () => {
  const s = S.data.settings || {}, r = document.documentElement, b = UI.BRANDS[s.brand] ? s.brand : 'blue', light = s.look === 'light';
  r.classList.toggle('light', light); if (b === 'blue') r.removeAttribute('data-brand'); else r.dataset.brand = b; $('meta[name=theme-color]')?.setAttribute('content', UI.BRANDS[b]);
  try { localStorage.setItem('daftar-look', (light ? 'light' : 'dark') + ' ' + b); } catch (_e) {} try { S.native()?.bars?.(light); S.native()?.tint?.(UI.BRANDS[b], light); } catch (_e) {}
};
UI.start = () => { UI.look(); if (S.data.settings?.desk) try { S.native()?.wide?.(true); } catch (_e) {} let i = null; try { i = JSON.parse(window.Android?.insets?.() || 'null'); } catch (_e) {} if (i) window.onInsets(i.top, i.bottom); else UI.fit(); };

/* A row that was just written is marked for a moment, so the eye finds it. */
UI.glow = (id) => { UI.fresh.set(id, Date.now()); UI.newest = id; if (UI.fresh.size > 40) UI.fresh.delete(UI.fresh.keys().next().value); };
UI.isFresh = (id) => Date.now() - (UI.fresh.get(id) || 0) < 2600;
/* On an invoice only the line written last is marked, or the whole paper would be green after three quick scans. */
UI.isNewest = (id) => UI.newest === id && UI.isFresh(id);
Object.assign(UI, { $, paint: draw, motion, go, back2: back, backTo, tab: setTab, top, stack: () => stack, tabName: () => tab, sheet, sheets, confirm, choose, toast, hideToast, redrawPage: () => drawPage(top()), resetPages, closeSheets, acts, calm });
})();
