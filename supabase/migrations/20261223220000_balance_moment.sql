-- Saldo co do chwili (Budżet 2.0, etap 4a).
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionych wszystkich wcześniejszych migracji. Skrypt jest
-- idempotentny. Istniejących wierszy nie zmienia: robi kopię, a na końcu porównuje salda
-- wszystkich kont i gdyby któreś się różniło, wycofuje wszystko.
--
-- Dotąd saldo liczyło się od dnia. Wpis z dnia, w którym je podano, mógł być przed tą
-- chwilą albo po niej, więc aplikacja pytała przy każdym dodaniu, poprawce i usunięciu.
--
-- Teraz konto pamięta chwilę podania salda (`opening_at`), a wpis chwilę, w której go
-- zapisano (`created_at`, jest od początku). Użytkownik żadnej godziny nie wpisuje:
--   * zapisane przed podaniem salda jest już w nim i nigdy go nie zmieni, także po
--     poprawce albo usunięciu w starej wersji,
--   * zapisane później z datą tego dnia zmienia saldo,
--   * `moment` to odpowiedź na pytanie „przed czy po”, gdy chwila zapisu nie wystarcza
--     (ktoś dopisuje wieczorem poranne zakupy). null = liczy się chwila zapisu.
-- Wpisy z innych dni działają jak dotąd: starsze salda nie zmieniają, późniejsze zawsze.

begin;

lock table public.transactions, public.transfers, public.accounts, public.refunds
  in share row exclusive mode;

-- Kopia (schemat niewidoczny dla API), usuwana razem z poprzednimi w etapie 8.
create table if not exists kopia.accounts_etap4a     as table public.accounts;
create table if not exists kopia.transactions_etap4a as table public.transactions;
create table if not exists kopia.transfers_etap4a    as table public.transfers;
create table if not exists kopia.refunds_etap4a      as table public.refunds;
alter table kopia.accounts_etap4a     enable row level security;
alter table kopia.transactions_etap4a enable row level security;
alter table kopia.transfers_etap4a    enable row level security;
alter table kopia.refunds_etap4a      enable row level security;

create temporary table salda_przed on commit drop as
  select * from public.account_balances();

-- ---------------------------------------------------------------------------
-- Kolumny
-- ---------------------------------------------------------------------------

alter table public.accounts
  -- null = saldo podano przed tą migracją: do następnego wyrównania liczy się cały dzień
  add column if not exists opening_at timestamptz,
  -- wszystko z dnia podania salda było już wtedy wpisane, więc późniejsze wpisy z tą datą
  -- na pewno są po tej chwili i nie trzeba o nie pytać
  add column if not exists opening_complete boolean not null default false;
-- Osobno, bo z wartością domyślną w `add column` dostałyby ją też istniejące konta.
alter table public.accounts alter column opening_at set default now();

alter table public.transactions add column if not exists moment timestamptz;
alter table public.refunds      add column if not exists moment timestamptz;
-- Pieniądze schodzą z jednego konta i dochodzą na drugie w różnych chwilach.
alter table public.transfers
  add column if not exists from_moment timestamptz,
  add column if not exists to_moment   timestamptz;

-- ---------------------------------------------------------------------------
-- Salda. Zmiana wobec 20261223180000_friends_refunds.sql: warunek dla dnia podania salda.
-- ---------------------------------------------------------------------------

