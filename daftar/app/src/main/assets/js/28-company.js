/* Daftar 2.0 — the company's own panel: activation codes, devices and support copies. Only the owner code opens it. */
(function () {
'use strict';
const D = window.Daftar, U = D.util, UI = D.ui, P = D.parts, SV = D.service, N = D.native, esc = U.esc;
const { ico, ib, btn, fld, list, note } = UI;
const topSheet = () => UI.sheets[UI.sheets.length - 1];
const st = (l) => (!l.active ? ['موقوف', 'badt', 'bad'] : l.expires_at && Date.parse(l.expires_at) < Date.now() ? ['منتهي', 'waitt', 'wait'] : l.activated_at ? ['مستخدم', 'go', 'good'] : ['جديد', 'link', 'blue']);
async function load(pg, more) { const s = pg.s, q = s.q; s.err = ''; s.busy = true; const r = await SV.call('owner_list', { search: q.slice(0, 120), offset: more ? s.a.length : 0 }); if (s.q !== q) return; s.busy = false; if (r.ok) { s.a = more ? [...s.a, ...(r.licenses || [])] : r.licenses || []; s.full = (r.licenses || []).length < 100; } else s.err = SV.errorText(r); UI.refresh(); }
const later = U.debounce((pg) => load(pg), 350);
P.codeState = st; P.codeFace = (l) => '<span class="av k-' + (l.active ? P.tone(l.id) : 'slate') + '">' + esc(U.initials(l.label)) + '</span>';
UI.view('company', {
  tone: 'blue',
  state: () => ({ a: null, q: '', err: '', full: true }), enter: (pg) => { if (!pg.s.a) load(pg); },
  render(_p, s) {
    if (!SV.company()) return P.bar('لوحة الشركة') + P.sc(note('bad', 'هذه الصفحة لإدارة الشركة فقط.'));
    const a = s.a || [], n = a.filter((l) => l.active && l.activated_at).length;
    return P.bar('لوحة شركة أوتشيها', { sub: s.a ? U.count(a.length, 'عميل واحد', 'عميلان', 'عملاء', 'عميلًا') + '، ' + U.fmt(n) + ' يستخدمون التطبيق' : 'أكواد العملاء والنسخ الاحتياطية', end: ib('history', 'go', 'سجل الإدارة', { d: { to: 'companylog' } }) }) +
      '<div class="tools" data-k="tools"><div class="tl">' + fld('q', { id: 'co-q', ic: 'search', ph: 'اسم العميل أو رقمه', v: s.q, on: 'co-q', clear: true, enter: 'search' }) + btn('كود جديد', 'code-new', { cls: 'ink', ic: 'plus' }) + '</div></div>' +
      P.sc(s.err ? UI.empty('cloudOff', s.err, '', btn('إعادة المحاولة', 'co-reload', { ic: 'refresh' })) : !s.a ? UI.skeleton(7) : a.length ? list(a.map((l) => { const t = st(l); return UI.row({ k: l.id, act: 'code-open', d: { id: l.id }, lead: P.codeFace(l), t: esc(l.label), s: (l.phone ? '<bdi dir="ltr">' + esc(l.phone) + '</bdi>، ' : '') + 'الأجهزة ' + U.fmt(l.devices) + ' من ' + U.fmt(l.max_devices) , end: '<span class="tag ' + t[2] + '">' + t[0] + '</span>' }); })) + (s.full ? '' : btn('عرض المزيد', 'co-more')) : s.q ? UI.empty('search', 'لا يوجد عميل مطابق') : UI.empty('key', 'لم تُنشئ أكوادًا بعد', '', btn('إنشاء كود', 'code-new', { cls: 'ink', ic: 'plus' })), 'tight');
  }
});
UI.input({ 'co-q': (v) => { const pg = UI.top(); pg.s.q = v; UI.now(); later(pg); } });
/* The page itself: pushed on the phone, a section of its own in the laptop view. */
const pageOf = () => [...UI.stack(), UI.top()].find((x) => x?.name === 'company');
const one = (id) => (pageOf()?.s.a || []).find((l) => l.id === id);
UI.on({
  'co-reload': () => load(UI.top()), 'co-more': () => load(UI.top(), true),
  'code-open': (d) => {
    UI.sheet({ title: esc(one(d.id)?.label || ''), state: {}, render: () => { const l = one(d.id); if (!l) return ''; const t = st(l); return '<div class="card pad code"><div><small>كود التفعيل</small><b dir="ltr">' + esc(SV.codeText(l.code)) + '</b></div>' + ib('copy', 'code-text', 'نسخ الكود', { d: { id: l.id } }) + '</div>' + P.facts([['الحالة', '<span class="' + t[1] + '">' + t[0] + '</span>'], ['الهاتف', l.phone ? '<bdi dir="ltr">' + esc(l.phone) + '</bdi>' : ''], ['الأجهزة', U.fmt(l.devices) + ' من ' + U.fmt(l.max_devices)], ['الصلاحية', l.expires_at ? 'حتى ' + U.dmy(l.expires_at) : 'دائمة'], ['آخر نسخة', l.last_backup_at ? P.when(l.last_backup_at) : 'لا توجد']]) +
      '<div class="stackv">' + (l.phone ? btn('إرسال الكود عبر واتساب', 'code-send', { cls: 'ink', ic: 'chat', d: { id: l.id } }) : '') + '<div class="two">' + btn('تغيير الجهاز', 'code-reset', { ic: 'mobile', d: { id: l.id } }) + btn('النسخ', 'code-copies', { ic: 'history', off: !l.backup_consent, d: { id: l.id } }) + '</div>' + btn(l.active ? 'إيقاف الكود' : 'إعادة التفعيل', 'code-active', { cls: l.active ? 'badl' : '', ic: 'power', d: { id: l.id } }) + (l.backup_consent ? '' : '<p class="hint">العميل لم يوافق على النسخ الاحتياطية.</p>') + '</div>'; } });
  },
  'code-text': (d) => { N.copy(SV.codeText(one(d.id).code)); UI.toast('نُسخ الكود', { good: true }); },
  'code-send': (d) => { const l = one(d.id); N.whatsapp(l.phone, 'مرحبًا ' + l.label + '،\nكود تفعيل تطبيق دفتر الديون:\n' + SV.codeText(l.code) + '\nافتح التطبيق وأدخل الكود كما هو.'); },
  'code-active': async (d) => { const l = one(d.id), v = !l.active; if (!(await UI.confirm({ title: v ? 'إعادة تفعيل الكود؟' : 'إيقاف الكود؟', text: 'لن تُحذف سجلات العميل ولا نسخه الاحتياطية.', ok: v ? 'تفعيل' : 'إيقاف', bad: !v }))) return; const r = await SV.call('owner_set_active', { license_id: l.id, active: v }); if (!r.ok) { UI.toast(SV.errorText(r), { bad: true }); return; } l.active = v; UI.now(); UI.toast(v ? 'عاد الكود للعمل' : 'أُوقف الكود', { good: true }); },
  'code-reset': (d) => reasonForm({ title: 'نقل إلى جهاز جديد', text: 'تحقق من هوية العميل أولًا. ينتهي اتصال الجهاز السابق بالخدمة وتبقى سجلاته عليه.', ph: 'سبب النقل', ok: 'السماح بجهاز جديد', run: async (reason) => { const r = await SV.call('owner_reset_device', { license_id: d.id, reason }); if (r.ok) { const l = one(d.id); if (l) l.devices = 0; } return r; }, done: 'يمكن استخدام الكود على الجهاز الجديد' }),
  'code-copies': (d) => { const l = one(d.id); UI.closeSheets(); UI.go('codecopies', { id: d.id, label: l.label }); },
  'code-new': () => {
    const h = UI.sheet({ title: 'إنشاء كود تفعيل', focus: 'input', state: { v: { label: '', phone: '' }, days: '0', dev: '1', err: '' }, render: (s) => '<form class="form" data-form="code" id="codeform">' + fld('label', { ic: 'user', ph: 'اسم العميل', v: s.v.label, bad: !!s.err && !s.v.label.trim(), max: 120, enter: 'next' }) + fld('phone', { ic: 'phone', ph: 'رقم الهاتف', v: s.v.phone, mode: 'tel', dir: 'ltr', max: 30 }) + UI.seg('cn-days', [['0', 'دائم'], ['365', 'سنة'], ['30', '30 يومًا']], s.days, { label: 'الصلاحية' }) + UI.seg('cn-dev', [['1', 'جهاز'], ['2', 'جهازان'], ['3', '3'], ['4', '4'], ['5', '5']], s.dev, { label: 'الأجهزة المسموحة' }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + '</form>', foot: () => btn('إنشاء الكود', '', { submit: true, form: 'codeform', cls: 'ink', ic: 'key' }) });
    h.keep = () => { for (const x of UI.$('form', h.el).elements) if (x.name) h.s.v[x.name] = x.value; };
  },
  'cn-days': (d) => { const h = topSheet(); h.keep(); h.s.days = d.v; h.update(); }, 'cn-dev': (d) => { const h = topSheet(); h.keep(); h.s.dev = d.v; h.update(); }
});
UI.form({
  code: async () => {
    const h = topSheet(); h.keep(); const s = h.s, label = s.v.label.trim(); if (!label) { s.err = 'اكتب اسم العميل.'; h.update(); return; } s.err = ''; const args = { label, phone: s.v.phone.trim(), max_devices: Number(s.dev) }; if (Number(s.days)) args.expires_at = new Date(Date.now() + Number(s.days) * 864e5).toISOString();
    const r = await SV.call('owner_create', args); if (h.closed) return; if (!r.ok) { s.err = SV.errorText(r); h.update(); return; } h.close(); const pg = pageOf(); pg.s.q = ''; await load(pg); const l = (r.license?.id && one(r.license.id)) || pg.s.a.filter((x) => x.label === label).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]; UI.toast('أُنشئ الكود', { good: true }); if (l) UI.acts['code-open']({ id: l.id });
  },
  reason: async (v) => { const h = topSheet(), t = String(v.reason || '').trim(); if (t.length < 5) { h.s.err = 'اكتب السبب بجملة قصيرة.'; h.update(); return; } h.s.err = ''; const r = await h.run(t); if (h.closed) return; if (!r.ok) { h.s.err = SV.errorText(r); h.update(); return; } h.close(); UI.now(); UI.toast(h.done2, { good: true }); }
});
/* Support actions are written in the company's log with their reason. */
function reasonForm(o) { const h = UI.sheet({ title: o.title, focus: 'textarea', state: { err: '' }, render: (s) => '<form class="form" data-form="reason" id="rsform"><p class="hint">' + o.text + '</p>' + fld('reason', { area: true, rows: 3, ph: o.ph, v: '', max: 300 }) + (s.err ? '<p class="err" role="alert">' + s.err + '</p>' : '') + '</form>', foot: () => btn(o.ok, '', { submit: true, form: 'rsform', cls: 'ink', ic: 'check' }) }); h.run = o.run; h.done2 = o.done; }
const fetchList = async (pg, action, args, key) => { pg.s.err = ''; const r = await SV.call(action, args); if (r.ok) pg.s.a = r[key] || []; else pg.s.err = SV.errorText(r); UI.refresh(); };
UI.view('codecopies', {
  tone: 'blue',
  state: () => ({ a: null, err: '' }), enter: (pg) => { if (!pg.s.a) fetchList(pg, 'owner_backups', { license_id: pg.p.id }, 'backups'); },
  render(p, s) { return P.bar('نسخ العميل', { sub: esc(p.label) }) + P.sc(s.err ? UI.empty('cloudOff', s.err) : !s.a ? UI.skeleton(5) : s.a.length ? note('', 'يُسجّل كل استخراج في سجل الإدارة مع سببه.') + P.backupLines(s.a, 'copy-support') : UI.empty('cloudUp', 'لا توجد نسخ لهذا العميل')); }
});
const EV = { activated: ['تفعيل جهاز', 'mobile'], code_created: ['إنشاء كود', 'key'], backup_consent: ['تغيير موافقة النسخ', 'shield'], owner_download: ['استخراج نسخة للدعم', 'download'], download: ['استرجاع نسخة', 'cloudUp'], owner_set_active: ['تغيير حالة كود', 'unlock'], owner_reset_device: ['نقل التفعيل', 'laptop'] };
UI.view('companylog', {
  tone: 'blue',
  state: () => ({ a: null, err: '' }), enter: (pg) => { if (!pg.s.a) fetchList(pg, 'owner_audit', {}, 'events'); },
  render(_p, s) { return P.bar('سجل الإدارة') + P.sc(s.err ? UI.empty('cloudOff', s.err) : !s.a ? UI.skeleton(7) : s.a.length ? P.byDay(s.a.map((e, i) => ({ ...e, i })), (e) => U.toDate(e.created_at), (e) => { const [t, i] = EV[e.action] || [e.action, 'history']; return UI.row({ k: 'e' + e.i, lead: ico(i), t: esc(t), s: [e.label, U.time(e.created_at), e.detail?.reason].filter(Boolean).map(esc).join('، ') }); }) : UI.empty('history', 'لا توجد عمليات بعد')); }
});
UI.on({ 'copy-support': (d) => reasonForm({ title: 'استخراج نسخة للدعم', text: 'استخرجها فقط لحل مشكلة عند العميل، واحذف الملف بعدها.', ph: 'سبب الطلب', ok: 'استخراج النسخة', run: async (reason) => { const r = await SV.call('owner_download', { backup_id: d.id, reason }); if (!r.ok) return r; if (!D.state.valid(r.snapshot)) return { ok: false, error: 'BACKUP_INTEGRITY' }; const t = JSON.stringify(r.snapshot), n = 'UCHIHA-support-' + String(d.id).slice(0, 8) + '.json'; N.exportText(t, n); return r; }, done: 'جُهزت نسخة العميل للمشاركة' }) });
})();
