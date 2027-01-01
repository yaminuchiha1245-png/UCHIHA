/* Simulated backend for tests and for the phone preview.
   Same rules as the live project: row policies, triggers, payment RPC and the activation/digital service. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UchihaSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  let counter = 0;
  const uuid = () => {
    const h = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    counter += 1;
    return h(8) + '-' + h(4) + '-4' + h(3) + '-a' + h(3) + '-' + ('000000000000' + counter.toString(16)).slice(-6) + h(6);
  };
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const cents = (v) => Math.round(Number(v || 0) * 100);
  class DbError extends Error {
    constructor(message, code, status) { super(message); this.code = code || 'P0001'; this.status = status || 400; }
  }

  class Sim {
    constructor(opts) {
      this.opts = opts || {};
      this.now = this.opts.now || (() => Date.now());
      this.t = { stores: [], store_members: [], customers: [], transactions: [], products: [], invoices: [], invoice_items: [], pos_sales: [], pos_moves: [], pos_cash: [], pos_stock: [] };
      this.users = [];
      this.listeners = [];
      this.log = [];
      this.offline = false;
      this.licenses = []; this.sessions = {}; this.backups = []; this.audit = [];
      this.wallets = {}; this.topups = []; this.orders = [];
      this.digitalConfig = { provider_configured: true, shamcash_account: 'UCHIHA-DEMO-0000', support_whatsapp: '963942586044' };
      this.catalog = this.opts.catalog || { categories: [], products: [] };
    }
    iso() { return new Date(this.now()).toISOString(); }
    /* ---------- auth ---------- */
    addUser(email, password, name) {
      const u = { id: uuid(), email: String(email).toLowerCase(), password, name: name || '' };
      this.users.push(u); return u;
    }
    auth(action, email, password) {
      const e = String(email || '').trim().toLowerCase();
      const found = this.users.find((u) => u.email === e);
      if (action === 'signup') {
        if (found) return { ok: false, status: 422, data: { message: 'User already registered' } };
        const u = this.addUser(e, password); return { ok: true, signedIn: true, userId: u.id, email: u.email };
      }
      if (!found || found.password !== password) return { ok: false, status: 400, data: { error_description: 'Invalid login credentials' } };
      return { ok: true, signedIn: true, userId: found.id, email: found.email };
    }
    /* ---------- policies ---------- */
    member(store, user) { return this.t.store_members.find((m) => m.store_id === store && m.user_id === user) || null; }
    isOwner(store, user) { const s = this.t.stores.find((x) => x.id === store); return !!s && s.owner_user_id === user; }
    can(store, user, perm) {
      const m = this.member(store, user); if (!m) return false; if (m.role === 'owner') return true;
      return !!m[{ record_purchase: 'can_record_purchases', record_payment: 'can_record_payments', add_client: 'can_add_clients', edit_purchase: 'can_edit_purchases', delete_purchase: 'can_delete_purchases', delete_customer: 'can_delete_customers' }[perm]];
    }
    visible(table, row, user) {
      if (table === 'stores') return !!this.member(row.id, user);
      return !!this.member(row.store_id, user);
    }
    checkInsert(table, row, user) {
      const deny = () => { throw new DbError('new row violates row-level security policy for table "' + table + '"', '42501', 403); };
      if (table === 'customers' && !this.can(row.store_id, user, 'add_client')) deny();
      if (table === 'transactions' && !this.can(row.store_id, user, row.kind === 'payment' ? 'record_payment' : 'record_purchase')) deny();
      if (table === 'products' && !this.isOwner(row.store_id, user)) deny();
      if ((table === 'invoices' || table === 'invoice_items') && !this.can(row.store_id, user, 'record_purchase')) deny();
      if (table === 'stores' || table === 'store_members') deny();
    }
    updatable(table, row, user) {
      if (table === 'stores') return this.isOwner(row.id, user);
      if (table === 'store_members') return this.isOwner(row.store_id, user) || row.user_id === user;
      if (table === 'products') return this.isOwner(row.store_id, user);
      if (table === 'invoices' || table === 'invoice_items') return this.can(row.store_id, user, 'edit_purchase');
      return !!this.member(row.store_id, user);
    }
    /* ---------- ledger rule ---------- */
    /* false: a server that has not been given the rules of the Syrian pound yet */
    v196 = true;
    /* false: one that does not share sales, stock and the cash box yet */
    v197 = true;
    /* Sales, goods in and out, and the cash box: the rules of server/pos-v197.sql. A row is written once; many are written together or not at all. */
    shift(store, id, n, zero) { const p = this.t.products.find((x) => x.id === id && x.store_id === store); if (!p || (!n && !zero)) return; let s = this.t.pos_stock.find((x) => x.product_id === id); if (!s) { s = { product_id: id, store_id: store, quantity: 0 }; this.t.pos_stock.push(s); } s.quantity = Math.round((s.quantity + n) * 1000) / 1000; s.updated_at = this.iso(); this.emit('pos_stock', store, s); }
    pos(user, method, table, q, get, body) {
      if (!this.v197) throw new DbError("Could not find the table 'public." + table + "' in the schema cache", 'PGRST205', 404); const rows = this.t[table];
      if (method === 'GET') { let out = rows.filter((r) => this.member(r.store_id, user) && this.match(r, q)); for (const o of (get('order') || '').split(',').filter(Boolean).reverse()) { const k = o.split('.')[0]; out = out.slice().sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0)); } const off = Number(get('offset') || 0); return { ok: true, status: 200, data: clone(out.slice(off, off + Math.min(Number(get('limit') || 1000), 1000))) }; }
      if (method !== 'POST' || table === 'pos_stock') throw new DbError('permission denied for table ' + table, '42501', 403);
      const list = Array.isArray(body) ? body : [body], todo = [], at = this.iso(), T = table === 'pos_sales' ? 'sold_at' : 'moved_at', deny = () => { throw new DbError('new row violates row-level security policy for table "' + table + '"', '42501', 403); };
      for (const raw of list) {
        if (!this.can(raw.store_id, user, 'record_purchase') && !(table === 'pos_cash' && this.can(raw.store_id, user, 'record_payment'))) deny();
        const old = rows.find((r) => r.id === raw.id), row = clone(raw); if (old && old.store_id !== raw.store_id) deny();
        if (!old) {
          const t = Date.parse(row[T]); if (!(t < this.now() + 2 * 864e5) || t < 15778368e5) throw new DbError('POS_BAD_TIME', '23514'); if (row.currency && !['USD', 'TRY', 'SYP'].includes(row.currency)) throw new DbError('violates check constraint "' + table + '_currency_check"', '23514');
          if (table === 'pos_moves' && !this.t.products.some((p) => p.id === row.product_id && p.store_id === row.store_id)) throw new DbError('POS_OTHER_STORE', '23514'); if (table === 'pos_sales' && !(Array.isArray(row.items) && row.items.length)) throw new DbError('violates check constraint "pos_sales_items_check"', '23514');
          todo.push([null, { note: '', void_at: null, void_by_name: '', counted: true, ...row, ...(row.kind === 'open' && row.counted !== false && this.t.pos_moves.some((m) => m.product_id === row.product_id && m.counted && ['open', 'in', 'count'].includes(m.kind)) ? { counted: false } : {}), recorded_by: user, created_at: at, updated_at: at }]); continue;
        }
        const same = (k) => (/_at$/.test(k) ? Date.parse(old[k]) === Date.parse(row[k]) : JSON.stringify(old[k] ?? null) === JSON.stringify(row[k] ?? null)); for (const k of Object.keys(row)) if (!['note', 'person', 'void_at', 'void_by_name', 'customer_id'].includes(k) && !same(k) && !(k === 'counted' && old.kind === 'open')) throw new DbError('POS_IMMUTABLE', '23514');
        const next = { ...old, updated_at: at }; if (table !== 'pos_moves') { next.note = row.note ?? old.note; if (table === 'pos_sales') next.person = row.person ?? old.person; if (!old.void_at && row.void_at) { if (!this.can(old.store_id, user, 'delete_purchase') && !(old.recorded_by === user && (table === 'pos_cash' || this.now() - Date.parse(old.created_at) < 9e5))) throw new DbError('POS_VOID_NOT_AUTHORIZED', '42501', 403); next.void_at = row.void_at; next.void_by_name = row.void_by_name || ''; } } todo.push([old, next]);
      }
      const out = []; for (const [old, next] of todo) {
        const was = old && { ...old }; if (old) Object.assign(old, next); else rows.push(next); const row = old || next; if (table !== 'pos_moves') this.emit(table, row.store_id, row);
        if (row.counted || (table === 'pos_sales' && old)) { if (table === 'pos_moves' && !old) { this.shift(row.store_id, row.product_id, row.quantity, true); const p = this.t.products.find((x) => x.id === row.product_id); if (['open', 'in', 'count'].includes(row.kind)) { const paid = row.kind === 'in' && row.cost > 0; if (!p.track_quantity || (paid && (p.cost !== row.cost || p.cost_currency !== row.cost_currency))) { p.track_quantity = true; if (paid) { p.cost = row.cost; p.cost_currency = row.cost_currency; } p.updated_at = at; this.emit('products', row.store_id, p); } } } if (table === 'pos_sales') { const way = !old ? (row.void_at ? 0 : -1) : !was.void_at && row.void_at ? 1 : 0; if (way) for (const i of row.items) if (i.t && i.p) this.shift(row.store_id, i.p, way * i.q); } } out.push(clone(row));
      }
      return { ok: true, status: 201, data: out };
    }
    replay(store, customer, currency, replaceId, replacement) {
      const rows = this.t.transactions.filter((t) => t.store_id === store && t.customer_id === customer && t.original_currency === currency && !t.is_deleted && t.id !== replaceId);
      if (replacement && replacement.original_currency === currency && !replacement.is_deleted) rows.push(replacement);
      rows.sort((a, b) => (Date.parse(a.created_at) - Date.parse(b.created_at)) || ((a.kind === 'payment') - (b.kind === 'payment')) || String(a.source_key || a.id).localeCompare(String(b.source_key || b.id)));
      let balance = 0; const invalid = [];
      for (const r of rows) {
        if (r.kind !== 'payment') balance += cents(r.original_amount);
        else if (cents(r.original_amount) > 0 && cents(r.original_amount) <= balance) balance -= cents(r.original_amount);
        else invalid.push(r.id);
      }
      return { balance: balance / 100, invalid };
    }
    triggerTx(op, next, old, user) {
      if (!this.member(next.store_id, user)) throw new DbError('PAYMENT_NOT_AUTHORIZED', '42501', 403);
      const c = this.t.customers.find((x) => x.id === next.customer_id && x.store_id === next.store_id && !x.is_deleted);
      if (!c) throw new DbError('PAYMENT_CUSTOMER_MISMATCH', '23514');
      if (op === 'INSERT') {
        const same = this.t.transactions.find((t) => t.id === next.id || (t.store_id === next.store_id && t.source_key && t.source_key === next.source_key));
        if (same) return;
        if (next.kind === 'payment') {
          if (!(next.original_amount > 0) || !['USD', 'TRY', ...(this.v196 ? ['SYP'] : [])].includes(next.original_currency)) throw new DbError('PAYMENT_INVALID_AMOUNT', '23514');
          const latest = Math.max(0, ...this.t.transactions.filter((t) => t.store_id === next.store_id && t.customer_id === next.customer_id && t.original_currency === next.original_currency && !t.is_deleted).map((t) => Date.parse(t.created_at)));
          if (Date.parse(next.created_at) > this.now() + 300000 || (latest && Date.parse(next.created_at) < latest)) throw new DbError('PAYMENT_STALE_SNAPSHOT', '23514');
          if (cents(next.original_amount) > cents(this.replay(next.store_id, next.customer_id, next.original_currency).balance)) throw new DbError('PAYMENT_EXCEEDS_DEBT', '23514');
        }
        return;
      }
      if (String(old.source_key).startsWith('fx196:') && ['is_deleted', 'original_amount', 'original_currency', 'source_key'].some((k) => next[k] !== old[k])) throw new DbError('FX_IMMUTABLE', '23514');
      if (next.store_id !== old.store_id || next.customer_id !== old.customer_id || next.kind !== old.kind || next.recorded_by !== old.recorded_by || Date.parse(next.created_at) !== Date.parse(old.created_at)) throw new DbError('immutable transaction fields');
      if (next.is_deleted && !old.is_deleted) {
        if (!['purchase', 'opening_balance'].includes(old.kind)) throw new DbError('only purchases can be deleted');
        if (!this.can(old.store_id, user, 'delete_purchase')) throw new DbError('delete purchase not allowed');
      } else {
        if (!['purchase', 'opening_balance'].includes(old.kind)) throw new DbError('only purchases can be edited');
        if (!this.can(old.store_id, user, 'edit_purchase')) throw new DbError('edit purchase not allowed');
      }
      for (const cur of new Set([old.original_currency, next.original_currency])) {
        const before = this.replay(old.store_id, old.customer_id, cur), after = this.replay(next.store_id, next.customer_id, cur, old.id, next);
        if (after.invalid.some((x) => !before.invalid.includes(x))) throw new DbError('PAYMENT_WOULD_BECOME_INVALID', '23514');
      }
    }
    triggerCustomer(next, old, user) {
      if (next.is_deleted && !old.is_deleted) {
        if (!this.can(old.store_id, user, 'delete_customer')) throw new DbError('delete customer not allowed');
        if (this.t.transactions.some((t) => t.customer_id === old.id && !t.is_deleted)) throw new DbError('customer has financial history');
      } else if (!this.can(old.store_id, user, 'add_client')) throw new DbError('edit customer not allowed');
    }
    triggerMember(next, old, user) {
      if (next.store_id !== old.store_id || next.user_id !== old.user_id || next.role !== old.role) throw new DbError('immutable member identity');
      if (this.isOwner(old.store_id, user)) return;
      for (const k of ['display_name', 'can_record_purchases', 'can_record_payments', 'can_add_clients', 'can_edit_purchases', 'can_delete_purchases', 'can_delete_customers']) if (next[k] !== old[k]) throw new DbError('self update may only change presence');
    }
    defaults(table, row) {
      const at = this.iso();
      const base = { id: uuid(), created_at: at, updated_at: at };
      const extra = {
        customers: { phone: null, address: null, location_type: 'inside', debt_limit_usd: null, due_days: 30, is_deleted: false, pinned: false, created_by_name: null, whatsapp_opt_in: false, whatsapp_number: null, source_key: null },
        transactions: { description: null, paid_from_row_usd: 0, remaining_usd: 0, is_deleted: false, deleted_at: null, deleted_by: null, rate_usd_try: null, rate_usd_syp: null, auth_method: null, recorded_by_name: null, invoice_id: null, source_key: null },
        products: { active: true, ...(this.v197 ? { category: '', cost: null, cost_currency: null, min_quantity: null, track_quantity: false } : {}) }, invoices: { status: 'active', note: '' }, invoice_items: {}
      }[table] || {};
      const out = { ...base, ...extra };
      for (const k of Object.keys(row)) if (row[k] !== undefined) out[k] = row[k];
      if (!out.source_key && table === 'transactions') out.source_key = 'cloud-entry:' + out.id;
      if (!out.source_key && table === 'customers') out.source_key = 'cloud-client:' + out.id;
      return out;
    }
    /* The lists of currencies the tables accept, and the column invoices got with the pound. */
    limits(table, row) {
      const cur = ['USD', 'TRY', ...(this.v196 ? ['SYP'] : [])]; if (['products', 'invoice_items'].includes(table) && row.currency && !cur.includes(row.currency)) throw new DbError('new row for relation "' + table + '" violates check constraint "' + table + '_currency_check"', '23514');
      if (table === 'products' && 'track_quantity' in row && !this.v197) throw new DbError("Could not find the 'category' column of 'products' in the schema cache", 'PGRST204');
      if (table === 'invoices' && 'total_syp' in row && !this.v196) throw new DbError("Could not find the 'total_syp' column of 'invoices' in the schema cache", 'PGRST204');
    }
    emit(table, store, row) { for (const l of this.listeners.slice()) if (l.store === store) l.fn(table, clone(row)); }
    subscribe(store, fn) { const l = { store, fn }; this.listeners.push(l); return () => { this.listeners = this.listeners.filter((x) => x !== l); }; }

    /* ---------- REST ---------- */
    parse(path) {
      const [p, qs] = String(path).split('?'); const q = [];
      for (const part of (qs || '').split('&')) if (part) { const i = part.indexOf('='); q.push([decodeURIComponent(part.slice(0, i)), decodeURIComponent(part.slice(i + 1))]); }
      return { p, q };
    }
    match(row, q) {
      for (const [k, v] of q) {
        if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
        const i = v.indexOf('.'), op = v.slice(0, i), val = v.slice(i + 1), cur = row[k];
        const isDate = /_at$/.test(k), a = isDate ? Date.parse(cur) : cur, b = isDate ? Date.parse(val) : val;
        if (op === 'eq' && String(cur) !== val && !(isDate && a === b)) return false;
        if (op === 'gt' && !(a > b)) return false; if (op === 'gte' && !(a >= b)) return false;
        if (op === 'lt' && !(a < b)) return false; if (op === 'lte' && !(a <= b)) return false;
        if (op === 'is' && String(cur) !== val) return false;
        if (op === 'in' && !val.replace(/^\(|\)$/g, '').split(',').includes(String(cur))) return false;
      }
      return true;
    }
    request(user, method, path, body) {
      if (this.offline) return { ok: false, error: 'Unable to resolve host' };
      if (!user) return { ok: false, error: 'not signed in' };
      const { p, q } = this.parse(path); const get = (k) => (q.find((x) => x[0] === k) || [])[1];
      this.log.push({ user, method, path });
      try {
        if (p.startsWith('/rest/v1/rpc/')) return { ok: true, status: 200, data: this.rpc(user, p.slice(13), body || {}) };
        if (p === '/functions/v1/send-whatsapp') return { ok: true, status: 200, data: { ok: true } };
        const table = p.replace('/rest/v1/', ''), rows = this.t[table];
        if (!rows) throw new DbError('relation not found', '42P01', 404); if (/^pos_/.test(table)) return this.pos(user, method, table, q, get, body);
        if (method === 'GET') {
          let out = rows.filter((r) => this.visible(table, r, user) && this.match(r, q));
          const order = get('order');
          if (order) for (const o of order.split(',').reverse()) { const [k, dir] = o.split('.'); out = out.slice().sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
          const off = Number(get('offset') || 0), lim = Number(get('limit') || 1000);
          return { ok: true, status: 200, data: clone(out.slice(off, off + Math.min(lim, 1000))) };
        }
        if (method === 'POST') {
          const list = Array.isArray(body) ? body : [body], keys = (get('on_conflict') || 'id').split(','), out = [];
          /* Many goods at once are written together or not at all. */
          if (table === 'products' && list.length > 1) { for (const raw of list) { this.limits(table, raw); this.checkInsert(table, this.defaults(table, raw), user); } if (new Set(list.map((x) => x.barcode)).size < list.length) throw new DbError('ON CONFLICT DO UPDATE command cannot affect row a second time', '21000', 400); }
          for (const raw of list) {
            const row = this.defaults(table, raw);
            this.limits(table, raw); this.checkInsert(table, row, user);
            if (table === 'transactions') this.triggerTx('INSERT', row, null, user);
            const hit = rows.find((r) => keys.every((k) => r[k] !== null && r[k] === row[k]));
            if (hit) {
              const next = { ...hit, ...clone(raw) };
              if (table === 'transactions') this.triggerTx('UPDATE', next, hit, user);
              if (table === 'customers') this.triggerCustomer(next, hit, user);
              if (['transactions', 'customers', ...(this.v197 ? ['products', 'invoices'] : [])].includes(table)) next.updated_at = this.iso();
              Object.assign(hit, next); out.push(clone(hit)); this.emit(table, hit.store_id, hit); continue;
            }
            if (rows.some((r) => r.id === row.id)) throw new DbError('duplicate key value violates unique constraint', '23505', 409);
            if (table === 'products' && rows.some((r) => r.store_id === row.store_id && r.barcode === row.barcode)) throw new DbError('duplicate key value violates unique constraint "products_barcode"', '23505', 409);
            if (table === 'invoices' && rows.some((r) => r.store_id === row.store_id && r.invoice_number === row.invoice_number)) throw new DbError('duplicate key value violates unique constraint "invoices_number"', '23505', 409);
            if (this.v197 && ['products', 'invoices'].includes(table)) row.updated_at = this.iso(); rows.push(row); out.push(clone(row)); this.emit(table, row.store_id, row);
          }
          return { ok: true, status: 201, data: out };
        }
        if (method === 'PATCH') {
          const out = [];
          for (const r of rows.filter((x) => this.updatable(table, x, user) && this.match(x, q))) {
            const next = { ...r, ...clone(body) }; this.limits(table, body);
            if (table === 'transactions') this.triggerTx('UPDATE', next, r, user);
            if (table === 'customers') this.triggerCustomer(next, r, user);
            if (table === 'store_members') this.triggerMember(next, r, user);
            if (['transactions', 'customers', ...(this.v197 ? ['products', 'invoices'] : [])].includes(table)) next.updated_at = this.iso();
            Object.assign(r, next); out.push(clone(r)); this.emit(table, table === 'stores' ? r.id : r.store_id, r);
          }
          return { ok: true, status: 200, data: out };
        }
        throw new DbError('method', '', 405);
      } catch (e) {
        if (!(e instanceof DbError)) throw e;
        this.log.push({ user, method, path, failed: e.message });
        return { ok: false, status: e.status, data: { code: e.code, message: e.message } };
      }
    }
    addMember(store, user, role, name, flags) {
      const f = flags || (role === 'owner' ? '111111' : '111100');
      const m = { id: uuid(), store_id: store, user_id: user, role, display_name: name, can_record_purchases: f[0] === '1', can_record_payments: f[1] === '1', can_add_clients: f[2] === '1', can_edit_purchases: f[3] === '1', can_delete_purchases: f[4] === '1', can_delete_customers: f[5] === '1', created_at: this.iso(), last_seen_at: null, app_version: null };
      this.t.store_members.push(m); return m;
    }
    createStore(user, name, display) {
      const s = { id: uuid(), name, invite_code: uuid().replace(/-/g, '').slice(0, 10).toUpperCase(), owner_user_id: user, created_at: this.iso(), updated_at: this.iso(), phone: null, village: null, pdf_footer: null, whatsapp_enabled: false, whatsapp_phone_number_id: null, whatsapp_template_purchase: 'purchase_registered', whatsapp_template_payment: 'payment_received', whatsapp_template_language: 'ar', partner_limit: 1 };
      this.t.stores.push(s); this.addMember(s.id, user, 'owner', display || 'المالك'); return s;
    }
    rpc(user, name, a) {
      if (name === 'create_store') return clone(this.createStore(user, a.p_name, a.p_display_name));
      if (name === 'join_store') {
        const s = this.t.stores.find((x) => x.invite_code === String(a.p_invite_code || '').trim().toUpperCase());
        if (!s) throw new DbError('invalid invite code');
        return clone(this.member(s.id, user) || this.addMember(s.id, user, 'partner', a.p_display_name || 'شريك'));
      }
      if (/_v196$/.test(name) && !this.v196) throw new DbError('Could not find the function public.' + name + ' in the schema cache', 'PGRST202', 404);
      if (name === 'debt_relabel_v198') {
        if (this.v198 === false) throw new DbError('Could not find the function public.' + name + ' in the schema cache', 'PGRST202', 404);
        if (!this.isOwner(a.p_store, user)) throw new DbError('RELABEL_UNAUTHORIZED', '42501', 403); this.relabels = this.relabels || {}; if (this.relabels[a.p_id]) return { ok: true, rows: this.relabels[a.p_id], repeated: true };
        const rows = this.t.transactions.filter((t) => t.store_id === a.p_store && a.p_customers.includes(t.customer_id) && t.original_currency === 'TRY' && !t.is_deleted && Date.parse(t.created_at) >= Date.parse(a.p_since) && !/^fx196:/.test(t.source_key || ''));
        if (!rows.length || rows.length !== a.p_count || cents(rows.reduce((s, t) => s + Number(t.original_amount), 0)) !== cents(a.p_total)) throw new DbError('RELABEL_STALE', '23514');
        for (const t of rows) { Object.assign(t, { original_currency: 'SYP', usd_amount: Math.round(t.original_amount / a.p_rate * 1e4) / 1e4, rate_to_usd: 1 / a.p_rate, rate_usd_syp: a.p_rate, updated_at: this.iso() }); this.emit('transactions', t.store_id, t); }
        this.relabels[a.p_id] = rows.length; return { ok: true, rows: rows.length };
      }
      if (name === 'debt_convert_v196') {
        const c = this.t.customers.find((x) => x.id === a.p_customer && x.store_id === a.p_store && !x.is_deleted), amount = Number(a.p_amount), rate = Number(a.p_rate), usd = Number(a.p_usd), key = 'fx196:' + a.p_id + ':', at = this.iso();
        if (!this.isOwner(a.p_store, user) || !c) throw new DbError('FX_UNAUTHORIZED', '42501', 403);
        if (!a.p_id || !(rate > 0) || !(amount > 0) || !(usd > 0) || Math.abs(usd - amount / rate) > 0.0051) throw new DbError('FX_INVALID', '23514');
        const was = this.t.transactions.find((t) => t.store_id === a.p_store && t.source_key === key + 'TRY'); if (was) { if (was.customer_id === c.id && was.original_amount === amount && was.rate_usd_try === rate) return true; throw new DbError('FX_KEY_CONFLICT', '23514'); }
        if (cents(this.replay(a.p_store, c.id, 'TRY').balance) !== cents(amount)) throw new DbError('FX_STALE', '23514');
        const row = (id, cur, kind) => this.defaults('transactions', { id, store_id: a.p_store, customer_id: c.id, source_key: key + cur, kind, description: 'تحويل', original_currency: cur, original_amount: cur === 'TRY' ? amount : usd, usd_amount: usd, rate_to_usd: cur === 'TRY' ? 1 / rate : 1, rate_usd_try: rate, paid_from_row_usd: kind === 'payment' ? usd : 0, remaining_usd: kind === 'payment' ? 0 : usd, recorded_by: user, recorded_by_name: (this.member(a.p_store, user) || {}).display_name || '', auth_method: 'fx', created_at: at, updated_at: at });
        const rows = [row(a.p_id, 'TRY', 'payment'), row(uuid(), 'USD', 'opening_balance')]; for (const r of rows) this.triggerTx('INSERT', r, null, user);
        for (const r of rows) { this.t.transactions.push(r); this.emit('transactions', r.store_id, r); } return true;
      }
      if (name === 'debt_record_payment_v195' || name === 'debt_record_payment_v196') {
        if (!this.can(a.p_store, user, 'record_payment')) throw new DbError('PAYMENT_NOT_AUTHORIZED', '42501', 403);
        const amount = Number(a.p_amount), rate = Number(name.endsWith('5') ? a.p_rate_usd_try : a.p_rate_usd_syp);
        if (!a.p_operation_id || !a.p_source_key || !(amount > 0) || amount !== Math.round(amount * 100) / 100 || !(name.endsWith('5') ? ['USD', 'TRY'].includes(a.p_currency) && rate > 0 : a.p_currency === 'USD' || (a.p_currency === 'SYP' && rate > 0))) throw new DbError('PAYMENT_INVALID_AMOUNT', '23514');
        let row = this.t.transactions.find((t) => t.store_id === a.p_store && (t.id === a.p_operation_id || t.source_key === a.p_source_key));
        if (row) {
          if (row.customer_id !== a.p_customer || row.kind !== 'payment' || row.original_currency !== a.p_currency || cents(row.original_amount) !== cents(amount) || row.is_deleted) throw new DbError('PAYMENT_KEY_CONFLICT', '23514');
          return clone(row);
        }
        const usd = a.p_currency === 'USD' ? amount : Math.round(amount / rate * 1e4) / 1e4, at = this.iso();
        row = this.defaults('transactions', { id: a.p_operation_id, store_id: a.p_store, customer_id: a.p_customer, source_key: a.p_source_key, kind: 'payment', description: 'دفعة', original_currency: a.p_currency, original_amount: amount, usd_amount: usd, rate_to_usd: a.p_currency === 'USD' ? 1 : 1 / rate, rate_usd_try: a.p_rate_usd_try ?? null, rate_usd_syp: a.p_rate_usd_syp ?? null, paid_from_row_usd: usd, remaining_usd: 0, recorded_by: user, recorded_by_name: (this.member(a.p_store, user) || {}).display_name || '', auth_method: a.p_auth_method, created_at: at, updated_at: at });
        this.triggerTx('INSERT', row, null, user);
        this.t.transactions.push(row); this.emit('transactions', row.store_id, row);
        return clone(row);
      }
      throw new DbError('function not found', '42883', 404);
    }

    /* ---------- activation, backups and digital store ---------- */
    addLicense(l) {
      const row = { id: uuid(), code: l.code, kind: l.kind || 'customer', label: l.label || '', phone: l.phone || '', active: true, expires_at: null, max_devices: l.max_devices || 1, devices: [], activated_at: null, last_backup_at: null, backup_consent: false, created_at: this.iso(), partner: l.partner || null };
      this.licenses.push(row); this.wallets[row.id] = l.balance || 0; return row;
    }
    service(ctx, action, args) {
      if (this.offline) return { ok: false, error: 'SERVICE_UNAVAILABLE' };
      const clean = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (action === 'activate') {
        const l = this.licenses.find((x) => clean(x.code) === clean(args.code));
        if (!l || !l.active) return { ok: false, error: 'INVALID_CODE' };
        if (!l.devices.includes(ctx.device)) { if (l.devices.length >= l.max_devices) return { ok: false, error: 'DEVICE_LIMIT' }; l.devices.push(ctx.device); }
        l.activated_at = l.activated_at || this.iso(); this.audit.unshift({ action: 'activated', label: l.label, created_at: this.iso(), detail: {} });
        this.sessions[ctx.device] = l.id;
        const out = this.status(l); if (l.partner) out.partner = { ok: true, ...clone(l.partner), label: l.label }; return out;
      }
      const lic = this.licenses.find((x) => x.id === this.sessions[ctx.device]);
      if (!lic) return { ok: false, error: 'SESSION_REQUIRED' };
      const owner = lic.kind === 'owner';
      if (action.startsWith('owner_') && !owner) return { ok: false, error: 'FORBIDDEN' };
      const byId = (id) => this.licenses.find((x) => x.id === id);
      switch (action) {
        case 'status': return this.status(lic);
        case 'consent': lic.backup_consent = !!args.enabled; return { ok: true, backup_consent: lic.backup_consent };
        case 'backup': {
          const s = args.snapshot || {}, b = { id: uuid(), license_id: lic.id, created_at: this.iso(), app_version: args.app_version || '', summary: { shop: s.shop && s.shop.name, clients: (s.clients || []).length, entries: (s.entries || []).length, products: (s.products || []).length }, snapshot: clone(s) };
          this.backups.unshift(b); lic.last_backup_at = b.created_at; return { ok: true, created_at: b.created_at };
        }
        case 'backups': return { ok: true, backups: this.backups.filter((b) => b.license_id === lic.id).map(({ snapshot, ...r }) => clone(r)) };
        case 'download': { const b = this.backups.find((x) => x.id === args.backup_id && x.license_id === lic.id); return b ? { ok: true, snapshot: clone(b.snapshot) } : { ok: false, error: 'NOT_FOUND' }; }
        case 'owner_list': { const s = String(args.search || '').trim(); return { ok: true, licenses: this.licenses.filter((l) => l.kind !== 'owner' && (!s || l.label.includes(s) || l.phone.includes(s))).slice(args.offset || 0, (args.offset || 0) + 100).map((l) => ({ ...clone(l), devices: l.devices.length })) }; }
        case 'owner_create': { if (!args.label) return { ok: false, error: 'LABEL_REQUIRED' }; const l = this.addLicense({ code: uuid().replace(/-/g, '').slice(0, 24).toUpperCase(), label: args.label, phone: args.phone, max_devices: args.max_devices }); l.expires_at = args.expires_at || null; this.audit.unshift({ action: 'code_created', label: l.label, created_at: this.iso(), detail: {} }); return { ok: true, license: clone(l) }; }
        case 'owner_set_active': { byId(args.license_id).active = !!args.active; this.audit.unshift({ action, label: byId(args.license_id).label, created_at: this.iso(), detail: {} }); return { ok: true }; }
        case 'owner_reset_device': { const l = byId(args.license_id); l.devices = []; this.audit.unshift({ action, label: l.label, created_at: this.iso(), detail: { reason: args.reason } }); return { ok: true }; }
        case 'owner_backups': return { ok: true, backups: this.backups.filter((b) => b.license_id === args.license_id).map(({ snapshot, ...r }) => clone(r)) };
        case 'owner_download': { const b = this.backups.find((x) => x.id === args.backup_id); return b ? { ok: true, snapshot: clone(b.snapshot) } : { ok: false, error: 'NOT_FOUND' }; }
        case 'owner_audit': return { ok: true, events: clone(this.audit.slice(0, 60)) };
        case 'digital_wallet': return { ok: true, balance: this.wallets[lic.id] || 0, orders: this.orders.filter((o) => o.license_id === lic.id).map(clone), shamcash_account: this.digitalConfig.shamcash_account, support_whatsapp: this.digitalConfig.support_whatsapp };
        case 'digital_catalog': { const id = Number(args.category_id || 0); return { ok: true, data: { categories: clone(this.catalog.categories.filter((c) => (c.parent_id || 0) === id)), products: clone(this.catalog.products.filter((p) => p.category_id === id && id)) } }; }
        case 'digital_product': { const p = this.catalog.products.find((x) => x.id === Number(args.product_id)); return p ? { ok: true, product: clone(p), order_schema: clone(p.schema || null) } : { ok: false, error: 'NOT_FOUND' }; }
        case 'digital_verify_player': return /^\d{5,12}$/.test(args.user_id) ? { ok: true, valid: true, player_name: 'Player_' + String(args.user_id).slice(-4) } : { ok: true, valid: false };
        case 'digital_purchase': {
          const p = this.catalog.products.find((x) => x.id === Number(args.product_id)); if (!p) return { ok: false, error: 'NOT_FOUND' };
          const old = this.orders.find((o) => o.request_id === args.request_id); if (old) return { ok: true, outcome: 'replayed', balance: this.wallets[lic.id], needs_review: false };
          const variable = !!(p.schema && p.schema.quantity && p.schema.quantity.variable), total = Math.round(p.price * (variable ? args.quantity : 1) * 1000) / 1000;
          if ((this.wallets[lic.id] || 0) < total) return { ok: false, error: 'INSUFFICIENT_BALANCE' };
          this.wallets[lic.id] = Math.round((this.wallets[lic.id] - total) * 1000) / 1000;
          this.orders.unshift({ id: uuid(), license_id: lic.id, label: lic.label, product_name: p.name, amount: total, quantity: args.quantity, status: 'processing', provider_status: '', owner_note: '', request_id: args.request_id, created_at: this.iso() });
          return { ok: true, outcome: 'accepted', balance: this.wallets[lic.id] };
        }
        case 'digital_topup_create': this.topups.unshift({ id: uuid(), license_id: lic.id, label: lic.label, amount_requested: args.amount, proof_data: args.proof_data, status: 'pending', owner_note: '', created_at: this.iso() }); return { ok: true };
        case 'owner_digital_config_get': return { ok: true, ...clone(this.digitalConfig) };
        case 'owner_digital_config_set': if (args.provider_token) this.digitalConfig.provider_configured = true; this.digitalConfig.shamcash_account = args.shamcash_account; this.digitalConfig.support_whatsapp = args.support_whatsapp; return { ok: true, provider_configured: this.digitalConfig.provider_configured, provider_test: true };
        case 'owner_digital_provider_test': return { ok: true, provider_test: true };
        case 'owner_digital_wallets': return { ok: true, items: this.licenses.map((l) => ({ license_id: l.id, label: l.label || 'المالك', phone: l.phone, balance: this.wallets[l.id] || 0 })) };
        case 'owner_digital_wallet_adjust': this.wallets[args.license_id] = Math.round(((this.wallets[args.license_id] || 0) + Number(args.amount)) * 1000) / 1000; return { ok: true };
        case 'owner_digital_topups': return { ok: true, items: clone(this.topups) };
        case 'owner_digital_topup_review': { const t = this.topups.find((x) => x.id === args.topup_id); if (!t) return { ok: false, error: 'NOT_FOUND' }; if (t.status !== 'pending') return { ok: false, error: 'ALREADY_REVIEWED' }; t.status = args.decision; t.owner_note = args.note || ''; if (args.decision === 'approved') this.wallets[t.license_id] = (this.wallets[t.license_id] || 0) + Number(args.amount); return { ok: true }; }
        case 'owner_digital_orders': return { ok: true, items: clone(this.orders) };
        case 'owner_digital_order_update': { const o = this.orders.find((x) => x.id === args.order_id); if (!o) return { ok: false, error: 'NOT_FOUND' }; o.status = args.status; o.owner_note = args.note || ''; return { ok: true }; }
      }
      return { ok: false, error: 'INVALID_ACTION' };
    }
    status(l) { return { ok: true, license_id: l.id, role: l.kind, label: l.label, active: l.active, backup_consent: l.backup_consent, last_backup_at: l.last_backup_at, expires_at: l.expires_at }; }
  }
  Sim.uuid = uuid;
  return Sim;
});
