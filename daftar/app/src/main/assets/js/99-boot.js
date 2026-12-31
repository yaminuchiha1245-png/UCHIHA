/* Daftar 2.0 — start, automatic lock, and coming back from the background. */
(function () {
'use strict';
const D = window.Daftar, S = D.state, UI = D.ui, G = D.gate;
S.load(); D.journal.boot(); D.exports.init(); UI.start();
/* Accounts linked to a shop see the server's own list of members and its permissions; nothing else changes them. */
G.next(); G.receive(); document.documentElement.classList.remove('boot'); UI.$('#splash')?.remove();
D.service.refresh();
const limit = () => Math.max(0, D.util.num(S.data.settings.lockMinutes)) * 60000;
const expired = () => S.account && limit() > 0 && Date.now() - UI.lastTouch > limit();
UI.lastTouch = Date.now();
setInterval(() => { if (expired() && !document.hidden) G.lock(); }, 15000);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (expired()) { G.lock(); return; } if (S.account) { D.native.refreshRate(false); UI.refresh(); } });
/* A new day changes "today" everywhere, also when the phone was left open overnight. */
let day = D.util.today(); setInterval(() => { const d = D.util.today(); if (d !== day) { day = d; S.rev++; UI.refresh(); } }, 30000);
S.onChange(UI.follow); D.journal.onChange(UI.follow); D.sync.onChange(() => { S.rev++; UI.refresh(); });
window.addEventListener('error', () => { S.flush(); });
})();
