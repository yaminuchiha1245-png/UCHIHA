"""The books in the bot, against the real rules on a throw-away database when there is one (DEBT_TEST_DATABASE_URL), else against answers of the same shape."""
import json, os, re, subprocess, sys, tempfile, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT))
import bot, books
ADMIN, OWNER, STRANGER = 700, 801, 999
SHOP, C1, C2 = 's10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'CL-k3x9'
NEW = '30000000-0000-4000-8000-000000000001'
def line(kind, cur, amount, at, after, note='', **k): return {'kind': kind, 'cur': cur, 'amount': amount, 'at': at, 'after': after, 'note': note, 'by': 'أبو يامن', 'fx': False, 'counts': True, **k}
LINES = [line('payment', 'SYP', 5000, '2027-01-01T15:00:00+00:00', 12350, 'دفعة'), line('purchase', 'USD', 12.5, '2026-12-31T10:00:00+00:00', 12.5, 'زيت وسكر <عرض>'), line('purchase', 'SYP', 17350, '2026-12-31T09:00:00+00:00', 17350, 'خبز، لبن، بيض'), line('payment', 'TRY', 900, '2026-12-30T09:00:00+00:00', 0, '', counts=False)]
class Server:
    def __init__(s): s.hidden = set(); s.links = {}; s.tokens = {}; s.calls = []; s.n = 0
    def book(s, user, a, x):
        s.calls.append((user, a, dict(x))); no = lambda e: {'ok': False, 'error': e}
        if a == 'redeem':
            if x.get('token') not in s.tokens: return no('INVITE')
            s.links[user] = s.tokens.pop(x['token']); a = 'me'
        if user != ADMIN and user not in s.links: return no('NOT_LINKED')
        if user != ADMIN and a in ('books', 'people', 'invite', 'unlink', 'hide'): return no('FORBIDDEN')
        if a == 'books': return {'ok': True, 'items': [{'key': k, 'name': n, 'kind': d, 'customers': c, 'owner': o, 'hidden': k in s.hidden} for k, n, d, c, o in ((SHOP, 'سوبر ماركت النصر', 'cloud', 133, 'أبو يامن'), ('c' + C1, 'محل <الهاتف>', 'copy', 62, 'رعد'), ('c' + NEW, 'كود تجريبي', 'new', 0, 'كود تجريبي'))]}
        if a == 'hide': (s.hidden.add if x['hidden'] else s.hidden.discard)(x['book']); return {'ok': True}
        if a == 'summary' and x.get('book') == 'c' + NEW: return {'ok': True, 'role': 'admin', 'name': 'كود تجريبي', 'kind': 'none', 'card': {'license': NEW, 'store': None, 'owner': 'كود تجريبي', 'partners': [], 'hidden': x['book'] in s.hidden, 'active': True, 'used': False}}
        if a in ('me', 'summary'): return {'ok': True, 'name': 'سوبر ماركت النصر', 'kind': 'cloud', 'at': '2027-01-01T10:00:00Z', 'role': 'owner', 'card': {'license': C1, 'store': SHOP[1:], 'owner': 'أبو <يامن>', 'partners': ['محمود', 'شريك 2'], 'hidden': False, 'active': True} if user == ADMIN else None, 'due': {'SYP': 77565, 'USD': 4822.71}, 'owing': 70, 'customers': 133, 'today': {'purchase:SYP': 420, 'payment:USD': 8.2}}
        if a == 'customers': return {'ok': True, 'name': 'سوبر ماركت النصر', 'total': 30, 'offset': x.get('offset', 0), 'items': [{'id': C1, 'name': 'أبو محمد', 'due': {'SYP': 12350, 'USD': 12.5}}, {'id': C2, 'name': 'سامر', 'due': {}}]}
        if a in ('customer', 'statement'): return no('NOT_FOUND') if x.get('id') not in (C1, C2) else {'ok': True, 'name': 'سوبر ماركت النصر', 'phone': '0944 111 222', 'at': '2027-01-01T20:00:00Z', 'customer': {'id': x['id'], 'name': 'أبو محمد العلي', 'phone': '0933 555 777'}, 'due': {'SYP': 12350, 'USD': 12.5}, 'bought': {'SYP': 17350, 'USD': 12.5}, 'paid': {'SYP': 5000}, 'count': len(LINES) * (20 if a == 'statement' else 1), 'lines': LINES * (20 if a == 'statement' else 1)}
        if a == 'recent': return {'ok': True, 'name': 'سوبر ماركت النصر', 'kind': x['kind'], 'items': [{**l, 'id': C1, 'name': 'أبو محمد'} for l in LINES if l['kind'] == x['kind']] * 6}
        if a == 'people': return {'ok': True, 'name': 'سوبر ماركت النصر', 'items': [{'user': C1, 'name': 'أبو يامن', 'role': 'owner', 'link': C1 if s.links else None, 'telegram': 'Abu', 'at': None}, {'user': C2, 'name': 'شريك 1', 'role': 'partner', 'link': None, 'telegram': None, 'at': None}]}
        if a == 'invite': s.n += 1; t = format(s.n, '032x'); s.tokens[t] = x.get('book'); return {'ok': True, 'token': t, 'name': 'سوبر ماركت النصر'}
        if a == 'unlink': s.links.clear(); return {'ok': True}
    def call(s, a, x=None): s.calls.append((ADMIN, 'admin:' + a, x)); return {'ok': True, 'users': 3}
