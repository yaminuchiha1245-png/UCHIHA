"""The Syrian pound and the conversion, against a throw-away PostgreSQL only (DEBT_TEST_DATABASE_URL)."""
import json, os, subprocess, uuid
from concurrent.futures import ThreadPoolExecutor
URL = os.environ['DEBT_TEST_DATABASE_URL']; assert '127.0.0.1' in URL or 'localhost' in URL
STORE, OWNER, PARTNER, STRANGER = '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003'
q = lambda v: 'null' if v is None else "'" + str(v).replace("'", "''") + "'"
def sql(text, ok=True):
    r = subprocess.run(['psql', URL, '-X', '-v', 'ON_ERROR_STOP=1', '-Atc', text], capture_output=True, text=True)
    assert not ok or not r.returncode, r.stderr
    return r
def as_user(body, user=OWNER, level='READ COMMITTED', slow=False):
    return f"begin isolation level {level}; set local request.jwt.claims={q(json.dumps({'sub': user}))}; set local role authenticated; " + ('select count(*) from public.transactions; select pg_sleep(0.3); ' if slow else '') + body + (' select pg_sleep(0.35);' if slow else '') + ' commit;'
def no(body, why, user=OWNER):
    r = sql(as_user(body, user), ok=False); assert r.returncode and why in r.stderr, r.stderr or 'was accepted'
def buy(c, amount, cur, at='2026-12-01', user=OWNER):
    t = str(uuid.uuid4()); sql(as_user(f"insert into public.transactions(id,store_id,customer_id,source_key,kind,original_currency,original_amount,usd_amount,recorded_by,created_at) values({q(t)},{q(STORE)},{q(c)},{q('t:' + t)},'purchase',{q(cur)},{amount},1,{q(user)},{q(at)});", user)); return t
def customer(**due):
    c = str(uuid.uuid4()); sql(f"insert into public.customers values({q(c)},{q(STORE)},'test',false)")
    for cur, v in due.items(): buy(c, v, cur)
    return c
def bal(c, cur): return float(sql(f"select balance from app_private.debt_replay_v195({q(STORE)},{q(c)},{q(cur)})").stdout)
def pay(c, amount, cur='SYP', rate=143, op=None, key=None):
    op = op or str(uuid.uuid4()); return f"select public.debt_record_payment_v196({q(STORE)},{q(c)},{q(op)},{q(key or 'entry:' + op)},{q(cur)},{amount},{'null' if rate is None else rate},'pin');"
def fx(c, amount, rate, usd, op=None): return f"select public.debt_convert_v196({q(STORE)},{q(c)},{q(op or uuid.uuid4())},{amount},{rate},{usd});"
count = lambda c, more='': int(sql(f"select count(*) from public.transactions where customer_id={q(c)} {more}").stdout)
n = 0
def ok(name, test=True):
    global n
    assert test, name
    n += 1; print('✓ ' + name)
def race(a, b, level='READ COMMITTED'):
    with ThreadPoolExecutor(2) as p: return list(p.map(lambda x: sql(as_user(x, level=level, slow=True), ok=False), [a, b]))

c = customer(SYP=20000, USD=5)
sql(as_user(pay(c, 5000))); ok('a payment in Syrian pounds comes off that debt alone', (bal(c, 'SYP'), bal(c, 'USD')) == (15000, 5))
row = sql(f"select usd_amount,rate_usd_syp from public.transactions where customer_id={q(c)} and kind='payment'").stdout.strip(); ok('with its worth in dollars at that rate', row == '34.9650|143')
no(pay(c, 15001), 'PAYMENT_EXCEEDS_DEBT'); ok('never more than what is owed')
op = str(uuid.uuid4()); sql(as_user(pay(c, 1000, op=op))); sql(as_user(pay(c, 1000, op=op))); ok('sent twice it counts once', bal(c, 'SYP') == 14000); no(pay(c, 999, op=op), 'PAYMENT_KEY_CONFLICT')
no(pay(c, 10, rate=None), 'PAYMENT_INVALID_AMOUNT'); no(pay(c, 10, rate=0), 'PAYMENT_INVALID_AMOUNT'); no(pay(c, 10, cur='TRY'), 'PAYMENT_INVALID_AMOUNT'); no(pay(c, 10, key='fx196:x:TRY'), 'PAYMENT_INVALID_AMOUNT'); ok('a missing rate, another currency and a borrowed key are refused')
sql(as_user(pay(c, 5, cur='USD', rate=None))); ok('dollars are paid without any other rate', bal(c, 'USD') == 0)
no(pay(c, 10), 'PAYMENT_NOT_AUTHORIZED', PARTNER); no(pay(c, 10), 'PAYMENT_NOT_AUTHORIZED', STRANGER); ok('whoever may not take payments cannot')
c = customer(SYP=100); r = race(pay(c, 60), pay(c, 60)); ok('two phones cannot take 60 each from 100', sum(x.returncode == 0 for x in r) == 1 and bal(c, 'SYP') == 40)

