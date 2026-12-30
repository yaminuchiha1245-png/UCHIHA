-- Daftar 2.1: cash sales, goods in and out, and the cash box, shared between the devices of one shop.
-- Run after syp-v196.sql. It adds four tables and five columns on products, with their rules. No existing row is changed,
-- nothing that exists is taken away, and versions 1.5.39 and 2.0 keep working as they do now.
set local lock_timeout = '5s';

-- ---- what a product costs the shop, its group, and whether somebody counts it ----
alter table public.products
  add column if not exists category text not null default '',
  add column if not exists cost numeric(18,4),
  add column if not exists cost_currency text,
  add column if not exists min_quantity numeric(18,3),
  add column if not exists track_quantity boolean not null default false;
alter table public.products drop constraint if exists products_goods_check;
alter table public.products add constraint products_goods_check check (
  length(category)<=60 and (cost is null or cost>=0) and (min_quantity is null or min_quantity>=0)
  and (cost_currency is null or cost_currency in ('USD','TRY','SYP')));

-- ---- how many are left: written by the rules below alone, read by the shop ----
-- Kept apart from products, so that a sale does not make every older phone read the whole list of goods again.
create table if not exists public.pos_stock (
  product_id uuid primary key references public.products(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  quantity numeric(18,3) not null default 0,
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists pos_stock_store_time on public.pos_stock(store_id,updated_at);

-- ---- money taken at once ----
-- items: [{p product, n name, b barcode, u price of one, c currency, q how many, k cost of one, kc its currency, t 1 when it is counted}]
create table if not exists public.pos_sales (
  id uuid primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  number integer not null default 0 check (number>=0),
  sold_at timestamptz not null,
  currency text not null check (currency in ('USD','TRY','SYP')),
  amount numeric(18,2) not null check (amount>=0 and amount<1e15),
  note text not null default '' check (length(note)<=200),
  person text not null default '' check (length(person)<=200),
  customer_id uuid references public.customers(id) on delete set null,
  items jsonb not null check (jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 400 and length(items::text)<=200000),
  rate_usd_syp numeric(18,6), rate_usd_try numeric(18,6),
  counted boolean not null default true,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_by_name text not null default '' check (length(recorded_by_name)<=120),
  void_at timestamptz,
  void_by_name text not null default '' check (length(void_by_name)<=120),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists pos_sales_store_time on public.pos_sales(store_id,updated_at);
create index if not exists pos_sales_store_sold on public.pos_sales(store_id,sold_at);

-- ---- goods in, counted, given on somebody's account, or back on the shelf ----
create table if not exists public.pos_moves (
  id uuid primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  kind text not null check (kind in ('open','in','count','sale','void')),
  quantity numeric(18,3) not null check (quantity>-1e9 and quantity<1e9),
  counted boolean not null default true,
  counted_to numeric(18,3),
  cost numeric(18,4) check (cost is null or cost>=0),
  cost_currency text check (cost_currency is null or cost_currency in ('USD','TRY','SYP')),
  note text not null default '' check (length(note)<=200),
  ref text not null default '' check (length(ref)<=80),
  moved_at timestamptz not null,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_by_name text not null default '' check (length(recorded_by_name)<=120),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists pos_moves_store_time on public.pos_moves(store_id,updated_at);

-- ---- money put in the box or taken out of it ----
create table if not exists public.pos_cash (
  id uuid primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  kind text not null check (kind in ('open','in','out','back')),
  currency text not null check (currency in ('USD','TRY','SYP')),
  amount numeric(18,2) not null check (amount>=0 and amount<1e15),
  note text not null default '' check (length(note)<=200),
  ref text not null default '' check (length(ref)<=80),
  moved_at timestamptz not null,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_by_name text not null default '' check (length(recorded_by_name)<=120),
  void_at timestamptz,
  void_by_name text not null default '' check (length(void_by_name)<=120),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists pos_cash_store_time on public.pos_cash(store_id,updated_at);

-- ---- who may read and write ----
alter table public.pos_stock enable row level security;
alter table public.pos_sales enable row level security;
alter table public.pos_moves enable row level security;
alter table public.pos_cash enable row level security;
revoke all on public.pos_stock, public.pos_sales, public.pos_moves, public.pos_cash from public, anon, authenticated;
grant select on public.pos_stock to authenticated;
grant select, insert, update on public.pos_sales, public.pos_moves, public.pos_cash to authenticated;

drop policy if exists pos_stock_select_members on public.pos_stock;
create policy pos_stock_select_members on public.pos_stock for select to authenticated using (app_private.is_store_member(store_id));

drop policy if exists pos_sales_select_members on public.pos_sales;
create policy pos_sales_select_members on public.pos_sales for select to authenticated using (app_private.is_store_member(store_id));
drop policy if exists pos_sales_insert_members on public.pos_sales;
create policy pos_sales_insert_members on public.pos_sales for insert to authenticated with check (app_private.member_can(store_id,'record_purchase'));
drop policy if exists pos_sales_update_members on public.pos_sales;
create policy pos_sales_update_members on public.pos_sales for update to authenticated
  using (app_private.member_can(store_id,'record_purchase')) with check (app_private.member_can(store_id,'record_purchase'));

drop policy if exists pos_moves_select_members on public.pos_moves;
create policy pos_moves_select_members on public.pos_moves for select to authenticated using (app_private.is_store_member(store_id));
drop policy if exists pos_moves_insert_members on public.pos_moves;
create policy pos_moves_insert_members on public.pos_moves for insert to authenticated with check (app_private.member_can(store_id,'record_purchase'));
-- Only so that the same row may be sent twice; the rule below lets nothing in it change.
drop policy if exists pos_moves_update_members on public.pos_moves;
create policy pos_moves_update_members on public.pos_moves for update to authenticated
  using (app_private.member_can(store_id,'record_purchase')) with check (app_private.member_can(store_id,'record_purchase'));

drop policy if exists pos_cash_select_members on public.pos_cash;
create policy pos_cash_select_members on public.pos_cash for select to authenticated using (app_private.is_store_member(store_id));
drop policy if exists pos_cash_insert_members on public.pos_cash;
create policy pos_cash_insert_members on public.pos_cash for insert to authenticated
  with check (app_private.member_can(store_id,'record_payment') or app_private.member_can(store_id,'record_purchase'));
drop policy if exists pos_cash_update_members on public.pos_cash;
create policy pos_cash_update_members on public.pos_cash for update to authenticated
  using (app_private.member_can(store_id,'record_payment') or app_private.member_can(store_id,'record_purchase'))
  with check (app_private.member_can(store_id,'record_payment') or app_private.member_can(store_id,'record_purchase'));

-- ---- a written row keeps what it says ----
-- The same row may arrive twice, a note may be corrected, and a sale may be called off once. Nothing else changes.
create or replace function app_private.pos_guard_v197()
returns trigger language plpgsql volatile security definer set search_path = ''
as $function$
declare
  was jsonb;
  will jsonb;
  at timestamptz;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='POS_NOT_AUTHORIZED'; end if;
  new.updated_at := clock_timestamp();
  at := case when tg_table_name='pos_sales' then (to_jsonb(new)->>'sold_at')::timestamptz else (to_jsonb(new)->>'moved_at')::timestamptz end;
  if tg_op='INSERT' then
    if at>clock_timestamp()+interval '2 days' or at<'2020-01-01' then raise exception using errcode='23514',message='POS_BAD_TIME'; end if;
    new.recorded_by := auth.uid();
    new.created_at := new.updated_at;
    if tg_table_name='pos_moves' then
      if not exists(select 1 from public.products p where p.id=new.product_id and p.store_id=new.store_id) then
        raise exception using errcode='23514',message='POS_OTHER_STORE';
      end if;
      -- Two devices may both say how many there were when the shop began to share: the first one counts.
      if new.kind='open' and new.counted then
        perform 1 from public.products p where p.id=new.product_id for update;
        new.counted := not exists(select 1 from public.pos_moves m where m.product_id=new.product_id and m.id<>new.id
          and m.counted and m.kind in ('open','in','count'));
      end if;
    elsif tg_table_name='pos_sales' then
      if new.customer_id is not null and not exists(select 1 from public.customers c where c.id=new.customer_id and c.store_id=new.store_id) then
        new.customer_id := null;
      end if;
    end if;
    return new;
  end if;
  new.recorded_by := old.recorded_by;
  new.created_at := old.created_at;
  if tg_table_name='pos_sales' then new.customer_id := old.customer_id;
  elsif tg_table_name='pos_moves' then
    if new.kind='open' then new.counted := old.counted; end if;
  end if;
  was := to_jsonb(old)-array['updated_at','note','person','void_at','void_by_name'];
  will := to_jsonb(new)-array['updated_at','note','person','void_at','void_by_name'];
  if was is distinct from will then raise exception using errcode='23514',message='POS_IMMUTABLE'; end if;
  if tg_table_name='pos_moves' then new.note := old.note; return new; end if;
  if old.void_at is not null then
    new.void_at := old.void_at;
    new.void_by_name := old.void_by_name;
  elsif new.void_at is not null then
    -- Whoever may delete, or the person who wrote it, right after writing it.
    if not (app_private.member_can(old.store_id,'delete_purchase')
      or old.recorded_by=auth.uid() and (tg_table_name='pos_cash' or old.created_at>clock_timestamp()-interval '15 minutes')) then
      raise exception using errcode='42501',message='POS_VOID_NOT_AUTHORIZED';
    end if;
  end if;
  return new;
end;
$function$;

-- ---- the shelf follows ----
create or replace function app_private.pos_shift_v197(p_store uuid, p_items jsonb, p_way integer)
returns void language sql volatile security definer set search_path = ''
as $function$
  -- In one order for everybody, so that two sales at once wait for each other instead of blocking each other.
  insert into public.pos_stock as s(product_id,store_id,quantity,updated_at)
  select p.id,p_store,p_way*sum((i.x->>'q')::numeric),clock_timestamp()
  from jsonb_array_elements(p_items) i(x)
  join public.products p on p.id::text=lower(i.x->>'p') and p.store_id=p_store
  where i.x->>'t'='1' and (i.x->>'q')~'^-?[0-9]{1,9}(\.[0-9]+)?$'
  group by p.id order by p.id
  on conflict(product_id) do update set quantity=s.quantity+excluded.quantity,updated_at=clock_timestamp();
$function$;

create or replace function app_private.pos_sale_done_v197()
returns trigger language plpgsql volatile security definer set search_path = ''
as $function$
begin
  if tg_op='INSERT' then
    if new.counted and new.void_at is null then perform app_private.pos_shift_v197(new.store_id,new.items,-1); end if;
  elsif old.void_at is null and new.void_at is not null then
    -- Also one from before the shop was shared: its goods stand on the shelf again.
    perform app_private.pos_shift_v197(new.store_id,new.items,1);
  end if;
  return null;
end;
$function$;

create or replace function app_private.pos_move_done_v197()
returns trigger language plpgsql volatile security definer set search_path = ''
as $function$
begin
  if not new.counted then return null; end if;
  if new.quantity<>0 or new.kind in ('open','in','count') then
    insert into public.pos_stock as s(product_id,store_id,quantity,updated_at)
    values(new.product_id,new.store_id,new.quantity,clock_timestamp())
    on conflict(product_id) do update set quantity=s.quantity+excluded.quantity,updated_at=clock_timestamp();
  end if;
  -- A partner may take goods in without being allowed to edit products: from here on they are counted, and the last price paid is kept.
  if new.kind in ('open','in','count') then
    update public.products p set track_quantity=true,
      cost=case when new.kind='in' and new.cost>0 then new.cost else p.cost end,
      cost_currency=case when new.kind='in' and new.cost>0 then new.cost_currency else p.cost_currency end,
      updated_at=clock_timestamp()
    where p.id=new.product_id and p.store_id=new.store_id
      and (not p.track_quantity or new.kind='in' and new.cost>0 and (p.cost is distinct from new.cost or p.cost_currency is distinct from new.cost_currency));
  end if;
  return null;
end;
$function$;

-- ---- when goods and invoices changed is told by the server's clock ----
-- The phones ask for what changed since last time, and the clock of one phone may be wrong.
create or replace function app_private.touch_time_v197()
returns trigger language plpgsql volatile set search_path = ''
as $function$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$function$;
drop trigger if exists products_touch_v197 on public.products;
create trigger products_touch_v197 before insert or update on public.products for each row execute function app_private.touch_time_v197();
drop trigger if exists invoices_touch_v197 on public.invoices;
create trigger invoices_touch_v197 before insert or update on public.invoices for each row execute function app_private.touch_time_v197();

revoke all on function app_private.touch_time_v197(), app_private.pos_guard_v197(), app_private.pos_shift_v197(uuid,jsonb,integer),
  app_private.pos_sale_done_v197(), app_private.pos_move_done_v197() from public, anon, authenticated;

drop trigger if exists pos_sales_guard on public.pos_sales;
create trigger pos_sales_guard before insert or update on public.pos_sales for each row execute function app_private.pos_guard_v197();
drop trigger if exists pos_moves_guard on public.pos_moves;
create trigger pos_moves_guard before insert or update on public.pos_moves for each row execute function app_private.pos_guard_v197();
drop trigger if exists pos_cash_guard on public.pos_cash;
create trigger pos_cash_guard before insert or update on public.pos_cash for each row execute function app_private.pos_guard_v197();
drop trigger if exists pos_sales_done on public.pos_sales;
create trigger pos_sales_done after insert or update on public.pos_sales for each row execute function app_private.pos_sale_done_v197();
drop trigger if exists pos_moves_done on public.pos_moves;
create trigger pos_moves_done after insert on public.pos_moves for each row execute function app_private.pos_move_done_v197();

-- ---- seen on the other devices at once ----
do $$
declare t text;
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    foreach t in array array['pos_sales','pos_cash','pos_stock'] loop
      if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I',t);
      end if;
    end loop;
  end if;
end $$;
notify pgrst, 'reload schema';
