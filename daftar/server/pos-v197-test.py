"""Shared sales, stock and cash, against a throw-away PostgreSQL only (DEBT_TEST_DATABASE_URL)."""
import json, os, subprocess, uuid
from concurrent.futures import ThreadPoolExecutor
URL = os.environ['DEBT_TEST_DATABASE_URL']; assert '127.0.0.1' in URL or 'localhost' in URL
STORE, OTHER = '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'
OWNER, PARTNER, STRANGER = ('30000000-0000-4000-8000-00000000000%d' % i for i in (1, 2, 3))
q = lambda v: 'null' if v is None else "'" + str(v).replace("'", "''") + "'"
new = lambda: str(uuid.uuid4())
def sql(text, ok=True):
    r = subprocess.run(['psql', URL, '-X', '-v', 'ON_ERROR_STOP=1', '-Atc', text], capture_output=True, text=True)
    assert not ok or not r.returncode, r.stderr
    return r
def as_user(body, user=OWNER, level='READ COMMITTED', slow=False):
    return f"begin isolation level {level}; set local request.jwt.claims={q(json.dumps({'sub': user}))}; set local role authenticated; {body}" + (' select pg_sleep(0.35);' if slow else '') + ' commit;'
def no(body, why, user=OWNER):
    r = sql(as_user(body, user), ok=False); assert r.returncode and why in r.stderr, r.stderr or 'was accepted'
def product(name, store=STORE):
    p = new(); sql(f"insert into public.products(id,store_id,barcode,name,price,currency) values({q(p)},{q(store)},{q(p[:12])},{q(name)},130,'SYP')"); return p
# The same insert the app makes through the REST service: a second time it becomes an update of every column sent.
def upsert(table, row):
    keys = list(row); return f"insert into public.{table}({','.join(keys)}) values({','.join(q(row[k]) for k in keys)}) on conflict(id) do update set {','.join(f'{k}=excluded.{k}' for k in keys)};"
def sale(items, **x):
    return {'id': new(), 'store_id': STORE, 'number': 1, 'sold_at': '2026-12-30T10:00:00Z', 'currency': 'SYP', 'amount': 260, 'note': '', 'person': '', 'items': json.dumps([dict({'n': 'x', 'u': 130, 'c': 'SYP', 't': 1}, **i) for i in items]), 'recorded_by_name': 'x', **x}
def move(p, n, kind='in', **x): return {'id': new(), 'store_id': STORE, 'product_id': p, 'kind': kind, 'quantity': n, 'moved_at': '2026-12-30T09:00:00Z', 'recorded_by_name': 'x', **x}
def left(p): r = sql(f"select quantity from public.pos_stock where product_id={q(p)}").stdout.strip(); return float(r) if r else None
one = lambda text: sql(text).stdout.strip()
n = 0
def ok(name, test=True):
    global n
    assert test, name
    n += 1; print('✓ ' + name)
def race(a, b, level='READ COMMITTED'):
    with ThreadPoolExecutor(2) as pool: return list(pool.map(lambda x: sql(as_user(x[0], x[1], level, slow=True), ok=False), [a, b]))

