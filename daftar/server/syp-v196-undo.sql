-- Takes back what syp-v196.sql added to the rules. Use it only while no row in Syrian pounds and no conversion exists.
-- The wider currency lists and invoices.total_syp stay: they harm nothing.
drop function if exists public.debt_convert_v196(uuid,uuid,uuid,numeric,numeric,numeric);
drop function if exists public.debt_record_payment_v196(uuid,uuid,uuid,text,text,numeric,numeric,text);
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
      if new.original_amount<=0 or new.original_currency not in ('USD','TRY') then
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
notify pgrst, 'reload schema';
