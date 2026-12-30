-- Daftar 2.0: the Syrian pound as a currency of the ledger, and turning a customer's Turkish balance into dollars.
-- Built on the change written for 1.5.40 (build/debt196/syp.sql on debt/syp-v196) with the same function names. Added here:
-- products and invoice lines in Syrian pounds, dollar payments in a shop that has no Turkish rate, and a conversion that is safe to send twice.
-- It adds and widens only. No existing row is changed, and versions 1.5.39 and older keep working as they do now.
set local lock_timeout = '5s';

-- ---- products and invoices ----
alter table public.invoices add column if not exists total_syp numeric(18,2) not null default 0;
alter table public.invoices drop constraint if exists invoices_total_syp_check;
alter table public.invoices add constraint invoices_total_syp_check check (total_syp >= 0);
alter table public.products drop constraint if exists products_currency_check;
alter table public.products add constraint products_currency_check check (currency in ('USD','TRY','SYP'));
alter table public.invoice_items drop constraint if exists invoice_items_currency_check;
alter table public.invoice_items add constraint invoice_items_currency_check check (currency in ('USD','TRY','SYP'));

-- ---- every new or changed ledger row ----
create or replace function app_private.debt_guard_transaction_v195()
returns trigger language plpgsql volatile security definer set search_path = ''
as $function$
declare
  existing public.transactions%rowtype;
  previous_state record;
  next_state record;
  currency text;
  latest_at timestamptz;
begin
  if auth.uid() is null or not app_private.is_store_member(new.store_id) then
    raise exception using errcode='42501',message='PAYMENT_NOT_AUTHORIZED';
  end if;
  if not exists(select 1 from public.customers c where c.id=new.customer_id and c.store_id=new.store_id and not c.is_deleted) then
    raise exception using errcode='23514',message='PAYMENT_CUSTOMER_MISMATCH';
  end if;
  if tg_op='INSERT' and not app_private.member_can(new.store_id,
      case when new.kind='payment' then 'record_payment' else 'record_purchase' end) then
    raise exception using errcode='42501',message='PAYMENT_NOT_AUTHORIZED';
  end if;
  if new.original_amount<0 or new.original_amount::text in ('NaN','Infinity','-Infinity') then
    raise exception using errcode='23514',message='PAYMENT_INVALID_AMOUNT';
  end if;
  if tg_op='UPDATE' then
    -- The two rows of a conversion belong together: neither can be changed or taken away alone.
    if old.source_key like 'fx196:%' and (new.is_deleted is distinct from old.is_deleted or new.original_amount is distinct from old.original_amount
      or new.original_currency is distinct from old.original_currency or new.source_key is distinct from old.source_key) then
      raise exception using errcode='23514',message='FX_IMMUTABLE';
    end if;
    if new.store_id<>old.store_id or new.customer_id<>old.customer_id or new.kind<>old.kind then
      raise exception using errcode='23514',message='PAYMENT_IMMUTABLE_SCOPE';
    end if;
    if new.original_amount is not distinct from old.original_amount
      and new.original_currency is not distinct from old.original_currency
      and new.is_deleted is not distinct from old.is_deleted
      and new.created_at is not distinct from old.created_at then return new; end if;
  end if;

  -- A real write, rather than an advisory/read lock, also makes REPEATABLE READ
  -- contenders fail serialization instead of validating an old MVCC snapshot.
  insert into app_private.debt_ledger_locks_v195 as locks(customer_id,store_id,revision)
    values(new.customer_id,new.store_id,1)
    on conflict(customer_id) do update set revision=locks.revision+1
    where locks.store_id=excluded.store_id;
  if not found then raise exception using errcode='23514',message='PAYMENT_CUSTOMER_MISMATCH'; end if;

  if tg_op='INSERT' then
    select t.* into existing from public.transactions t
    where t.id=new.id or (t.store_id=new.store_id and t.source_key=new.source_key)
    order by (t.id=new.id) desc limit 1;
    if found then
      if new.kind='payment' and (
        existing.store_id<>new.store_id or existing.customer_id<>new.customer_id
        or existing.kind<>new.kind or existing.original_currency<>new.original_currency
        or existing.original_amount<>new.original_amount
      ) then raise exception using errcode='23514',message='PAYMENT_KEY_CONFLICT'; end if;
      -- ON CONFLICT DO NOTHING in the RPC returns the original receipt.
      -- Old merge-upserts still pass through the existing immutable-update guard.
      return new;
    end if;
    if new.kind='payment' then
      if new.original_amount<=0 or new.original_currency not in ('USD','TRY','SYP') then
        raise exception using errcode='23514',message='PAYMENT_INVALID_AMOUNT';
      end if;
      select max(t.created_at) into latest_at from public.transactions t
      where t.store_id=new.store_id and t.customer_id=new.customer_id
        and t.original_currency=new.original_currency and not t.is_deleted;
      if new.created_at>clock_timestamp()+interval '5 minutes'
        or (latest_at is not null and new.created_at<latest_at) then
        raise exception using errcode='23514',message='PAYMENT_STALE_SNAPSHOT';
      end if;
      select * into previous_state from app_private.debt_replay_v195(new.store_id,new.customer_id,new.original_currency);
      if new.original_amount>previous_state.balance then
        raise exception using errcode='23514',message='PAYMENT_EXCEEDS_DEBT',
          detail=jsonb_build_object('available',previous_state.balance,'currency',new.original_currency)::text;
      end if;
    end if;
    return new;
  end if;

  -- Editing/removing a purchase must not invalidate an already valid payment.
  for currency in select distinct x from unnest(array[old.original_currency,new.original_currency]) x loop
    select * into previous_state from app_private.debt_replay_v195(old.store_id,old.customer_id,currency);
    select * into next_state from app_private.debt_replay_v195(new.store_id,new.customer_id,currency,old.id,to_jsonb(new));
    if exists(select 1 from unnest(next_state.invalid_ids) x where not(x=any(previous_state.invalid_ids))) then
      raise exception using errcode='23514',message='PAYMENT_WOULD_BECOME_INVALID';
    end if;
  end loop;
  return new;