c = customer(TRY=400, USD=3, SYP=700); op = str(uuid.uuid4()); sql(as_user(fx(c, 400, 40, 10, op)))
ok('the Turkish balance becomes dollars, the Syrian one stays', (bal(c, 'TRY'), bal(c, 'USD'), bal(c, 'SYP')) == (0, 13, 700))
sql(as_user(fx(c, 400, 40, 10, op))); ok('the same conversion sent again is accepted and changes nothing', bal(c, 'USD') == 13 and count(c, "and source_key like 'fx196:%'") == 2)
no(fx(c, 400, 41, 9.76, op), 'FX_KEY_CONFLICT'); no(fx(c, 400, 40, 10), 'FX_STALE'); ok('a second conversion of the same money is refused')
c = customer(TRY=400); no(fx(c, 399, 40, 9.98), 'FX_STALE'); no(fx(c, 400, 40, 11), 'FX_INVALID'); no(fx(c, 400, 0, 10), 'FX_INVALID'); no(fx(c, 400, 40, 10), 'FX_UNAUTHORIZED', PARTNER); no(fx(c, 400, 40, 10), 'FX_UNAUTHORIZED', STRANGER); ok('another amount, a wrong sum, a zero rate, a partner and a stranger are refused', (bal(c, 'TRY'), count(c)) == (400, 1))
c = customer(TRY='1234.56'); sql(as_user(fx(c, 1234.56, 50.889680, 24.26))); ok('cents are rounded like the phone rounds them', (bal(c, 'TRY'), bal(c, 'USD')) == (0, 24.26))
for rows in ("source_key like 'fx196:%USD'", "source_key like 'fx196:%TRY'"):
    for change in ('is_deleted=true', 'original_amount=1', "original_currency='SYP'"):
        r = sql(as_user(f"update public.transactions set {change} where customer_id={q(c)} and {rows};"), ok=False); assert r.returncode, (rows, change)
ok('neither half of a conversion can be changed or deleted', count(c, 'and is_deleted') == 0)
sql(as_user(f"update public.transactions set description=description where customer_id={q(c)} and source_key like 'fx196:%USD';")); ok('an older phone that sends the row back unchanged is not refused')
for level in ('READ COMMITTED', 'REPEATABLE READ'):
    c = customer(TRY=400); r = race(fx(c, 400, 40, 10), fx(c, 400, 40, 10), level); ok('two phones converting at once: one conversion, ' + level.lower(), sum(x.returncode == 0 for x in r) == 1 and (bal(c, 'TRY'), bal(c, 'USD')) == (0, 10))
c = customer(TRY=400); v195 = f"select public.debt_record_payment_v195({q(STORE)},{q(c)},{q(uuid.uuid4())},{q('entry:' + c)},'TRY',100,40,'pin');"; r = race(fx(c, 400, 40, 10), v195); ok('a payment and a conversion at once: only one of them', sum(x.returncode == 0 for x in r) == 1 and (bal(c, 'TRY'), bal(c, 'USD')) in ((0, 10), (300, 0)))
c = customer(); ahead = sql("select clock_timestamp()+interval '2 minutes'").stdout.strip(); buy(c, 400, 'TRY', ahead); sql(as_user(fx(c, 400, 40, 10))); ok('a purchase from a phone whose clock runs ahead does not block it', (bal(c, 'TRY'), bal(c, 'USD')) == (0, 10))
sql(as_user(f"insert into public.products(store_id,name,price,currency) values({q(STORE)},'رز',5000,'SYP'); insert into public.invoices(store_id,total_syp) values({q(STORE)},5000); insert into public.invoice_items(currency) values('SYP');")); ok('products and invoices in Syrian pounds are accepted')
r = sql(as_user("insert into public.products(name,price,currency) values('x',1,'EUR');"), ok=False); ok('any other currency is still refused', r.returncode != 0)
sql(as_user(f"update public.transactions set original_amount=original_amount where customer_id={q(customer(SYP=5))};")); t = buy(c := customer(), 100, 'SYP'); sql(as_user(pay(c, 80))); no(f"update public.transactions set original_amount=50 where id={q(t)};", 'PAYMENT_WOULD_BECOME_INVALID'); ok('a purchase in Syrian pounds keeps what was paid on it')
print(f'{n} passed')
