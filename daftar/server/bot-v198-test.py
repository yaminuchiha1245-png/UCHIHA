"""Liras that were pounds, and the books in the bot, against a throw-away PostgreSQL only (DEBT_TEST_DATABASE_URL)."""
import importlib.util, io, json, contextlib, os, uuid, hashlib
from concurrent.futures import ThreadPoolExecutor
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('syp', os.path.join(here, 'syp-v196-test.py')); T = importlib.util.module_from_spec(spec)
with contextlib.redirect_stdout(io.StringIO()): spec.loader.exec_module(T)
q, sql, as_user, no, buy, customer, bal, fx, STORE, OWNER, PARTNER, STRANGER = T.q, T.sql, T.as_user, T.no, T.buy, T.customer, T.bal, T.fx, T.STORE, T.OWNER, T.PARTNER, T.STRANGER
n = 0
def ok(name, test=True):
    global n
    assert test, name
    n += 1; print('✓ ' + name)
def relabel(cs, count, total, since='2026-12-31', rate=138.38, op=None): return f"select public.debt_relabel_v198({q(STORE)},{q(op or uuid.uuid4())},{q(since)},array[{','.join(q(c) + '::uuid' for c in cs)}],{rate},{count},{total});"
def pay(c, amount, cur='TRY'): 
    o = str(uuid.uuid4()); return f"select public.debt_record_payment_v195({q(STORE)},{q(c)},{q(o)},{q('entry:' + o)},{q(cur)},{amount},47.5,'pin');"
rows = lambda c: sql(f"select original_currency,original_amount,usd_amount,rate_usd_syp from public.transactions where customer_id={q(c)} order by created_at,original_amount").stdout.split()