end;
$function$;

-- ---- a payment in Syrian pounds, or in dollars when the shop has no Turkish rate ----
create or replace function public.debt_record_payment_v196(
  p_store uuid,p_customer uuid,p_operation_id uuid,p_source_key text,
  p_currency text,p_amount numeric,p_rate_usd_syp numeric,p_auth_method text
)
returns jsonb language plpgsql volatile security invoker set search_path = ''
as $function$
declare
  receipt public.transactions%rowtype;
  display text;
  invalid_receipts uuid[];
  usd numeric;
begin
  if auth.uid() is null or not app_private.member_can(p_store,'record_payment') then
    raise exception using errcode='42501',message='PAYMENT_NOT_AUTHORIZED';
  end if;
  if p_operation_id is null or p_source_key is null or btrim(p_source_key)='' or length(p_source_key)>160 or p_source_key like 'fx196:%'
    or p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity') or p_amount<=0 or p_amount<>round(p_amount,2)
    or p_currency is null or p_currency not in ('SYP','USD')
    or coalesce(p_rate_usd_syp,0)::text in ('NaN','Infinity','-Infinity') or coalesce(p_rate_usd_syp,0)<0
    or (p_currency='SYP' and coalesce(p_rate_usd_syp,0)<=0) then
    raise exception using errcode='23514',message='PAYMENT_INVALID_AMOUNT';
  end if;
  select t.* into receipt from public.transactions t
  where t.store_id=p_store and (t.id=p_operation_id or t.source_key=p_source_key) limit 1;
  if not found then
    usd := case when p_currency='USD' then p_amount else round(p_amount/p_rate_usd_syp,4) end;
    select m.display_name into display from public.store_members m where m.store_id=p_store and m.user_id=auth.uid();
    insert into public.transactions(id,store_id,customer_id,source_key,kind,description,
      original_currency,original_amount,usd_amount,rate_to_usd,rate_usd_syp,
      paid_from_row_usd,remaining_usd,recorded_by,recorded_by_name,auth_method,created_at,updated_at)
    values(p_operation_id,p_store,p_customer,p_source_key,'payment','دفعة',
      p_currency,p_amount,usd,case when p_currency='USD' then 1 else 1/p_rate_usd_syp end,nullif(p_rate_usd_syp,0),
      usd,0,auth.uid(),coalesce(display,''),left(coalesce(p_auth_method,'pin'),32),clock_timestamp(),clock_timestamp())
    on conflict do nothing returning * into receipt;
    if not found then
      select t.* into receipt from public.transactions t
        where t.store_id=p_store and (t.id=p_operation_id or t.source_key=p_source_key) limit 1;
    end if;
  end if;
  if receipt.id is null or receipt.customer_id<>p_customer or receipt.kind<>'payment'
    or receipt.original_currency<>p_currency or receipt.original_amount<>p_amount or receipt.is_deleted then
    raise exception using errcode='23514',message='PAYMENT_KEY_CONFLICT';
  end if;
  select invalid_ids into invalid_receipts from app_private.debt_replay_v195(p_store,p_customer,p_currency);
  if receipt.id=any(invalid_receipts) then raise exception using errcode='23514',message='PAYMENT_EXISTING_REVIEW'; end if;
  return to_jsonb(receipt);