p, r = product('سكر'), product('رز')
sql(as_user(upsert('pos_moves', move(p, 20, cost=112, cost_currency='SYP')))); ok('goods taken in stand on the shelf', left(p) == 20)
ok('from then on they are counted, with the last price paid', one(f"select track_quantity,cost,cost_currency from public.products where id={q(p)}") == 't|112.0000|SYP')
s = sale([{'p': p, 'q': 2}, {'p': r, 'q': 1, 't': 0}, {'n': 'خبز', 'q': 1, 'u': 50}]); sql(as_user(upsert('pos_sales', s))); ok('a sale takes what is counted, and only that', left(p) == 18 and left(r) is None)
sql(as_user(upsert('pos_sales', s))); sql(as_user(upsert('pos_sales', s))); ok('sent three times it counts once', left(p) == 18 and one(f"select count(*) from public.pos_sales where id={q(s['id'])}") == '1')
m = move(p, 5); sql(as_user(upsert('pos_moves', m))); sql(as_user(upsert('pos_moves', m))); ok('goods sent twice come once', left(p) == 23)
for k, v in (('amount', 1), ('items', '[{"p":null,"q":1}]'), ('sold_at', '2026-12-29T10:00:00Z'), ('currency', 'USD'), ('counted', False), ('number', 9)): no(upsert('pos_sales', {**s, k: v}), 'POS_IMMUTABLE')
no(upsert('pos_moves', {**m, 'quantity': 50}), 'POS_IMMUTABLE'); ok('what was written stays as it was written', left(p) == 23)
sql(as_user(upsert('pos_sales', {**s, 'note': 'جارنا محمود'}))); ok('a note can be corrected', one(f"select note from public.pos_sales where id={q(s['id'])}") == 'جارنا محمود' and left(p) == 23)
sql(as_user(upsert('pos_sales', {**s, 'void_at': '2026-12-30T11:00:00Z', 'void_by_name': 'x'}))); ok('called off, the goods come back', left(p) == 25)
sql(as_user(upsert('pos_sales', {**s, 'void_at': '2026-12-30T12:00:00Z'}))); sql(as_user(upsert('pos_sales', s))); ok('once, and an older copy of it does not bring it back to life', left(p) == 25 and one(f"select void_at='2026-12-30T11:00:00Z' from public.pos_sales where id={q(s['id'])}") == 't')
v = sale([{'p': p, 'q': 3}], void_at='2026-12-30T10:05:00Z'); sql(as_user(upsert('pos_sales', v))); ok('one that was called off before it was sent takes nothing', left(p) == 25)
h = sale([{'p': p, 'q': 3}], counted=False); sql(as_user(upsert('pos_sales', h))); sql(as_user(upsert('pos_moves', move(p, 7, counted=False)))); ok('rows from before the shop was shared are history only', left(p) == 25)
sql(as_user(upsert('pos_sales', {**h, 'void_at': '2026-12-30T10:05:00Z'}))); ok('but one of them called off now puts its goods back', left(p) == 28); sql(as_user(upsert('pos_moves', move(p, -3, 'count', counted_to=25))))
sql(as_user(upsert('pos_sales', sale([{'p': p, 'q': 3}], counted=False, void_at='2026-12-30T10:05:00Z')))); ok('one that was already called off in those days does not', left(p) == 25)
o = product('طحين'); first, second = move(o, 12, 'open'), move(o, 9, 'open'); sql(as_user(upsert('pos_moves', first))); sql(as_user(upsert('pos_moves', second))); sql(as_user(upsert('pos_moves', second))); sql(as_user(upsert('pos_moves', first))); ok('two devices say how many there were: the first one counts', left(o) == 12)
o = product('برغل'); sql(as_user(upsert('pos_sales', sale([{'p': o, 'q': 1}])))); sql(as_user(upsert('pos_moves', move(o, 12, 'open')))); ok('sold elsewhere before that was said: both hold', left(o) == 11)
o = product('عدس'); x = race((upsert('pos_moves', move(o, 12, 'open')), OWNER), (upsert('pos_moves', move(o, 12, 'open')), OWNER)); ok('said twice at the same moment it counts once', left(o) == 12 and all(not i.returncode for i in x)); o = product('سمسم'); sql(as_user(upsert('pos_moves', move(o, 0, 'open')))); ok('none left is a number too', left(o) == 0)
sql(as_user(upsert('pos_sales', sale([{'p': p, 'q': 1}, {'p': p, 'q': 1.5}])))); ok('the same product twice on one bill, and half a kilo', left(p) == 22.5)
sql(as_user(upsert('pos_moves', move(p, -2.5, 'count', counted_to=20)))); ok('a count corrects the shelf', left(p) == 20)