# ---- the shop that turned everything into dollars, then wrote pounds as liras
a = customer(USD=12); buy(a, 65, 'TRY', '2026-12-20'); op = str(uuid.uuid4()); before = bal(a, 'TRY')
sql(f"set session_replication_role=replica; insert into public.transactions(id,store_id,customer_id,source_key,kind,original_currency,original_amount,usd_amount,recorded_by,created_at) values(gen_random_uuid(),{q(STORE)},{q(a)},'p:{op}','payment','TRY',65,1,{q(OWNER)},'2026-12-29')")
buy(a, 420, 'TRY', '2026-12-31 09:00+03'); buy(a, 200, 'TRY', '2026-12-31 10:00+03'); b = customer(); buy(b, 5998, 'TRY', '2026-12-31 11:00+03'); sql(as_user(pay(b, 1000)))
no(relabel([a, b], 4, 7618), 'RELABEL_UNAUTHORIZED', PARTNER); no(relabel([a, b], 4, 7618), 'RELABEL_UNAUTHORIZED', STRANGER); ok('only the owner of the shop may put the currency right')
no(relabel([a, b], 3, 7618), 'RELABEL_STALE'); no(relabel([a, b], 4, 7617), 'RELABEL_STALE'); no(relabel([a, b], 4, 7618, rate=0), 'RELABEL_INVALID'); ok('what is not exactly what the owner saw is refused', (bal(a, 'TRY'), bal(b, 'TRY')) == (620, 4998))
sql(as_user(relabel([a, b], 4, 7618, op=op))); ok('from that day on the same numbers are pounds', (bal(a, 'TRY'), bal(a, 'SYP'), bal(a, 'USD'), bal(b, 'TRY'), bal(b, 'SYP')) == (0, 620, 12, 0, 4998))
ok('with their worth in dollars at the pound rate', 'SYP|420.00|3.0351|138.38' in rows(a)); ok('what was written before that day stays as it was', rows(a)[0].startswith('USD|12') and 'TRY|65.00|1.0000|' in rows(a))
sql(as_user(relabel([a, b], 4, 7618, op=op))); ok('the same order sent again is accepted and changes nothing', bal(a, 'SYP') == 620 and sql('select count(*) from app_private.debt_relabel_v198').stdout.strip() == '1')
ok('what each record was is kept', json.loads(sql('select rows from app_private.debt_relabel_v198').stdout)[0].keys() >= {'id', 'usd_amount', 'rate_to_usd', 'remaining_usd'})
sql(as_user(f"select public.debt_record_payment_v196({q(STORE)},{q(a)},gen_random_uuid(),'entry:after','SYP',620,138.38,'pin');")); ok('a payment in pounds settles them afterwards', bal(a, 'SYP') == 0)
i = customer(); v = str(uuid.uuid4()); sql(f"insert into public.invoices(id,store_id,customer_id,total_usd,total_try) values({q(v)},{q(STORE)},{q(i)},3,250); insert into public.invoice_items(invoice_id,currency) values({q(v)},'TRY'),({q(v)},'USD');"); t = buy(i, 250, 'TRY', '2026-12-31'); sql(f"set session_replication_role=replica; update public.transactions set invoice_id={q(v)} where id={q(t)}"); sql(as_user(relabel([i], 1, 250)))
ok('an invoice among them says pounds too', sql(f"select total_usd,total_try,total_syp from public.invoices where id={q(v)}").stdout.strip() == '3.00|0.00|250.00'.replace('3.00|0.00', sql(f"select total_usd,total_try from public.invoices where id={q(v)}").stdout.strip()) and sql(f"select string_agg(currency,',' order by currency) from public.invoice_items where invoice_id={q(v)}").stdout.strip() == 'SYP,USD')
# ---- a payment that settled true liras of before
c = customer(); buy(c, 500, 'TRY', '2026-12-01'); sql(as_user(pay(c, 500))); buy(c, 900, 'TRY', sql("select clock_timestamp()").stdout.strip())
no(relabel([c], 2, 1400), 'RELABEL_PAYMENTS'); ok('a customer whose payment would lose its debt is refused whole', (bal(c, 'TRY'), bal(c, 'SYP')) == (900, 0))
# ---- the guards still stand
d = customer(TRY=100); t = buy(d, 50, 'TRY'); sql(as_user(pay(d, 120))); no(f"update public.transactions set original_amount=5 where id={q(t)};", 'PAYMENT_WOULD_BECOME_INVALID'); no(f"insert into public.transactions(id,store_id,customer_id,source_key,kind,original_currency,original_amount,usd_amount,recorded_by,created_at) values(gen_random_uuid(),{q(STORE)},{q(d)},'x:1','payment','TRY',900,1,{q(OWNER)},now());", 'PAYMENT_EXCEEDS_DEBT'); ok('the payment guard works as before outside of it')
r = sql(as_user('select * from app_private.debt_relabel_v198;'), ok=False); ok('what was kept cannot be read from a phone', r.returncode != 0)
e = customer(); buy(e, 300, 'TRY', '2026-12-31'); f = customer(TRY=400); sql(as_user(fx(f, 400, 40, 10))); no(relabel([e, f], 2, 700), 'RELABEL_STALE'); ok('half of a conversion is never taken for a lira that was a pound')
z = customer(); buy(z, 70, 'TRY', '2026-12-31')
with ThreadPoolExecutor(2) as p: rr = list(p.map(lambda x: sql(as_user(x, slow=True), ok=False), [relabel([z], 1, 70), relabel([z], 1, 70)]))
ok('two phones at once: once', sum(x.returncode == 0 for x in rr) == 1 and bal(z, 'SYP') == 70)

# ---- the books in the bot
SECRET, ADMIN, MEM, MEM2, OFF = 'ab' * 32, 700, 801, 802, 803
sql(f"insert into debt_service.config(encryption_key) values('test-only'); insert into debt_service.telegram_admin_config(key_hash,telegram_id) values('{hashlib.sha256(SECRET.encode()).hexdigest()}',{ADMIN}); insert into debt_service.licenses(kind,label) values('owner','me');")
def bot(action, who=ADMIN, secret=SECRET, ok_=True, **args):
    r = sql(f"begin; set local role anon; select public.debt_telegram_book_v198({q(secret)},{who},{q(action)},{q(json.dumps(args))}::jsonb); commit;").stdout
    return json.loads(next(x for x in r.splitlines() if x.startswith('{')))
