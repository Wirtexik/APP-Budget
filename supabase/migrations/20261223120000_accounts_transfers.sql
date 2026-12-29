-- Konta i transfery (Budżet 2.0, etap 3).
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionych: supabase/schema.sql i wszystkich wcześniejszych
-- migracji. Skrypt jest idempotentny (można go uruchomić ponownie bez szkody).
--
-- Zasada: tylko dokładamy. Istniejących wierszy skrypt nie zmienia ani nie usuwa,
-- więc stara wersja aplikacji działa dalej na tej samej bazie. Najpierw robi kopię
-- tabel, a na końcu porównuje liczbę i sumę wpisów. Gdyby się różniły, wycofuje
-- wszystko. Ostatnie zapytanie pokazuje obie liczby.
--
-- Model:
--   * Każdy wpis należy do konta. `account_id is null` (wszystkie dotychczasowe wpisy
--     i te ze starej wersji) = konto z `is_main`.
--   * Saldo = opening_balance + wpisy ± transfery z datą od opening_date do dziś.
--     Wcześniejszych saldo nie liczy, więc import starych wyciągów go nie zepsuje.
--   * Transfer nie jest wydatkiem ani przychodem. Jego opłata to zwykły wydatek
--     z `transfer_id`, dzięki czemu widzą ją wszystkie raporty, także stare.
--   * Klucze obce są złożone (user_id, id), więc baza sama pilnuje, że konto
--     i transfer należą do tego samego użytkownika (zwykły klucz nie widzi RLS).

begin;

-- Do końca migracji nikt nie dopisze wpisu, inaczej porównanie by się nie zgadzało.
lock table public.transactions, public.recurring_rules in share row exclusive mode;

-- ---------------------------------------------------------------------------
-- Kopia (schemat niewidoczny dla API). Do usunięcia po przełączeniu na 2.0:
--   drop schema kopia cascade;
-- ---------------------------------------------------------------------------

create schema if not exists kopia;
revoke all on schema kopia from public, anon, authenticated;

create table if not exists kopia.categories_20261223      as table public.categories;
create table if not exists kopia.transactions_20261223    as table public.transactions;
create table if not exists kopia.recurring_rules_20261223 as table public.recurring_rules;

-- Bez żadnej polityki: nawet po przypadkowym udostępnieniu schematu nikt poza
-- właścicielem bazy nie odczyta kopii.
alter table kopia.categories_20261223      enable row level security;
alter table kopia.transactions_20261223    enable row level security;
alter table kopia.recurring_rules_20261223 enable row level security;

create temporary table stan_przed on commit drop as
  select count(*) as wpisy, coalesce(sum(amount), 0) as suma from public.transactions;

-- ---------------------------------------------------------------------------
-- Konta
-- ---------------------------------------------------------------------------

create table if not exists public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 40),
  kind            text not null check (kind in ('bank', 'oszczednosci', 'portfel', 'gotowka', 'inne')),
  -- nazwy z list w kodzie; null = domyślne dla rodzaju konta
  icon            text check (char_length(icon) between 1 and 30),
  color           text check (char_length(color) between 1 and 30),
  -- stan na początku dnia opening_date; może być ujemny (karta kredytowa, debet)
  opening_balance numeric(12, 2) not null default 0,
  opening_date    date not null default public.budget_today(),
  is_main         boolean not null default false,
  is_hidden       boolean not null default false,
  created_at      timestamptz not null default now(),
  constraint accounts_user_id_id_key unique (user_id, id),
  -- do konta głównego trafiają wpisy bez konta, więc musi być widoczne
  constraint accounts_main_visible check (not (is_main and is_hidden))
);

create unique index if not exists accounts_main_key
  on public.accounts (user_id) where is_main;

create unique index if not exists accounts_name_key
  on public.accounts (user_id, lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- Transfery między własnymi kontami
-- ---------------------------------------------------------------------------

create table if not exists public.transfers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_account_id uuid not null,
  to_account_id   uuid not null,
  amount          numeric(10, 2) not null check (amount > 0),
  date            date not null,
  description     text,
  created_at      timestamptz not null default now(),
  constraint transfers_user_id_id_key unique (user_id, id),
  constraint transfers_two_accounts check (from_account_id <> to_account_id),
  -- bez ON DELETE: konta z transferami nie da się usunąć, można je schować
  constraint transfers_from_account_fkey
    foreign key (user_id, from_account_id) references public.accounts (user_id, id),
  constraint transfers_to_account_fkey
    foreign key (user_id, to_account_id) references public.accounts (user_id, id)
);

