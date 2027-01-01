-- Daftar 2.3: two things.
-- 1. A shop that wrote Syrian pounds under the name of the Turkish lira puts that right from a day on, all rows or none.
-- 2. The Telegram bot reads the books: the administrator every shop, an owner and his partners only their own.
-- It adds only. Nothing that exists is changed until an owner asks for it, and versions 1.5.39 and older keep working as they do now.
set local lock_timeout = '5s';

-- ======== 1. liras that were pounds ========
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

-- ======== 2. the books in the Telegram bot ========
-- Who may open what. A person of a shared shop is tied to his membership: taken out of the shop, the bot closes for him too.
-- The owner of a shop that is on one phone is tied to his activation, and reads the last copy his phone sent.
create table if not exists debt_service.telegram_links(
  id uuid primary key default gen_random_uuid(), telegram_id bigint not null unique, name text not null default '',
  store_id uuid references public.stores(id) on delete cascade, user_id uuid,
  license_id uuid references debt_service.licenses(id) on delete cascade,
  created_at timestamptz not null default now(), last_at timestamptz,
  check ((store_id is not null and user_id is not null and license_id is null) or (store_id is null and user_id is null and license_id is not null))
);
create table if not exists debt_service.telegram_invites(
  token_hash text primary key, store_id uuid, user_id uuid, license_id uuid,
  created_at timestamptz not null default now(), expires_at timestamptz not null, used_at timestamptz
);
alter table debt_service.telegram_links enable row level security;
alter table debt_service.telegram_invites enable row level security;
revoke all on debt_service.telegram_links, debt_service.telegram_invites from public, anon, authenticated;

-- The last copy of a shop that is on one phone, only where its owner agreed to copies.
create or replace function debt_service.book_copy(p_license uuid) returns table(doc jsonb, made timestamptz)
language sql stable set search_path='' as $$
  select extensions.pgp_sym_decrypt(b.payload_cipher,c.encryption_key)::jsonb, b.created_at
  from debt_service.backups b join debt_service.licenses l on l.id=b.license_id cross join debt_service.config c
  where b.license_id=p_license and l.backup_consent and c.singleton order by b.created_at desc,b.id desc limit 1
$$;
create or replace function debt_service.book_people(p_store uuid,p_doc jsonb) returns table(id text,name text,phone text)
language sql stable set search_path='' as $$
  select c.id::text,c.name,coalesce(c.phone,'') from public.customers c where c.store_id=p_store and not c.is_deleted
  union all
  select x->>'id',coalesce(nullif(x->>'name',''),'عميل'),coalesce(x->>'phone','') from jsonb_array_elements(case when p_store is null then p_doc->'clients' else '[]' end) x
$$;
-- Every record with the balance after it. The same rules as the app and the payment guard: each currency alone, in order of time, and a payment
-- above the debt of its moment does not count.
create or replace function debt_service.book_lines(p_store uuid,p_doc jsonb,p_customer text default null)
returns table(customer text,n bigint,kind text,note text,cur text,amount numeric,at timestamptz,by_name text,fx boolean,counts boolean,after numeric)
language plpgsql stable set search_path='' as $$
declare r record; due numeric := 0; who text := ''; i bigint := 0;
begin
  for r in
    select q.* from (
      select t.customer_id::text c,case t.kind when 'payment' then 'payment' else 'purchase' end k,coalesce(t.description,'') d,t.original_currency cu,t.original_amount a,
        t.created_at w,coalesce(t.recorded_by_name,'') b,coalesce(t.source_key,'') like 'fx196:%' f,true live,coalesce(nullif(t.source_key,''),t.id::text) o
      from public.transactions t where t.store_id=p_store and not t.is_deleted and (p_customer is null or t.customer_id::text=p_customer)
      union all
      select e->>'clientId',case e->>'type' when 'payment' then 'payment' else 'purchase' end,coalesce(e->>'description',''),e->>'originalCurrency',(e->>'originalAmount')::numeric,
        coalesce(nullif(e->>'createdAt',''),e->>'date')::timestamptz,coalesce(e->>'createdBy',''),coalesce(e->>'syncKey','') like 'fx196:%',
        coalesce(e->>'paymentStatusV195','') not in ('pending','rejected'),coalesce(nullif(e->>'syncKey',''),nullif(e->>'cloudId',''),nullif(e->>'remoteId',''),e->>'id')
      from jsonb_array_elements(case when p_store is null then p_doc->'entries' else '[]' end) e
      where e->>'type' in ('purchase','opening','payment') and not coalesce((e->>'archived')::boolean,false)
        and (e->>'originalCurrency'<>'SYP' or p_doc ? 'sypSince') and (p_customer is null or e->>'clientId'=p_customer)
    ) q where q.cu in ('SYP','USD','TRY') and q.a is not null
    order by q.c,q.cu,floor(extract(epoch from q.w)*1000),(q.k='payment'),q.o collate "C"
  loop
    if who<>r.c||r.cu then who := r.c||r.cu; due := 0; end if; i := i+1;
    counts := r.k<>'payment' or (r.live and r.a>0 and r.a<=due);
    if counts then due := due+case when r.k='payment' then -r.a else r.a end; end if;
    customer := r.c; n := i; kind := r.k; note := left(r.d,160); cur := r.cu; amount := r.a; at := r.w; by_name := left(r.b,60); fx := r.f; after := due;
    return next;
  end loop;