class TG:
    def __init__(s): s.out = []; s.docs = []; s.told = []
    def send(s, chat, text, rows=None): s.keep(chat, text, rows)
    def edit(s, chat, mid, text, rows=None): s.keep(chat, text, rows)
    def keep(s, chat, text, rows):
        assert 0 < len(text) < 4000, len(text); assert text.count('<b>') == text.count('</b>')
        assert not re.search(r'<(?!/?(b|i|code)>)', text), text
        for r in rows or []:
            for t, d in r: assert 0 < len(d.encode()) <= 64, d; assert t
        s.out.append((chat, text, rows or []))
    def answer(s, cid, text=''): s.told.append(text)
    def call(s, a, **k): return {'ok': True, 'result': {'username': 'DaftarTestBot'}}
    def send_document(s, chat, blob, name, caption, mime='application/pdf'): s.docs.append((chat, blob, name, caption))
class T(unittest.TestCase):
    def setUp(s):
        s.dir = tempfile.TemporaryDirectory(); s.db = bot.Storage(Path(s.dir.name) / 'b.sqlite3'); s.tg, s.api = TG(), Server(); s.bot = bot.AdminBot(s.tg, s.api, s.db, ADMIN)
    def tearDown(s): s.db.close(); s.dir.cleanup()
    def say(s, who, text, chat=None, **k): s.tg.out.clear(); s.bot.process({'message': {'from': {'id': who, 'first_name': 'علي'}, 'chat': {'id': chat or who, 'type': k.get('type', 'private')}, 'text': text}}); return s.tg.out[-1] if s.tg.out else None
    def tap(s, who, data): s.tg.out.clear(); s.bot.process({'callback_query': {'id': 'q', 'from': {'id': who}, 'message': {'message_id': 5, 'chat': {'id': who, 'type': 'private'}}, 'data': data}}); return s.tg.out[-1] if s.tg.out else None
    def find(s, page, word): return next(d for r in page[2] for t, d in r if word in t)
    def enter(s):
        p = s.tap(ADMIN, 'bk'); p = s.tap(ADMIN, s.find(p, 'النصر')); p = s.tap(ADMIN, s.find(p, 'دخول البوت')); p = s.tap(ADMIN, s.find(p, 'رابط دخول: أبو يامن')); return re.search(r'start=([0-9a-f]{32})', p[1]).group(1)
    def test_admin_walks_to_a_customer_and_his_statement(s):
        p = s.say(ADMIN, '/start'); s.assertIn('المحلات', str(p[2])); p = s.tap(ADMIN, 'bk'); s.assertIn('🏪', str(p[2])); p = s.tap(ADMIN, s.find(p, 'النصر')); s.assertIn('77,565 ل.س', p[1]); s.assertIn('$4,822.71', p[1]); s.assertIn('دفعات: $8.20', p[1])
        p = s.tap(ADMIN, s.find(p, 'العملاء')); s.assertIn('أبو محمد · 12,350 ل.س + $12.50', str(p[2])); s.assertIn('خالص', str(p[2])); nxt = s.tap(ADMIN, s.find(p, 'التالي')); s.assertEqual(s.api.calls[-1][2]['offset'], 12)
        c = s.tap(ADMIN, s.find(p, 'أبو محمد')); s.assertIn('12,350 ل.س', c[1]); s.assertIn('غير محسوبة', c[1]); s.assertIn('&lt;عرض&gt;', c[1]); s.tap(ADMIN, s.find(c, 'PDF')); s.assertTrue(s.tg.docs[0][1].startswith(b'%PDF-')); s.assertEqual(s.tg.docs[0][0], ADMIN)
        if os.environ.get('PDF_OUT'): Path(os.environ['PDF_OUT']).write_bytes(s.tg.docs[0][1])
    def test_customer_of_a_phone_shop_with_short_ids(s): p = s.tap(ADMIN, 'bc:' + s.bot.books.ref('c' + C1) + ':0'); s.assertIn('أبو محمد', s.tap(ADMIN, s.find(p, 'سامر'))[1])
    def test_owner_comes_in_by_his_link_only(s):
        s.assertIn('غير مربوط', s.say(OWNER, '/start')[1]); t = s.enter(); p = s.say(OWNER, '/start ' + t); s.assertEqual(p[0], OWNER); s.assertIn('77,565', p[1]); s.assertNotIn('صاحبه', p[1]); s.assertNotIn('user:', str(p[2])); s.assertNotIn('pstore:', str(p[2])); s.assertNotIn('دخول', str(p[2])); s.assertNotIn('المحلات', str(p[2]))
        s.assertIn('مستعمل', s.say(STRANGER, '/start ' + t)[1]); c = s.tap(OWNER, s.find(p, 'العملاء')); c = s.tap(OWNER, s.find(c, 'أبو محمد')); s.assertIn('أبو محمد', c[1]); s.tap(OWNER, s.find(c, 'PDF')); s.assertEqual(s.tg.docs[-1][0], OWNER)
        for w in ('آخر المشتريات', 'آخر الدفعات'): s.assertIn(w, s.tap(OWNER, s.find(p, w))[1])
    def test_nobody_else_reaches_the_administration(s):
        s.say(OWNER, '/start ' + s.enter()); n = len(s.api.calls)
        for d in ('users:0', 'wallets:0', 'code', 'bk', 'bk:h', 'bh:1:1', 'more', 'bw:1', 'bi:1:1', 'by:1:1', 'bx:1:1', 'settings', 'partners', 'debtor_upload', 'backup:make', 'user:' + C1, '', 'zz'):
            for who in (OWNER, STRANGER): s.assertIsNone(s.tap(who, d), d)
        s.assertEqual(len(s.api.calls), n); s.say(OWNER, '500'); s.say(OWNER, '/admin'); s.assertFalse([c for c in s.api.calls if c[0] == ADMIN and c[1].startswith('admin:')][0:] and [c for c in s.api.calls[n:] if str(c[1]).startswith('admin:')])
        s.assertIsNone(s.say(OWNER, '/start', chat=-5, type='group'))
    def test_a_shop_is_one_page(s):
        p = s.tap(ADMIN, 'bk'); s.assertIn('المحلات</b>: 2', p[1]); s.assertIn('محل &lt;الهاتف&gt;</b> · صاحبه رعد', p[1]); q = s.tap(ADMIN, s.find(p, 'النصر')); s.assertIn('صاحبه: أبو &lt;يامن&gt;', q[1]); s.assertIn('شركاؤه 2: محمود، شريك 2', q[1]); s.assertIn('user:' + C1, str(q[2])); s.assertIn('pstore:' + SHOP[1:], str(q[2]))
    def test_a_trial_is_put_aside_and_comes_back(s):
        p = s.tap(ADMIN, 'bk'); q = s.tap(ADMIN, s.find(p, 'تجريبي')); s.assertIn('لم يُفعّل', q[1]); a = s.tap(ADMIN, s.find(q, 'مع التجارب')); s.assertNotIn('كود تجريبي', str(a[2])); h = s.tap(ADMIN, s.find(a, 'التجارب (1)')); q = s.tap(ADMIN, s.find(h, 'تجريبي')); h = s.tap(ADMIN, s.find(q, 'أعده')); s.assertIn('لا توجد تجارب', h[1]); s.assertIn('كود تجريبي', str(s.tap(ADMIN, 'bk')[2]))
    def test_search(s):
        p = s.tap(ADMIN, 'bk'); p = s.tap(ADMIN, s.find(p, 'النصر')); s.tap(ADMIN, s.find(p, 'بحث')); p = s.say(ADMIN, 'أبو <محمد>'); s.assertEqual(s.api.calls[-1][2]['search'], 'أبو <محمد>'); s.assertIn('&lt;محمد&gt;', p[1]); s.tap(ADMIN, s.find(p, 'التالي')); s.assertEqual(s.api.calls[-1][2]['search'], 'أبو <محمد>')
        s.say(OWNER, '/start ' + s.enter()); s.tap(OWNER, 'bf:0'); s.say(OWNER, 'سامر'); s.assertEqual(s.api.calls[-1][:2], (OWNER, 'customers'))
    def test_a_link_is_taken_away(s):
        s.say(OWNER, '/start ' + s.enter()); p = s.tap(ADMIN, 'bw:' + s.bot.books.ref(SHOP)); q = s.tap(ADMIN, s.find(p, 'إلغاء')); s.assertTrue(s.api.links); s.tap(ADMIN, s.find(q, 'نعم')); s.assertIn('غير مربوط', s.say(OWNER, '/start')[1])
    def test_old_button_and_no_network(s):
        s.assertIn('من جديد', s.tap(ADMIN, 'bs:ffff')[1]); s.api.book = lambda *a: {'ok': False, 'error': 'NET'}; s.assertIn('جرّب', s.tap(ADMIN, 'bk')[1])
    def test_after_a_restart_buttons_still_work(s):
        p = s.tap(ADMIN, 'bk'); s.bot = bot.AdminBot(s.tg, s.api, s.db, ADMIN); s.assertIn('77,565', s.tap(ADMIN, s.find(p, 'النصر'))[1])
if __name__ == '__main__': unittest.main(verbosity=0)