create index if not exists transfers_user_date_idx on public.transfers (user_id, date);
create index if not exists transfers_from_idx on public.transfers (user_id, from_account_id);
create index if not exists transfers_to_idx on public.transfers (user_id, to_account_id);

-- ---------------------------------------------------------------------------
-- Nowe, opcjonalne kolumny
-- ---------------------------------------------------------------------------

alter table public.transactions
  add column if not exists account_id uuid,
  add column if not exists transfer_id uuid;

alter table public.recurring_rules
  add column if not exists account_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_account_fkey') then
    alter table public.transactions
      add constraint transactions_account_fkey
        foreign key (user_id, account_id) references public.accounts (user_id, id),
      -- usunięcie transferu usuwa też jego opłatę
      add constraint transactions_transfer_fkey
        foreign key (user_id, transfer_id) references public.transfers (user_id, id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'recurring_rules_account_fkey') then
    alter table public.recurring_rules
      add constraint recurring_rules_account_fkey
        foreign key (user_id, account_id) references public.accounts (user_id, id);
  end if;
end;
$$;

create index if not exists transactions_user_account_idx
  on public.transactions (user_id, account_id);

create index if not exists recurring_rules_user_account_idx
  on public.recurring_rules (user_id, account_id);

-- Transfer ma najwyżej jedną opłatę.
create unique index if not exists transactions_transfer_key
  on public.transactions (user_id, transfer_id) where transfer_id is not null;

-- ---------------------------------------------------------------------------
-- RLS i uprawnienia
-- ---------------------------------------------------------------------------

alter table public.accounts  enable row level security;
alter table public.transfers enable row level security;

drop policy if exists "accounts: własne wiersze" on public.accounts;
create policy "accounts: własne wiersze" on public.accounts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "accounts: główne zostaje" on public.accounts;
create policy "accounts: główne zostaje" on public.accounts
  as restrictive for delete to authenticated
  using (not is_main);

drop policy if exists "transfers: własne wiersze" on public.transfers;
create policy "transfers: własne wiersze" on public.transfers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Tylko dla zalogowanych: czyta je wyłącznie serwer aplikacji, zawsze z sesją.
revoke all on table public.accounts, public.transfers from anon;
grant select, insert, update, delete on table public.accounts, public.transfers
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Salda
-- ---------------------------------------------------------------------------

-- Dzisiejsze saldo każdego konta. SECURITY INVOKER: RLS pokazuje tylko własne.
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
           case c.type when 'przychod' then t.amount else -t.amount end as amount
    from public.transactions t
    join public.categories c on c.id = t.category_id
    left join public.accounts main on main.user_id = t.user_id and main.is_main
    union all
    select f.from_account_id, f.date, -f.amount from public.transfers f
    union all
    select f.to_account_id, f.date, f.amount from public.transfers f
  )
  select a.id, a.opening_balance + coalesce(sum(f.amount), 0)
  from public.accounts a
  left join flows f
    on f.account_id = a.id
   and f.date between a.opening_date and public.budget_today()
  group by a.id
$$;

-- „Wyrównaj saldo”: od dziś konto ma dokładnie tyle, ile podał użytkownik.
-- Wcześniejszych wpisów nie zmienia, tylko przestaje je liczyć do salda.
-- Zwraca różnicę wobec wyliczonego salda; null, gdy konta nie ma albo jest cudze.
create or replace function public.set_account_balance(p_account_id uuid, p_balance numeric)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_before numeric;
  v_moved  numeric;
begin
  select b.balance into v_before
  from public.account_balances() b where b.account_id = p_account_id;
  if v_before is null then
    return null;
  end if;

  update public.accounts
  set opening_balance = 0, opening_date = public.budget_today()
  where id = p_account_id;

  -- przy zerowym otwarciu saldo to same dzisiejsze ruchy
  select b.balance into v_moved
  from public.account_balances() b where b.account_id = p_account_id;

  update public.accounts
  set opening_balance = p_balance - v_moved
  where id = p_account_id;

  return p_balance - v_before;
end;
$$;