sql(as_user(upsert('pos_sales', sale([{'p': p, 'q': 1}])), PARTNER)); sql(as_user(upsert('pos_moves', move(r, 6, cost=90, cost_currency='SYP')), PARTNER)); ok('a partner sells and takes goods in, also a product he may not edit', left(p) == 19 and left(r) == 6 and one(f"select track_quantity,cost from public.products where id={q(r)}") == 't|90.0000')
x = sql(as_user(f"update public.products set cost=1 where id={q(p)} returning id;", PARTNER)).stdout; ok('but he still cannot edit it himself', 'UPDATE 0' in x or p not in x)
sql(f"update public.store_members set can_delete_purchases=false where user_id={q(PARTNER)}")
a = sale([{'p': p, 'q': 1}]); sql(as_user(upsert('pos_sales', a))); no(upsert('pos_sales', {**a, 'void_at': '2026-12-30T11:00:00Z'}), 'POS_VOID_NOT_AUTHORIZED', PARTNER); ok('without the right to delete he cannot call off a sale of somebody else', left(p) == 18)
b = sale([{'p': p, 'q': 1}]); sql(as_user(upsert('pos_sales', b), PARTNER)); sql(as_user(upsert('pos_sales', {**b, 'void_at': '2026-12-30T11:00:00Z'}), PARTNER)); ok('his own, right after writing it, he can', left(p) == 18)
c = sale([{'p': p, 'q': 1}]); sql(as_user(upsert('pos_sales', c), PARTNER)); sql(f"alter table public.pos_sales disable trigger pos_sales_guard; update public.pos_sales set created_at=now()-interval '1 hour' where id={q(c['id'])}; alter table public.pos_sales enable trigger pos_sales_guard;"); no(upsert('pos_sales', {**c, 'void_at': '2026-12-30T11:00:00Z'}), 'POS_VOID_NOT_AUTHORIZED', PARTNER); ok('an hour later he cannot', left(p) == 17)
sql(f"update public.store_members set can_record_purchases=false where user_id={q(PARTNER)}"); no(upsert('pos_sales', sale([{'p': p, 'q': 1}])), 'row-level security', PARTNER); no(upsert('pos_moves', move(p, 5)), 'row-level security', PARTNER)
ok('who may not record sales cannot', left(p) == 17); box = lambda **x: {'id': new(), 'store_id': STORE, 'kind': 'out', 'currency': 'SYP', 'amount': 150, 'note': 'كهربا', 'moved_at': '2026-12-30T09:00:00Z', 'recorded_by_name': 'x', **x}
no(upsert('pos_cash', box()), 'row-level security', PARTNER); sql(f"update public.store_members set can_record_purchases=true where user_id={q(PARTNER)}"); d = box(); sql(as_user(upsert('pos_cash', d), PARTNER)); no(upsert('pos_cash', {**d, 'amount': 1}), 'POS_IMMUTABLE', PARTNER); sql(as_user(upsert('pos_cash', {**d, 'void_at': '2026-12-30T11:00:00Z'}), PARTNER)); ok('the cash box: written by whoever may, unchanged after, taken out by who wrote it', one(f"select void_at is not null from public.pos_cash where id={q(d['id'])}") == 't')