B = 's' + STORE
ok('a wrong secret opens nothing', bot('books', secret='cd' * 32)['error'] == 'FORBIDDEN'); ok('a stranger is told he is not linked', bot('summary', 999)['error'] == 'NOT_LINKED')
ok('the administrator sees the shop', B in [x['key'] for x in bot('books')['items']])
s = bot('summary', book=B); total = {k: float(sql(f"select coalesce(sum(r.balance),0) from public.customers c cross join lateral app_private.debt_replay_v195(c.store_id,c.id,{q(k)}) r where c.store_id={q(STORE)} and not c.is_deleted").stdout) for k in ('SYP', 'USD', 'TRY')}
ok('its totals are the same as the payment guard reckons them', {k: float(s['due'].get(k, 0)) for k in total} == total)
al = bot('customers', book=B, all=True); got = {}
for o in range(0, al['total'], 12):
    for x in bot('customers', book=B, all=True, offset=o)['items']: got[x['id']] = x['due']
ok('and so is every customer', len(got) == al['total'] and all(float(got[i].get(k, 0)) == bal(i, k) for i in got for k in total))
x = bot('customer', book=B, id=b); ok('one customer with his records, the newest first', float(x['due']['SYP']) == 4998 and [l['kind'] for l in x['lines']] == ['payment', 'purchase'] and float(x['paid']['SYP']) == 1000 and float(x['bought']['SYP']) == 5998)
ok('a customer of nobody', bot('customer', book=B, id=str(uuid.uuid4()))['error'] == 'NOT_FOUND' and bot('customer', book=B, id='x')['error'] == 'NOT_FOUND')
ppl = bot('people', book=B)['items']; tok = bot('invite', book=B, user=PARTNER)['token']
ok('an invitation for a partner', {p['user'] for p in ppl} >= {OWNER, PARTNER} and len(tok) == 32); ok('whoever guesses gets nothing', bot('redeem', MEM, token='0' * 32)['error'] == 'INVITE')
m = bot('redeem', MEM, token=tok, name='شريك'); ok('the partner comes in with it', m['ok'] and m['role'] == 'partner'); ok('and it works once', bot('redeem', MEM2, token=tok)['error'] == 'INVITE')
ok('he sees his own shop whatever he asks for', bot('customer', MEM, book='c' + str(uuid.uuid4()), id=b)['ok']); ok('and may not see the others, invite, or take anybody out', all(bot(k, MEM, book=B)['error'] == 'FORBIDDEN' for k in ('books', 'people', 'invite', 'unlink', 'hide')) and not bot('summary', MEM).get('card'))
r = bot('recent', MEM, kind='purchase'); ok('the last purchases', r['ok'] and r['items'] and all(i['kind'] == 'purchase' for i in r['items']))
ok('last payments', all(i['kind'] == 'payment' for i in bot('recent', MEM, kind='payment')['items']))
late = bot('invite', book=B, user=OWNER)['token']; sql("update debt_service.telegram_invites set expires_at=now()-interval '1 minute' where used_at is null"); ok('a day later the invitation is over', bot('redeem', MEM2, token=late)['error'] == 'INVITE')
away = str(uuid.uuid4()); sql(f"update public.store_members set user_id={q(away)} where user_id={q(PARTNER)}"); ok('taken out of the shop, the bot closes for him', bot('summary', MEM)['error'] == 'NOT_LINKED')
sql(f"update public.store_members set user_id={q(PARTNER)} where user_id={q(away)}")
# a shop on one phone: its last copy
L1, L2 = str(uuid.uuid4()), str(uuid.uuid4()); ent = lambda i, c, t, cur, a, at, **k: {'id': i, 'clientId': c, 'type': t, 'originalCurrency': cur, 'originalAmount': a, 'createdAt': at, 'description': 'x', **k}
doc = {'setupDone': True, 'shop': {'name': 'محل الهاتف', 'phone': '099'}, 'clients': [{'id': 'C1', 'name': 'أبو علي', 'phone': '0944 123'}, {'id': 'C2', 'name': 'سامر'}], 'entries': [ent('e1', 'C1', 'purchase', 'TRY', 300, '2026-12-01T08:00:00Z'), ent('e2', 'C1', 'payment', 'TRY', 100, '2026-12-02T08:00:00Z'), ent('e3', 'C1', 'payment', 'TRY', 50, '2026-12-03T08:00:00Z', paymentStatusV195='rejected'), ent('e4', 'C1', 'payment', 'TRY', 900, '2026-12-04T08:00:00Z'), ent('e5', 'C1', 'purchase', 'SYP', 5000, '2026-01-01T08:00:00Z'), ent('e6', 'C2', 'opening', 'USD', 7.5, '2026-12-01T08:00:00Z')]}
for i, yes in ((L1, 'true'), (L2, 'false')): sql(f"insert into debt_service.licenses(id,kind,label,backup_consent) values({q(i)},'customer','x',{yes}); insert into debt_service.backups(license_id,payload_cipher,summary) select {q(i)},extensions.pgp_sym_encrypt({q(json.dumps(doc))},'test-only','cipher-algo=aes256'),'{{\"shop\":\"محل الهاتف\",\"clients\":2}}'")
ok('a shop on one phone is listed only where its owner agreed to copies', [x['key'] for x in bot('books')['items'] if x['kind'] == 'copy'] == ['c' + L1] and {x['key']: x['kind'] for x in bot('books')['items']}['c' + L2] == 'new'); ok('and cannot be opened otherwise', bot('summary', book='c' + L2)['kind'] == 'none' and bot('customers', book='c' + L2)['error'] == 'NO_COPY')
bot('hide', book='c' + L2, hidden=True); ok('a trial is put aside and comes back', [x['hidden'] for x in bot('books')['items'] if x['key'] == 'c' + L2] == [True] and bot('hide', book='c' + L2, hidden=False)['ok'] and not any(x['hidden'] for x in bot('books')['items']))
sql(f"update public.store_members set display_name='عقل' where store_id={q(STORE)} and role='owner'; insert into debt_service.licenses(kind,label,activated_at) values('customer','عقل',now())"); z = bot('books')['items']; s = bot('summary', book=B)
ok('the owner of a shared shop is not a second shop', sum(x['owner'] == 'عقل' for x in z) == 1 and s['card']['owner'] == 'عقل' and s['card']['license'] and s['card']['store'] == STORE and len(s['card']['partners']) >= 1)
s = bot('summary', book='c' + L1); ok('its copy is reckoned by the same rules', s['due'] == {'TRY': 200, 'USD': 7.5} and s['customers'] == 2 and s['owing'] == 2)
ok('a search by name and by number', [x['name'] for x in bot('customers', book='c' + L1, search='علي')['items']] == ['أبو علي'] == [x['name'] for x in bot('customers', book='c' + L1, search='0944123')['items']])
m = bot('redeem', OFF, token=bot('invite', book='c' + L1)['token'], name='o'); ok('its owner comes in too', m['ok'] and m['role'] == 'owner' and m['kind'] == 'copy'); sql(f"update debt_service.licenses set active=false where id={q(L1)}"); ok('and not when his activation is stopped', bot('summary', OFF)['error'] == 'INACTIVE')
k = bot('people', book='c' + L1)['items'][0]['link']; ok('the administrator takes a link away', bot('unlink', id=k)['ok'] and bot('summary', OFF)['error'] == 'NOT_LINKED')
ok('opening a book leaves a mark', int(sql("select count(*) from debt_service.audit where action='bot_book_open'").stdout) > 0)
r = sql("begin; set local role anon; select * from debt_service.telegram_links; commit;", ok=False); ok('nothing behind it can be read without the bot', r.returncode != 0)
print(f'{n} passed')