end;
$function$;
revoke all on function public.debt_record_payment_v196(uuid,uuid,uuid,text,text,numeric,numeric,text) from public, anon;
grant execute on function public.debt_record_payment_v196(uuid,uuid,uuid,text,text,numeric,numeric,text) to authenticated;

-- ---- the whole Turkish balance of one customer becomes dollars, both rows or neither ----
create or replace function public.debt_convert_v196(
  p_store uuid,p_customer uuid,p_id uuid,p_amount numeric,p_rate numeric,p_usd numeric
)
returns boolean language plpgsql volatile security definer set search_path = ''
as $function$
declare
  actor text;
  due numeric;
  at timestamptz;
  done public.transactions%rowtype;
  label text;
  prefix text := 'fx196:'||p_id::text||':';
begin
  select m.display_name into actor from public.store_members m
    where m.store_id=p_store and m.user_id=auth.uid() and m.role='owner';
  if not found or auth.uid() is null or not exists(
    select 1 from public.customers c where c.id=p_customer and c.store_id=p_store and not c.is_deleted
  ) then raise exception using errcode='42501',message='FX_UNAUTHORIZED'; end if;
  if p_id is null or p_rate is null or p_amount is null or p_usd is null
    or not (p_rate between 0.000001 and 9999999.999999 and p_rate=round(p_rate,6))
    or not (p_amount between .01 and 99999999999999 and p_amount=round(p_amount,2))
    or p_usd<=0 or p_usd<>round(p_amount/p_rate,2)
  then raise exception using errcode='23514',message='FX_INVALID'; end if;
  -- The same lock the payment guard takes: two phones, or a payment and a conversion, go one after the other.
  insert into app_private.debt_ledger_locks_v195 as l(customer_id,store_id,revision)
    values(p_customer,p_store,1) on conflict(customer_id) do update set revision=l.revision+1
    where l.store_id=excluded.store_id;
  if not found then raise exception using errcode='42501',message='FX_UNAUTHORIZED'; end if;
  -- A lost answer: the phone sends the same operation again and must not hear a refusal, nor convert twice.
  select t.* into done from public.transactions t where t.store_id=p_store and t.source_key=prefix||'TRY';
  if found then
    if done.customer_id=p_customer and done.original_amount=p_amount and done.rate_usd_try=p_rate then return true; end if;
    raise exception using errcode='23514',message='FX_KEY_CONFLICT';
  end if;
  select r.balance into due from app_private.debt_replay_v195(p_store,p_customer,'TRY') r;
  if due<>p_amount then raise exception using errcode='23514',message='FX_STALE',detail=jsonb_build_object('available',due)::text; end if;
  select greatest(clock_timestamp(),max(t.created_at)+interval '1 millisecond') into at from public.transactions t
    where t.store_id=p_store and t.customer_id=p_customer and t.original_currency='TRY' and not t.is_deleted;
  label := 'تحويل '||trim_scale(p_amount)::text||' تركي إلى '||trim_scale(p_usd)::text||' دولار، السعر '||trim_scale(p_rate)::text;
  insert into public.transactions(id,store_id,customer_id,source_key,kind,description,
    original_currency,original_amount,usd_amount,rate_to_usd,rate_usd_try,
    paid_from_row_usd,remaining_usd,recorded_by,recorded_by_name,auth_method,created_at,updated_at)
  values
    (p_id,p_store,p_customer,prefix||'TRY','payment',label,'TRY',p_amount,p_usd,1/p_rate,p_rate,
      p_usd,0,auth.uid(),coalesce(actor,''),'fx',at,clock_timestamp()),
    (gen_random_uuid(),p_store,p_customer,prefix||'USD','opening_balance',label,'USD',p_usd,p_usd,1,p_rate,
      0,p_usd,auth.uid(),coalesce(actor,''),'fx',at,clock_timestamp());
  return true;
end;
$function$;
revoke all on function public.debt_convert_v196(uuid,uuid,uuid,numeric,numeric,numeric) from public, anon;
grant execute on function public.debt_convert_v196(uuid,uuid,uuid,numeric,numeric,numeric) to authenticated;
notify pgrst, 'reload schema';
