-- Takes back bot-v198.sql. The bot of before does not need any of it.
set local lock_timeout = '5s';
drop function if exists public.debt_telegram_book_v198(text,bigint,text,jsonb);
drop function if exists debt_service.book_due(uuid,jsonb), debt_service.book_lines(uuid,jsonb,text), debt_service.book_people(uuid,jsonb), debt_service.book_copy(uuid);
drop function if exists debt_service.shop_license(uuid);
drop table if exists debt_service.telegram_links, debt_service.telegram_invites, debt_service.telegram_shops;
notify pgrst, 'reload schema';
