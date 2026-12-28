begin;
set local role authenticated;
set local request.jwt.claims='{"sub":"30000000-0000-4000-8000-000000000001"}';
do $$
declare s uuid:='10000000-0000-4000-8000-000000000001';
 c uuid:='20000000-0000-4000-8000-000000000001';
begin
 perform public.debt_convert_v196(s,c,gen_random_uuid(),400,40,10);
 assert (select balance from app_private.debt_replay_v195(s,c,'TRY'))=0;
 assert (select balance from app_private.debt_replay_v195(s,c,'USD'))=10;
 begin
  perform public.debt_convert_v196(s,c,gen_random_uuid(),400,40,10);
  raise exception 'duplicate';
 exception when others then if sqlerrm<>'FX_STALE' then raise; end if; end;
 insert into public.transactions(id,store_id,customer_id,source_key,kind,original_currency,original_amount,usd_amount,created_at)
 values(gen_random_uuid(),s,c,'test-syp','purchase','SYP',20000,2,clock_timestamp());
 perform public.debt_record_payment_v196(s,c,gen_random_uuid(),'test-syp-payment','SYP',5000,10000,'pin');
 assert (select balance from app_private.debt_replay_v195(s,c,'SYP'))=15000;
end $$;
rollback;