end;
$$;
-- What each customer owes: one row for each currency he still owes in.
create or replace function debt_service.book_due(p_store uuid,p_doc jsonb) returns table(customer text,cur text,due numeric)
language sql stable set search_path='' as $$
  select distinct on (l.customer,l.cur) l.customer,l.cur,l.after from debt_service.book_lines(p_store,p_doc) l order by l.customer,l.cur,l.n desc
$$;
revoke all on function debt_service.book_copy(uuid), debt_service.book_people(uuid,jsonb), debt_service.book_lines(uuid,jsonb,text), debt_service.book_due(uuid,jsonb) from public, anon, authenticated;

create or replace function public.debt_telegram_book_v198(p_secret text,p_telegram_id bigint,p_action text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $function$
declare
  cfg debt_service.telegram_admin_config%rowtype; admin boolean; lk debt_service.telegram_links%rowtype; inv debt_service.telegram_invites%rowtype;
  store uuid; lic uuid; d jsonb; made timestamptz; title text; role_ text; out_ jsonb; total bigint; tok text; who text; term text; skip integer; owner_id uuid; kind_ text; usr uuid;
begin
  if p_secret is null or p_secret !~ '^[a-f0-9]{64}$' or p_telegram_id is null or p_telegram_id<1 then return jsonb_build_object('ok',false,'error','FORBIDDEN'); end if;
  select * into cfg from debt_service.telegram_admin_config where singleton;
  if not found or cfg.key_hash<>encode(extensions.digest(p_secret,'sha256'),'hex') then return jsonb_build_object('ok',false,'error','FORBIDDEN'); end if;
  admin := cfg.telegram_id=p_telegram_id; p_args := coalesce(p_args,'{}'); term := left(btrim(coalesce(p_args->>'search','')),80);
  skip := least(20000,greatest(0,coalesce((p_args->>'offset')::int,0)));

  if p_action='redeem' then
    if admin then return jsonb_build_object('ok',false,'error','ADMIN'); end if;
    if coalesce(p_args->>'token','') !~ '^[a-f0-9]{32}$' then return jsonb_build_object('ok',false,'error','INVITE'); end if;
    update debt_service.telegram_invites set used_at=now() where token_hash=encode(extensions.digest(p_args->>'token','sha256'),'hex') and used_at is null and expires_at>now() returning * into inv;
    if not found then return jsonb_build_object('ok',false,'error','INVITE'); end if;
    insert into debt_service.telegram_links(telegram_id,name,store_id,user_id,license_id) values(p_telegram_id,left(btrim(coalesce(p_args->>'name','')),60),inv.store_id,inv.user_id,inv.license_id)
      on conflict(telegram_id) do update set name=excluded.name,store_id=excluded.store_id,user_id=excluded.user_id,license_id=excluded.license_id,created_at=now();
    p_action := 'me';
  end if;

  if not admin then
    select * into lk from debt_service.telegram_links where telegram_id=p_telegram_id;
    if not found then return jsonb_build_object('ok',false,'error','NOT_LINKED'); end if;
    if lk.store_id is not null then
      select case m.role when 'owner' then 'owner' else 'partner' end into role_ from public.store_members m where m.store_id=lk.store_id and m.user_id=lk.user_id;
      if not found then delete from debt_service.telegram_links where id=lk.id; return jsonb_build_object('ok',false,'error','NOT_LINKED'); end if;
    else
      perform 1 from debt_service.licenses l where l.id=lk.license_id and l.active and (l.expires_at is null or l.expires_at>now());
      if not found then return jsonb_build_object('ok',false,'error','INACTIVE'); end if; role_ := 'owner';
    end if;
    store := lk.store_id; lic := lk.license_id; update debt_service.telegram_links set last_at=now() where id=lk.id;
  else
    role_ := 'admin';
    if p_args->>'book' ~ '^s[0-9a-f-]{36}$' then store := substr(p_args->>'book',2)::uuid; elsif p_args->>'book' ~ '^c[0-9a-f-]{36}$' then lic := substr(p_args->>'book',2)::uuid; end if;
  end if;

  if p_action in ('books','people','invite','unlink') and not admin then return jsonb_build_object('ok',false,'error','FORBIDDEN'); end if;
  select l.id into owner_id from debt_service.licenses l where l.kind='owner' order by l.created_at,l.id limit 1;
  if p_action='books' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.customers desc,x.name),'[]') into out_ from (
      select 's'||s.id as key,s.name,'cloud' as kind,(select count(*) from public.customers c where c.store_id=s.id and not c.is_deleted) as customers,
        (select max(m.last_seen_at) from public.store_members m where m.store_id=s.id) as at from public.stores s
      union all
      select 'c'||l.id,coalesce(nullif(b.summary->>'shop',''),l.label),'copy',coalesce((b.summary->>'clients')::int,0),b.created_at from debt_service.licenses l
        join lateral (select b.summary,b.created_at from debt_service.backups b where b.license_id=l.id order by b.created_at desc,b.id desc limit 1) b on true
        where l.kind='customer' and l.backup_consent) x;
    return jsonb_build_object('ok',true,'items',out_);
  elsif p_action='unlink' then
    delete from debt_service.telegram_links where id=(p_args->>'id')::uuid; if not found then return jsonb_build_object('ok',false,'error','NOT_FOUND'); end if;
    insert into debt_service.audit(actor_license_id,action,detail) values(owner_id,'bot_book_unlink',jsonb_build_object('link',p_args->>'id'));
    return jsonb_build_object('ok',true);
  end if;

  if store is not null then select s.name,now() into title,made from public.stores s where s.id=store;
  elsif lic is not null then select c.doc,c.made into d,made from debt_service.book_copy(lic) c; title := coalesce(nullif(d#>>'{shop,name}',''),'دفتر الديون');
    if d is null then return jsonb_build_object('ok',false,'error','NO_COPY'); end if;
  end if;
  if title is null then return jsonb_build_object('ok',false,'error','NOT_FOUND'); end if;

  if p_action='people' then
    if store is not null then select coalesce(jsonb_agg(jsonb_build_object('user',m.user_id,'name',m.display_name,'role',m.role,'link',k.id,'telegram',k.name,'at',k.last_at) order by (m.role='owner') desc,m.created_at),'[]') into out_
      from public.store_members m left join debt_service.telegram_links k on k.store_id=m.store_id and k.user_id=m.user_id where m.store_id=store;
    else select coalesce(jsonb_agg(jsonb_build_object('user',null,'name',l.label,'role','owner','link',k.id,'telegram',k.name,'at',k.last_at)),'[]') into out_
      from debt_service.licenses l left join debt_service.telegram_links k on k.license_id=l.id where l.id=lic; end if;
    return jsonb_build_object('ok',true,'name',title,'items',out_);
  elsif p_action='invite' then
    if store is not null then usr := (p_args->>'user')::uuid; perform 1 from public.store_members m where m.store_id=store and m.user_id=usr; if not found then return jsonb_build_object('ok',false,'error','NOT_FOUND'); end if; end if;
    tok := encode(extensions.gen_random_bytes(16),'hex');
    delete from debt_service.telegram_invites where expires_at<now()-interval '7 days' or (used_at is null and store_id is not distinct from store and user_id is not distinct from usr and license_id is not distinct from lic);
    insert into debt_service.telegram_invites(token_hash,store_id,user_id,license_id,expires_at) values(encode(extensions.digest(tok,'sha256'),'hex'),store,usr,lic,now()+interval '24 hours');
    insert into debt_service.audit(actor_license_id,target_license_id,action,detail) values(owner_id,lic,'bot_book_invite',jsonb_build_object('store',store,'user',usr));
    return jsonb_build_object('ok',true,'token',tok,'name',title);
  elsif p_action in ('me','summary') then
    if admin then insert into debt_service.audit(actor_license_id,target_license_id,action,detail) values(owner_id,lic,'bot_book_open',jsonb_build_object('store',store)); end if;
    select coalesce(jsonb_object_agg(x.cur,x.s),'{}'),coalesce(max(x.people),0) into out_,total from (
      select b.cur,sum(b.due) s,(select count(distinct z.customer) from debt_service.book_due(store,d) z join debt_service.book_people(store,d) y on y.id=z.customer where z.due>0) people
      from debt_service.book_due(store,d) b join debt_service.book_people(store,d) p on p.id=b.customer where b.due>0 group by b.cur) x;
    return jsonb_build_object('ok',true,'role',role_,'name',title,'kind',case when store is null then 'copy' else 'cloud' end,'at',made,'due',out_,'owing',total,
      'customers',(select count(*) from debt_service.book_people(store,d)),
      'today',(select coalesce(jsonb_object_agg(y.k,y.v),'{}') from (select l.kind||':'||l.cur k,sum(l.amount) v from debt_service.book_lines(store,d) l
        where l.counts and not l.fx and (l.at at time zone 'Asia/Damascus')::date=(now() at time zone 'Asia/Damascus')::date group by 1) y));
  elsif p_action='customers' then
    with b as (select z.customer,jsonb_object_agg(z.cur,z.due) due,sum(case z.cur when 'USD' then z.due*100 when 'TRY' then z.due*3 else z.due end) w /* for the order only */ from debt_service.book_due(store,d) z where z.due>0 group by 1),
    f as (select p.id,p.name,b.due,coalesce(b.w,0) w from debt_service.book_people(store,d) p left join b on b.customer=p.id
      where (term='' or strpos(lower(p.name),lower(term))>0 or (term ~ '^[0-9+ ]{3,}$' and strpos(replace(p.phone,' ',''),replace(term,' ',''))>0)) and (term<>'' or coalesce((p_args->>'all')::boolean,false) or b.due is not null))
    select (select count(*) from f),coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',left(x.name,60),'due',coalesce(x.due,'{}')) order by x.w desc,x.name,x.id),'[]') into total,out_ from (select * from f order by w desc,name,id limit 12 offset skip) x;
    return jsonb_build_object('ok',true,'name',title,'items',out_,'total',total,'offset',skip);
  elsif p_action in ('customer','statement') then
    who := p_args->>'id'; select jsonb_build_object('id',p.id,'name',left(p.name,80),'phone',left(p.phone,30)) into out_ from debt_service.book_people(store,d) p where p.id=who;
    if out_ is null then return jsonb_build_object('ok',false,'error','NOT_FOUND'); end if;
    return jsonb_build_object('ok',true,'name',title,'phone',case when store is null then d#>>'{shop,phone}' else (select s.phone from public.stores s where s.id=store) end,'at',made,'customer',out_)||(
      with l as materialized (select * from debt_service.book_lines(store,d,who)), z as (select distinct on (cur) cur,after from l order by cur,n desc)
      select jsonb_build_object('due',(select coalesce(jsonb_object_agg(cur,after) filter(where after>0),'{}') from z),'count',(select count(*) from l),
        'paid',(select coalesce(jsonb_object_agg(q.cur,q.s),'{}') from (select cur,sum(amount) s from l where kind='payment' and counts and not fx group by cur) q),
        'bought',(select coalesce(jsonb_object_agg(q.cur,q.s),'{}') from (select cur,sum(amount) s from l where kind='purchase' and not fx group by cur) q),
        'lines',(select coalesce(jsonb_agg(jsonb_build_object('kind',q.kind,'note',q.note,'cur',q.cur,'amount',q.amount,'at',q.at,'by',q.by_name,'fx',q.fx,'counts',q.counts,'after',q.after) order by q.at desc,q.n desc),'[]')
          from (select * from l order by at desc,n desc limit case when p_action='statement' then 3000 else 8 end) q)));
  elsif p_action='recent' then
    kind_ := p_args->>'kind'; if kind_ not in ('purchase','payment') then kind_ := null; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',x.customer,'name',left(x.name,60),'kind',x.kind,'note',left(x.note,70),'cur',x.cur,'amount',x.amount,'at',x.at,'by',x.by_name) order by x.at desc,x.n desc),'[]') into out_
      from (select l.*,p.name from debt_service.book_lines(store,d) l join debt_service.book_people(store,d) p on p.id=l.customer where l.counts and not l.fx and (kind_ is null or l.kind=kind_) order by l.at desc,l.n desc limit 12 offset skip) x;
    return jsonb_build_object('ok',true,'name',title,'items',out_,'offset',skip,'kind',kind_);
  end if;
  return jsonb_build_object('ok',false,'error','UNKNOWN_ACTION');
exception when invalid_text_representation or numeric_value_out_of_range then return jsonb_build_object('ok',false,'error','INVALID_REQUEST');
end;
$function$;
-- The bot reaches it with the publishable key; the 256-bit secret above is the gate, as for its other functions.
revoke all on function public.debt_telegram_book_v198(text,bigint,text,jsonb) from public;
grant execute on function public.debt_telegram_book_v198(text,bigint,text,jsonb) to anon;
notify pgrst, 'reload schema';
