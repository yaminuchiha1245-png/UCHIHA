-- Takes back pos-v197.sql. The sales, goods and cash rows kept on the server go with it; every device keeps its own.
set local lock_timeout = '5s';
do $$
declare t text;
begin
  foreach t in array array['pos_sales','pos_cash','pos_stock'] loop
    if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime drop table public.%I',t);
    end if;
  end loop;
end $$;
drop trigger if exists products_touch_v197 on public.products;
drop trigger if exists invoices_touch_v197 on public.invoices;
drop function if exists app_private.touch_time_v197();
drop table if exists public.pos_sales, public.pos_moves, public.pos_cash, public.pos_stock;
drop function if exists app_private.pos_guard_v197(), app_private.pos_shift_v197(uuid,jsonb,integer), app_private.pos_sale_done_v197(), app_private.pos_move_done_v197();
alter table public.products drop constraint if exists products_goods_check;
alter table public.products drop column if exists category, drop column if exists cost, drop column if exists cost_currency,
  drop column if exists min_quantity, drop column if exists track_quantity;
notify pgrst, 'reload schema';