create or replace function public.account_balances()
returns table (account_id uuid, balance numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with flows as (
    select coalesce(t.account_id, main.id) as account_id,
           t.date,
           coalesce(t.moment, t.created_at) as moment,
           case c.type when 'przychod' then 1 else -1 end * (t.amount + t.refunded) as amount
    from public.transactions t
    join public.categories c on c.id = t.category_id
    left join public.accounts main on main.user_id = t.user_id and main.is_main
    union all
    select f.from_account_id, f.date, coalesce(f.from_moment, f.created_at), -f.amount
    from public.transfers f
    union all
    select f.to_account_id, f.date, coalesce(f.to_moment, f.created_at), f.amount
    from public.transfers f
    union all
    select r.account_id, r.date, coalesce(r.moment, r.created_at), r.amount
    from public.refunds r
  )
  select a.id, a.opening_balance + coalesce(sum(f.amount), 0)
  from public.accounts a
  left join flows f
    on f.account_id = a.id
   and f.date <= public.budget_today()
   and (f.date > a.opening_date
     or (f.date = a.opening_date and (a.opening_at is null or f.moment > a.opening_at)))
  group by a.id
$$;

-- „Wyrównaj saldo”: od tej chwili konto ma dokładnie tyle, ile podał użytkownik.
-- Zwraca różnicę wobec wyliczonego salda; null, gdy konta nie ma albo jest cudze.
drop function if exists public.set_account_balance(uuid, numeric);
create or replace function public.set_account_balance(
  p_account_id uuid,
  p_balance    numeric,
  p_complete   boolean default false
)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_before numeric;
begin
  select b.balance into v_before
  from public.account_balances() b where b.account_id = p_account_id;
  if v_before is null then
    return null;
  end if;

  update public.accounts
  set opening_balance = p_balance, opening_date = public.budget_today(),
      opening_at = now(), opening_complete = p_complete
  where id = p_account_id;
  return p_balance - v_before;
end;
$$;

-- Konta na start, oba z saldem 0. Nikt go jeszcze nie podał, więc nie ma o co pytać:
-- wszystko, co dojdzie później, po prostu się liczy.
create or replace function public.ensure_accounts()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.accounts (name, kind, is_main, opening_complete)
  values ('Konto główne', 'bank', true, true)
  on conflict do nothing;
  if not found then
    return;
  end if;

  insert into public.accounts (name, kind, opening_complete)
  values ('Gotówka', 'gotowka', true)
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Zapisy z ukrytą chwilą. Zmiany wobec poprzednich migracji: tylko parametry *_moment.
-- Najpierw usuwamy stare wersje: z nowym parametrem powstałaby druga funkcja obok.
-- ---------------------------------------------------------------------------

drop function if exists public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid);
drop function if exists public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid, timestamptz, timestamptz);
create function public.save_transfer(
  p_id           uuid,
  p_from         uuid,
  p_to           uuid,
  p_amount       numeric,
  p_date         date,
  p_description  text,
  p_fee          numeric,
  p_fee_category uuid,
  p_from_moment  timestamptz default null,
  p_to_moment    timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id     uuid;
  v_moment timestamptz;
begin
  if p_id is null then
    insert into public.transfers
      (from_account_id, to_account_id, amount, date, description, from_moment, to_moment)
    values
      (p_from, p_to, p_amount, p_date, p_description, p_from_moment, p_to_moment)
    returning id, coalesce(from_moment, created_at) into v_id, v_moment;
  else
    update public.transfers
    set from_account_id = p_from, to_account_id = p_to, amount = p_amount,
        date = p_date, description = p_description,
        from_moment = coalesce(p_from_moment, from_moment),
        to_moment = coalesce(p_to_moment, to_moment)
    where id = p_id
    returning id, coalesce(from_moment, created_at) into v_id, v_moment;
    if v_id is null then
      return null;
    end if;
  end if;

  if coalesce(p_fee, 0) = 0 then
    delete from public.transactions where transfer_id = v_id;
    return v_id;
  end if;

  -- istniejąca opłata zostaje przy kategorii, którą mógł zmienić użytkownik
  update public.transactions
  set amount = p_fee, date = p_date, account_id = p_from, moment = v_moment
  where transfer_id = v_id;
  if not found then
    insert into public.transactions
      (user_id, category_id, amount, date, description, account_id, transfer_id, moment)
    values
      (auth.uid(), p_fee_category, p_fee, p_date, 'Opłata za transfer', p_from, v_id, v_moment);
  end if;
  return v_id;
end;
$$;

drop function if exists public.send_friend_transfer(uuid, text, numeric, text, date, uuid, uuid);
drop function if exists public.send_friend_transfer(uuid, text, numeric, text, date, uuid, uuid, timestamptz);
create function public.send_friend_transfer(
  p_friend   uuid,
  p_kind     text,
  p_amount   numeric,
  p_title    text,
  p_date     date,
  p_category uuid,
  p_account  uuid,
  p_moment   timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_id uuid;
begin
  if not public.is_my_friend(p_friend) then
    return null;
  end if;

  insert into public.friend_transfers
    (sender_id, receiver_id, kind, status, amount, title, date)
  values
    (v_me, p_friend, p_kind, 'wyslany', p_amount, btrim(p_title), p_date)
  returning id into v_id;

  insert into public.transactions
    (user_id, category_id, amount, date, description, account_id, friend_transfer_id, moment)
  values
    (v_me, p_category, p_amount, p_date, btrim(p_title), p_account, v_id, p_moment);
  return v_id;
end;
$$;

drop function if exists public.pay_refund_request(uuid, date, uuid, uuid);
drop function if exists public.pay_refund_request(uuid, date, uuid, uuid, timestamptz);
create function public.pay_refund_request(
  p_id       uuid,
  p_date     date,
  p_category uuid,
  p_account  uuid,
  p_moment   timestamptz default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  r    public.friend_transfers%rowtype;
begin
  update public.friend_transfers
  set status = 'wyslany', date = p_date, changed_at = now()
  where id = p_id and sender_id = v_me and status = 'prosba'
  returning * into r;
  if not found then
    return false;
  end if;

  insert into public.transactions
    (user_id, category_id, amount, date, description, account_id, friend_transfer_id, moment)
  values
    (v_me, p_category, r.amount, p_date, r.title, p_account, p_id, p_moment);
  return true;
end;
$$;

drop function if exists public.accept_friend_transfer(uuid, numeric, date, uuid, uuid, uuid);
drop function if exists public.accept_friend_transfer(uuid, numeric, date, uuid, uuid, uuid, timestamptz);
create function public.accept_friend_transfer(
  p_id       uuid,
  p_amount   numeric,
  p_date     date,
  p_account  uuid,
  p_category uuid,
  p_expense  uuid,
  p_moment   timestamptz default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  r    public.friend_transfers%rowtype;
begin
  update public.friend_transfers
  set status = 'przyjety', changed_at = now()
  where id = p_id and receiver_id = v_me and status = 'wyslany' and amount = p_amount
    and (p_expense is null or kind = 'zwrot')
  returning * into r;
  if not found then
    return false;
  end if;

  if p_expense is null then
    insert into public.transactions
      (user_id, category_id, amount, date, description, account_id, friend_transfer_id, moment)
    values
      (v_me, p_category, r.amount, p_date, r.title, p_account, p_id, p_moment);
    return true;
  end if;

  if not exists (
    select 1 from public.transactions t
    join public.categories c on c.id = t.category_id
    where t.id = p_expense and t.user_id = v_me and c.type = 'wydatek'
      -- kwotę opłaty za transfer ustala `save_transfer`
      and t.transfer_id is null
  ) then
    raise exception 'Wpis % nie jest wydatkiem użytkownika', p_expense using errcode = '23503';
  end if;
  insert into public.refunds
    (user_id, expense_id, account_id, amount, date, friend_transfer_id, moment)
  values
    (v_me, p_expense, p_account, r.amount, p_date, p_id, p_moment);
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Uprawnienia do funkcji (anon nie może ich wywołać przez API)
-- ---------------------------------------------------------------------------

revoke execute on function
  public.account_balances(),
  public.set_account_balance(uuid, numeric, boolean),
  public.ensure_accounts(),
  public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid, timestamptz, timestamptz),
  public.send_friend_transfer(uuid, text, numeric, text, date, uuid, uuid, timestamptz),
  public.pay_refund_request(uuid, date, uuid, uuid, timestamptz),
  public.accept_friend_transfer(uuid, numeric, date, uuid, uuid, uuid, timestamptz)
  from public, anon;
grant execute on function
  public.account_balances(),
  public.set_account_balance(uuid, numeric, boolean),
  public.ensure_accounts(),
  public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid, timestamptz, timestamptz),
  public.send_friend_transfer(uuid, text, numeric, text, date, uuid, uuid, timestamptz),
  public.pay_refund_request(uuid, date, uuid, uuid, timestamptz),
  public.accept_friend_transfer(uuid, numeric, date, uuid, uuid, uuid, timestamptz)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Kontrola: te same salda co przed zmianą
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    (select * from salda_przed except select * from public.account_balances())
    union all
    (select * from public.account_balances() except select * from salda_przed)
  ) then
    raise exception 'Saldo któregoś konta zmieniło się w trakcie migracji. Wszystko wycofane.';
  end if;
end;
$$;

commit;

-- Suma sald i liczba kont; konta `do_wyrownania` podano przed tą migracją.
select
  (select count(*) from public.accounts)                          as konta,
  (select sum(balance) from public.account_balances())            as suma_sald,
  (select count(*) from public.accounts where opening_at is null) as do_wyrownania;
