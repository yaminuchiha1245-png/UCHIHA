-- Daftar 2.3: a shop that wrote Syrian pounds under the name of the Turkish lira puts that right from a day on, all rows or none.
-- It adds only. Nothing that exists is changed until an owner asks for it, and versions 1.5.39 and older keep working as they do now.
set local lock_timeout = '5s';

create table if not exists app_private.debt_relabel_v198(
  id uuid primary key, store_id uuid not null, actor uuid not null, at timestamptz not null default clock_timestamp(),
  since timestamptz not null, rate numeric not null, rows jsonb not null
);
revoke all on app_private.debt_relabel_v198 from public, anon, authenticated;
alter table app_private.debt_relabel_v198 enable row level security;

-- The guards let an ordinary change through one row at a time, and never a payment. The function below checks the whole customer
-- before and after, and while it writes (and only then) it stands in for them. The setting cannot be reached from outside the database.
create or replace trigger trg_guard_transaction_update before update on public.transactions for each row
  when (coalesce(current_setting('app_private.relabel_v198', true),'') <> 'on') execute function app_private.guard_transaction_update();
create or replace trigger trg_ledger_balance_guard_v195 before insert or update on public.transactions for each row
  when (coalesce(current_setting('app_private.relabel_v198', true),'') <> 'on') execute function app_private.debt_guard_transaction_v195();

-- p_count and p_total: what the owner saw on the page. Anything else there now, and nothing is changed.
create or replace function public.debt_relabel_v198(
  p_store uuid,p_id uuid,p_since timestamptz,p_customers uuid[],p_rate numeric,p_count integer,p_total numeric
)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $function$
declare
  ids uuid[]; n integer; total numeric; c uuid; cur text; seen integer;
  bad_before uuid[] := '{}'; bad_after uuid[] := '{}'; r record;
begin
  if auth.uid() is null or not exists(select 1 from public.store_members m where m.store_id=p_store and m.user_id=auth.uid() and m.role='owner') then
    raise exception using errcode='42501',message='RELABEL_UNAUTHORIZED';
  end if;
  if p_id is null or p_since is null or p_rate is null or p_count is null or p_total is null or coalesce(cardinality(p_customers),0)=0
    or cardinality(p_customers)>5000 or not (p_rate between 0.000001 and 9999999999) then
    raise exception using errcode='23514',message='RELABEL_INVALID';
  end if;
  -- A lost answer: the same operation again is accepted and changes nothing.
  select jsonb_array_length(x.rows) into seen from app_private.debt_relabel_v198 x where x.id=p_id and x.store_id=p_store;
  if found then return jsonb_build_object('ok',true,'rows',seen,'repeated',true); end if;
  for c in select distinct x from unnest(p_customers) x order by x loop
    if not exists(select 1 from public.customers k where k.id=c and k.store_id=p_store) then
      raise exception using errcode='42501',message='RELABEL_UNAUTHORIZED'; end if;
    insert into app_private.debt_ledger_locks_v195 as l(customer_id,store_id,revision) values(c,p_store,1)
      on conflict(customer_id) do update set revision=l.revision+1 where l.store_id=excluded.store_id;
    if not found then raise exception using errcode='42501',message='RELABEL_UNAUTHORIZED'; end if;
  end loop;
  select array_agg(t.id),count(*),coalesce(sum(t.original_amount),0) into ids,n,total from public.transactions t
    where t.store_id=p_store and t.customer_id=any(p_customers) and t.original_currency='TRY' and not t.is_deleted
      and t.created_at>=p_since and coalesce(t.source_key,'') not like 'fx196:%';
  if n<>p_count or total<>p_total or n=0 then
    raise exception using errcode='23514',message='RELABEL_STALE',detail=jsonb_build_object('count',n,'total',total)::text; end if;
  for c in select distinct x from unnest(p_customers) x loop foreach cur in array array['TRY','SYP'] loop
    bad_before := bad_before||(select q.invalid_ids from app_private.debt_replay_v195(p_store,c,cur) q); end loop; end loop;
  insert into app_private.debt_relabel_v198(id,store_id,actor,since,rate,rows)
    select p_id,p_store,auth.uid(),p_since,p_rate,jsonb_agg(jsonb_build_object('id',t.id,'usd_amount',t.usd_amount,'rate_to_usd',t.rate_to_usd,
      'rate_usd_syp',t.rate_usd_syp,'paid_from_row_usd',t.paid_from_row_usd,'remaining_usd',t.remaining_usd)) from public.transactions t where t.id=any(ids);
  perform set_config('app_private.relabel_v198','on',true);
  update public.transactions t set original_currency='SYP',usd_amount=round(t.original_amount/p_rate,4),rate_to_usd=1/p_rate,rate_usd_syp=p_rate,
    paid_from_row_usd=case when t.usd_amount>0 then round(t.original_amount/p_rate*t.paid_from_row_usd/t.usd_amount,4) else 0 end,
    remaining_usd=case when t.usd_amount>0 then round(t.original_amount/p_rate*t.remaining_usd/t.usd_amount,4) else 0 end,
    updated_at=clock_timestamp() where t.id=any(ids);
  perform set_config('app_private.relabel_v198','',true);
  -- An invoice among them says the same as its record in the ledger.
  update public.invoice_items i set currency='SYP' where i.currency='TRY' and i.invoice_id in (select t.invoice_id from public.transactions t where t.id=any(ids) and t.invoice_id is not null);
  update public.invoices v set total_syp=v.total_syp+v.total_try,total_try=0 where v.total_try>0 and v.id in (select t.invoice_id from public.transactions t where t.id=any(ids) and t.invoice_id is not null);
  for c in select distinct x from unnest(p_customers) x loop foreach cur in array array['TRY','SYP'] loop
    bad_after := bad_after||(select q.invalid_ids from app_private.debt_replay_v195(p_store,c,cur) q); end loop; end loop;
  if exists(select 1 from unnest(bad_after) x where not(x=any(bad_before))) then
    raise exception using errcode='23514',message='RELABEL_PAYMENTS'; end if;
  return jsonb_build_object('ok',true,'rows',n,'total',total);
end;
$function$;
revoke all on function public.debt_relabel_v198(uuid,uuid,timestamptz,uuid[],numeric,integer,numeric) from public, anon;
grant execute on function public.debt_relabel_v198(uuid,uuid,timestamptz,uuid[],numeric,integer,numeric) to authenticated;
notify pgrst, 'reload schema';
