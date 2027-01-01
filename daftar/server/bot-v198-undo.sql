-- Takes back bot-v198.sql. Records an owner has already put right stay as they are: app_private.debt_relabel_v198 keeps what they were.
set local lock_timeout = '5s';
drop function if exists public.debt_telegram_book_v198(text,bigint,text,jsonb);
drop function if exists debt_service.book_due(uuid,jsonb), debt_service.book_lines(uuid,jsonb,text), debt_service.book_people(uuid,jsonb), debt_service.book_copy(uuid);
drop table if exists debt_service.telegram_links, debt_service.telegram_invites;
drop function if exists public.debt_relabel_v198(uuid,uuid,timestamptz,uuid[],numeric,integer,numeric);
create or replace trigger trg_guard_transaction_update before update on public.transactions for each row execute function app_private.guard_transaction_update();
create or replace trigger trg_ledger_balance_guard_v195 before insert or update on public.transactions for each row execute function app_private.debt_guard_transaction_v195();
notify pgrst, 'reload schema';