-- Konta na start: „Konto główne” i „Gotówka”, oba z saldem 0. Drugie wywołanie
-- (np. z drugiej karty w tej samej chwili) nic nie zmienia.
create or replace function public.ensure_accounts()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_main uuid;
begin
  insert into public.accounts (name, kind, is_main)
  values ('Konto główne', 'bank', true)
  on conflict do nothing
  returning id into v_main;

  if v_main is null then
    return;
  end if;

  insert into public.accounts (name, kind)
  values ('Gotówka', 'gotowka')
  on conflict do nothing;

  -- dzisiejsze wpisy sprzed założenia konta nie mogą dać salda poniżej zera
  perform public.set_account_balance(v_main, 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Zapis transferu razem z opłatą (jedna operacja: albo oba wiersze, albo żaden)
-- ---------------------------------------------------------------------------

-- p_id null = nowy. Zwraca id; null, gdy transferu nie ma albo jest cudzy.
create or replace function public.save_transfer(
  p_id           uuid,
  p_from         uuid,
  p_to           uuid,
  p_amount       numeric,
  p_date         date,
  p_description  text,
  p_fee          numeric,
  p_fee_category uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_id is null then
    insert into public.transfers (from_account_id, to_account_id, amount, date, description)
    values (p_from, p_to, p_amount, p_date, p_description)
    returning id into v_id;
  else
    update public.transfers
    set from_account_id = p_from, to_account_id = p_to, amount = p_amount,
        date = p_date, description = p_description
    where id = p_id
    returning id into v_id;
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
  set amount = p_fee, date = p_date, account_id = p_from
  where transfer_id = v_id;
  if not found then
    insert into public.transactions
      (user_id, category_id, amount, date, description, account_id, transfer_id)
    values
      (auth.uid(), p_fee_category, p_fee, p_date, 'Opłata za transfer', p_from, v_id);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Zlecenia stałe: wpis dostaje konto swojego zlecenia. Jedyna zmiana wobec
-- 20261018120000_recurring_rules.sql to kolumna account_id w INSERT.
-- ---------------------------------------------------------------------------

create or replace function public.materialize_recurring()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r         public.recurring_rules%rowtype;
  v_today   date := public.budget_today();
  v_date    date;
  v_created integer := 0;
  v_rows    integer;
  v_guard   integer;
begin
  perform set_config('budget.materializing', 'on', true);

  for r in
    select * from public.recurring_rules
    where is_active and next_run_date is not null and next_run_date <= v_today
    order by id
    -- równoległe wywołanie pomija zlecenia, które właśnie są przetwarzane
    for update skip locked
  loop
    v_date := r.next_run_date;
    v_guard := 0;

    -- limit 1000 na wywołanie chroni przed bardzo długą pętlą (np. codzienne od lat);
    -- reszta zostanie nadrobiona przy kolejnym wywołaniu
    while v_date is not null and v_date <= v_today and v_guard < 1000 loop
      insert into public.transactions
        (user_id, category_id, amount, date, description, recurring_rule_id, account_id)
      values
        (r.user_id, r.category_id, r.amount, v_date, r.description, r.id, r.account_id)
      on conflict (recurring_rule_id, date) do nothing;

      get diagnostics v_rows = row_count;
      v_created := v_created + v_rows;

      -- konflikt oznacza, że wykonanie już istnieje – też się liczy
      r.occurrences_count := r.occurrences_count + 1;
      r.run_index := r.run_index + 1;
      v_date := public.recurring_next_date(
        r.start_date, r.frequency, r.interval_count,
        r.run_index, r.occurrences_count, r.max_occurrences, r.end_date
      );
      v_guard := v_guard + 1;
    end loop;

    update public.recurring_rules
    set run_index = r.run_index,
        occurrences_count = r.occurrences_count,
        next_run_date = v_date
    where id = r.id;
  end loop;

  perform set_config('budget.materializing', 'off', true);
  return v_created;
end;
$$;

revoke execute on function public.account_balances() from public, anon;
revoke execute on function public.set_account_balance(uuid, numeric) from public, anon;
revoke execute on function public.ensure_accounts() from public, anon;
revoke execute on function public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid) from public, anon;
grant execute on function public.account_balances() to authenticated;
grant execute on function public.set_account_balance(uuid, numeric) to authenticated;
grant execute on function public.ensure_accounts() to authenticated;
grant execute on function public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Kontrola: te same wpisy i ta sama suma co przed zmianą
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1
    from stan_przed p,
         (select count(*) as wpisy, coalesce(sum(amount), 0) as suma from public.transactions) t
    where t.wpisy <> p.wpisy or t.suma <> p.suma
  ) then
    raise exception 'Liczba albo suma wpisów zmieniła się w trakcie migracji. Wszystko wycofane.';
  end if;
end;
$$;

commit;

select
  (select count(*) from kopia.transactions_20261223)    as wpisy_w_kopii,
  (select count(*) from public.transactions)            as wpisy_teraz,
  (select sum(amount) from kopia.transactions_20261223) as suma_w_kopii,
  (select sum(amount) from public.transactions)         as suma_teraz;
