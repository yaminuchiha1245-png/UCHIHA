/* The shop's server as the programs themselves see it: signing in, the tables, the company's service and the live line, over plain http
   on this computer. The rules behind it are those of sim.js. Used where a real program is driven, not only its pages. */
const http = require('http'), crypto = require('crypto'), zlib = require('zlib');
module.exports = function serve(sim, o = {}) {
  const tokens = new Map(), refresh = new Map(), devices = new Map(), lines = new Set(), log = [], hex = (n) => crypto.randomBytes(n).toString('hex'); let life = o.life || 3600;
  const grant = (id) => { const u = sim.users.find((x) => x.id === id), a = hex(24), r = hex(16); tokens.set(a, { id, ends: Date.now() + life * 1000 }); refresh.set(r, id); return { access_token: a, refresh_token: r, token_type: 'bearer', expires_in: life, user: { id, email: u.email } }; };
  const who = (t) => { const x = tokens.get(t); return x && x.ends > Date.now() ? x.id : null; };
  const server = http.createServer((req, res) => {
    const part = []; req.on('data', (d) => part.push(d)); req.on('end', () => {
      const url = new URL(req.url, 'http://x'), text = Buffer.concat(part).toString('utf8'), body = text ? JSON.parse(text) : undefined, H = req.headers; log.push({ method: req.method, path: decodeURIComponent(req.url), headers: H });
      const send = (code, v) => setTimeout(() => { let b = Buffer.from(v === undefined ? '' : JSON.stringify(v)); const h = { 'Content-Type': 'application/json; charset=utf-8' }; if (/gzip/.test(H['accept-encoding'] || '') && b.length > 200) { b = zlib.gzipSync(b); h['Content-Encoding'] = 'gzip'; } res.writeHead(code, h); res.end(b); }, sim.latency || 0);
      if (sim.offline) { req.socket.destroy(); return; }
      if (H.apikey === undefined) return send(401, { message: 'No API key found in request' });
      if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') { const id = refresh.get(body.refresh_token); if (!id) return send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); refresh.delete(body.refresh_token); return send(200, grant(id)); }
      if (/^\/auth\/v1\/(token|signup)$/.test(url.pathname)) { const r = sim.auth(url.pathname.endsWith('signup') ? 'signup' : 'signin', body.email, body.password); return r.ok ? send(200, grant(r.userId)) : send(r.status, r.data); }
      if (url.pathname === '/functions/v1/debt-service') {
        const act = body.action; if (act !== 'activate' && devices.get(H['x-uchiha-session']) !== body.device_id) return send(401, { ok: false, error: 'SESSION_REQUIRED' });
        const r = sim.service({ device: body.device_id }, act, body.args || {}); if (act === 'activate' && r.ok) { const t = hex(32); devices.set(t, body.device_id); r.session_token = t; } return send(r.ok ? 200 : 400, r);
      }
      const id = who(String(H.authorization || '').replace(/^Bearer /, '')); if (!id) return send(401, { code: 'PGRST303', message: 'JWT expired' });
      const r = sim.request(id, req.method, req.url, body); return send(r.status || 200, r.data === undefined ? null : r.data);
    });
  });
  /* The live line: just enough of a web socket for messages of text. */
  server.on('upgrade', (req, sock) => {
    if (sim.offline) { sock.destroy(); return; }
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    const line = { off: null, topic: '', token: '', tables: [], sock }; lines.add(line); let have = Buffer.alloc(0), whole = [];
    const frame = (op, data) => { const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeUInt32BE(n, 6); return b; })(); if (!sock.destroyed) sock.write(Buffer.concat([h, data])); }, say = (m) => frame(1, Buffer.from(JSON.stringify(m)));
    const take = (m) => {
      const back = (status, response) => say({ topic: m.topic, event: 'phx_reply', payload: { status, response: response || {} }, ref: m.ref });
      if (m.event === 'heartbeat') { line.beats = (line.beats || 0) + 1; back('ok'); return; } if (m.event === 'access_token') { line.token = m.payload.access_token; line.renewed = (line.renewed || 0) + 1; return; }
      if (m.event === 'phx_join') {
        const c = m.payload.config.postgres_changes, user = who(m.payload.access_token); line.topic = m.topic; line.token = m.payload.access_token; line.tables = c.map((x) => x.table); const store = c[0].filter.split('eq.')[1];
        if (!user || (!sim.v197 && line.tables.some((t) => /^pos_/.test(t)))) { back('error', { reason: 'Unable to subscribe' }); return; } back('ok', { postgres_changes: c.map((x, i) => ({ id: i + 1, ...x })) }); say({ topic: m.topic, event: 'system', payload: { status: 'ok', message: 'Subscribed to PostgreSQL', extension: 'postgres_changes' }, ref: null });
        line.off = sim.subscribe(store, (table, row) => { if (line.tables.includes(table) && sim.member(store, user)) say({ topic: m.topic, event: 'postgres_changes', payload: { data: { schema: 'public', table, type: 'UPDATE', commit_timestamp: new Date().toISOString(), record: row, errors: null }, ids: [1] }, ref: null }); });
      }
    };
    sock.on('data', (d) => {
      have = Buffer.concat([have, d]);
      for (;;) {
        if (have.length < 2) return; let n = have[1] & 127, at = 2; if (n === 126) { if (have.length < 4) return; n = have.readUInt16BE(2); at = 4; } else if (n === 127) { if (have.length < 10) return; n = have.readUInt32BE(6); at = 10; } const masked = have[1] & 128, key = masked ? have.subarray(at, at + 4) : null; if (masked) at += 4; if (have.length < at + n) return;
        const op = have[0] & 15, end = have[0] & 128, data = Buffer.from(have.subarray(at, at + n)); if (key) for (let i = 0; i < n; i++) data[i] ^= key[i & 3]; have = have.subarray(at + n);
        if (op === 8) { frame(8, Buffer.alloc(0)); sock.end(); return; } if (op === 9) { frame(10, data); continue; } if (op === 10) continue; whole.push(data); if (end) { const t = Buffer.concat(whole).toString('utf8'); whole = []; take(JSON.parse(t)); }
      }
    });
    const gone = () => { if (line.off) line.off(); lines.delete(line); }; sock.on('close', gone); sock.on('error', gone);
  });
  return new Promise((r) => server.listen(o.port || 0, '127.0.0.1', () => r({ url: 'http://127.0.0.1:' + server.address().port, log, lines, tokens, refresh, setLife: (s) => { life = s; }, expire: () => { for (const t of tokens.values()) t.ends = 0; }, cut: () => { for (const l of [...lines]) l.sock.destroy(); }, stop: () => { for (const l of [...lines]) l.sock.destroy(); server.closeAllConnections(); server.close(); } })));
};