for t in ('pos_sales', 'pos_moves', 'pos_cash', 'pos_stock', 'products'): assert one(as_user(f"select count(*) from public.{t} where store_id={q(STORE)};", STRANGER)).split('\n')[-2] == '0' if False else sql(as_user(f"select count(*) from public.{t} where store_id={q(STORE)};", STRANGER)).stdout.split('\n')[-3].strip() == '0', t
ok('another shop sees none of it'); foreign = product('غريب', OTHER); no(upsert('pos_moves', move(foreign, 5)), 'POS_OTHER_STORE'); no(upsert('pos_sales', {**sale([{'p': p, 'q': 1}]), 'store_id': OTHER}), 'row-level security'); sql(as_user(upsert('pos_sales', sale([{'p': foreign, 'q': 4}])))); ok('nor can one shop touch the goods of another', left(foreign) is None)
no(f"update public.pos_stock set quantity=999 where product_id={q(p)};", 'permission denied'); no(f"insert into public.pos_stock(product_id,store_id,quantity) values({q(r)},{q(STORE)},5);", 'permission denied'); no(f"delete from public.pos_sales where id={q(s['id'])};", 'permission denied'); ok('the shelf cannot be written directly, and nothing can be deleted', left(p) == 17)
x = sql(f"set role anon; select count(*) from public.pos_sales;", ok=False); ok('nobody reads it without signing in', x.returncode and 'permission denied' in x.stderr)
no(upsert('pos_sales', sale([{'p': p, 'q': 1}], sold_at='2035-01-01T00:00:00Z')), 'POS_BAD_TIME'); no(upsert('pos_sales', sale([])), 'check constraint'); no(upsert('pos_sales', sale([{'p': p, 'q': 1}], amount=-5)), 'check constraint'); no(upsert('pos_sales', sale([{'p': p, 'q': 1}], currency='EUR')), 'check constraint'); ok('a wrong clock, an empty bill, less than nothing and another money are refused')
sql(as_user(upsert('pos_sales', sale([{'p': 'not-an-id', 'q': 1}, {'p': p, 'q': 'many'}, {'q': 2}])))); ok('nonsense inside a bill moves nothing', left(p) == 17)
sql(as_user(upsert('pos_sales', sale([{'p': p, 'q': 1}], customer_id=new())))); ok('a customer that is not known here is left out, the sale stays', left(p) == 16)

for level in ('READ COMMITTED', 'REPEATABLE READ'):
    before = left(p); out = race((upsert('pos_sales', sale([{'p': p, 'q': 1}, {'p': r, 'q': 1}])), OWNER), (upsert('pos_sales', sale([{'p': r, 'q': 1}, {'p': p, 'q': 2}])), PARTNER), level); done = sum(x.returncode == 0 for x in out)
    ok('two devices selling the same goods at once: nothing is lost and nothing blocks, ' + level.lower(), 'deadlock' not in ''.join(x.stderr for x in out) and (done == 2 and left(p) == before - 3 if level == 'READ COMMITTED' else done >= 1))
same = sale([{'p': p, 'q': 1}]); before = left(p); race((upsert('pos_sales', same), OWNER), (upsert('pos_sales', same), OWNER)); ok('one sale sent twice at the same moment counts once', left(p) == before - 1)
old = one(f"select cost,track_quantity,category from public.products where id={q(p)}"); bar = one(f"select barcode from public.products where id={q(p)}")
sql(as_user(f"insert into public.products(name,price,currency,active,updated_at,store_id,barcode,created_by_name) values('سكر ناعم',140,'SYP',true,now(),{q(STORE)},{q(bar)},'x') on conflict(store_id,barcode) do update set name=excluded.name,price=excluded.price,currency=excluded.currency,active=excluded.active,updated_at=excluded.updated_at,created_by_name=excluded.created_by_name;")); ok('an older phone that edits the price leaves the rest alone', one(f"select cost,track_quantity,category from public.products where id={q(p)}") == old and one(f"select price from public.products where id={q(p)}") == '140')
sql(as_user(f"update public.products set price=141,updated_at='2020-01-01' where id={q(p)};")); ok('a phone with a wrong clock does not hide its change from the others', one(f"select price=141 and updated_at>now()-interval '1 minute' from public.products where id={q(p)}") == 't')
total = one(f"select (select coalesce(sum(quantity),0) from public.pos_moves where product_id={q(p)} and counted)-(select coalesce(sum((i->>'q')::numeric),0) from public.pos_sales s, jsonb_array_elements(s.items) i where i->>'p'={q(p)} and i->>'t'='1' and i->>'q'~'^[0-9.]+$' and s.counted and s.void_at is null)+(select coalesce(sum((i->>'q')::numeric),0) from public.pos_sales s, jsonb_array_elements(s.items) i where i->>'p'={q(p)} and not s.counted and s.id={q(h['id'])})"); ok('after all of it the shelf is exactly what came in less what was sold', float(total) == left(p))
ok('the other devices hear of it at once', one("select string_agg(tablename,',' order by tablename) from pg_publication_tables where pubname='supabase_realtime' and tablename like 'pos_%'") == 'pos_cash,pos_sales,pos_stock')
print(f'{n} passed')
