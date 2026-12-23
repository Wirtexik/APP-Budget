-- Limity i cele (Budżet 2.0, etap 5).
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionych wszystkich wcześniejszych migracji. Skrypt jest
-- idempotentny (można go uruchomić ponownie bez szkody).
--
-- Zasada: tylko dokładamy. Istniejących wierszy skrypt nie zmienia ani nie usuwa, więc
-- stara wersja aplikacji działa dalej na tej samej bazie. Najpierw robi kopię tabel,
-- a na końcu porównuje wpisy, transfery i salda wszystkich kont. Gdyby cokolwiek się
-- różniło, wycofuje wszystko. Ostatnie zapytanie pokazuje liczby.
--
-- Model:
--   * Limit to kwota na kategorię wydatków, ta sama w każdym miesiącu, dopóki
--     użytkownik jej nie zmieni. Limit „Skarbonki” to plan odkładania na wszystkie cele.
--   * Cel ma konto, na którym leżą jego pieniądze. Wpłata i wypłata to transfer
--     z `goal_id`, więc nie są wydatkiem ani przychodem, a salda liczą się jak dotąd.
--   * Wpłata z konta, na którym cel już leży, ma po obu stronach to samo konto:
--     pieniądze zostają na miejscu, zmienia się tylko ich przeznaczenie.
--   * Skarbonka (`is_piggy`) to cel bez konta. Wrzucenie i rozbicie to dalej wpisy
--     w kategoriach „Skarbonka” i „Ze skarbonki”, bo tylko je zna stara wersja. Ile w niej
--     jest, liczy aplikacja (lib/piggy-bank.ts); tu są tylko kwota do zebrania i termin.
--   * W celu nigdy nie jest mniej niż zero, a zakończony ma zawsze zero.

begin;

-- Do końca migracji nikt nic nie dopisze, inaczej porównanie by się nie zgadzało.
lock table public.categories, public.transactions, public.transfers, public.accounts
  in share row exclusive mode;

-- ---------------------------------------------------------------------------
-- Kopia (schemat niewidoczny dla API), usuwana razem z poprzednimi w etapie 8
-- ---------------------------------------------------------------------------

create table if not exists kopia.categories_etap5   as table public.categories;
create table if not exists kopia.transactions_etap5 as table public.transactions;
create table if not exists kopia.transfers_etap5    as table public.transfers;
create table if not exists kopia.accounts_etap5     as table public.accounts;
alter table kopia.categories_etap5   enable row level security;
alter table kopia.transactions_etap5 enable row level security;
alter table kopia.transfers_etap5    enable row level security;
alter table kopia.accounts_etap5     enable row level security;

create temporary table stan_przed on commit drop as
  select (select count(*) from public.transactions)                 as wpisy,
         (select coalesce(sum(amount), 0) from public.transactions) as suma_wpisow,
         (select count(*) from public.transfers)                    as transfery,
         (select coalesce(sum(amount), 0) from public.transfers)    as suma_transferow;
create temporary table salda_przed on commit drop as
  select * from public.account_balances();

-- ---------------------------------------------------------------------------
-- Limity. Kolumna, a nie tabela: limit znika razem z kategorią, a stara wersja
-- zmienia tylko nazwę i typ, więc go nie nadpisze.
-- ---------------------------------------------------------------------------

alter table public.categories
  -- w złotych na miesiąc; null = bez limitu
  add column if not exists monthly_limit numeric(10, 2);

alter table public.categories drop constraint if exists categories_monthly_limit_check;
alter table public.categories add constraint categories_monthly_limit_check
  check (monthly_limit > 0);

-- ---------------------------------------------------------------------------
-- Cele
-- ---------------------------------------------------------------------------

create table if not exists public.goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 40),
  -- nazwa z listy w kodzie; null = ikona domyślna
  icon           text check (char_length(icon) between 1 and 30),
  -- ile ma być razem; skarbonka może nie mieć kwoty
  target         numeric(10, 2) check (target > 0),
  -- do kiedy; null = bez terminu
  deadline       date,
  -- konto, na którym leżą pieniądze; null tylko w skarbonce
  account_id     uuid,
  -- ile było odłożone, zanim cel trafił do aplikacji
  opening_amount numeric(10, 2) not null default 0 check (opening_amount >= 0),
  -- dzień zakończenia; null = trwa
  closed_on      date,
  is_piggy       boolean not null default false,
  created_at     timestamptz not null default now(),
  constraint goals_user_id_id_key unique (user_id, id),
  -- bez ON DELETE: konta, na którym leży cel, nie da się usunąć, można je schować
  constraint goals_account_fkey
    foreign key (user_id, account_id) references public.accounts (user_id, id),
  constraint goals_shape check (
    case when is_piggy
      then account_id is null and opening_amount = 0 and closed_on is null
      else account_id is not null and target is not null
    end
  )
);

create unique index if not exists goals_piggy_key on public.goals (user_id) where is_piggy;

-- Nazwa zakończonego celu jest znów wolna („Wakacje” co roku).
create unique index if not exists goals_name_key
  on public.goals (user_id, lower(btrim(name))) where closed_on is null;

create index if not exists goals_account_idx on public.goals (user_id, account_id);

-- ---------------------------------------------------------------------------
-- Wpłaty i wypłaty
-- ---------------------------------------------------------------------------

alter table public.transfers
  -- cel, którego dotyczy transfer; null = zwykły transfer
  add column if not exists goal_id uuid,
  -- wypłata z celu; false = wpłata
  add column if not exists goal_out boolean not null default false;

alter table public.transfers
  drop constraint if exists transfers_goal_fkey,
  drop constraint if exists transfers_goal_out_check,
  drop constraint if exists transfers_two_accounts;
alter table public.transfers
  -- bez ON DELETE: celu z wpłatami nie da się usunąć, można go zakończyć
  add constraint transfers_goal_fkey
    foreign key (user_id, goal_id) references public.goals (user_id, id),
  add constraint transfers_goal_out_check check (goal_id is not null or not goal_out),
  -- dotąd zawsze dwa różne konta
  add constraint transfers_two_accounts
    check (from_account_id <> to_account_id or goal_id is not null);

create index if not exists transfers_goal_idx
  on public.transfers (user_id, goal_id) where goal_id is not null;

-- ---------------------------------------------------------------------------
-- Przeczytane powiadomienia. Same powiadomienia wynikają ze stanu (limit, jutrzejsza
-- płatność, postęp celu), a tu jest tylko to, co użytkownik już widział.
-- ---------------------------------------------------------------------------

create table if not exists public.seen_notices (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- np. „limit:<kategoria>:2026-12”
  key     text not null check (char_length(key) between 1 and 120),
  seen_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- ---------------------------------------------------------------------------
-- RLS i uprawnienia
-- ---------------------------------------------------------------------------

alter table public.goals        enable row level security;
alter table public.seen_notices enable row level security;

drop policy if exists "goals: własne wiersze" on public.goals;
create policy "goals: własne wiersze" on public.goals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "seen_notices: własne wiersze" on public.seen_notices;
create policy "seen_notices: własne wiersze" on public.seen_notices
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.goals, public.seen_notices from anon;
grant select, insert, update, delete on table public.goals, public.seen_notices
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Ile jest w celu
-- ---------------------------------------------------------------------------

create or replace function public.goal_amount(p_goal uuid)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select g.opening_amount + coalesce(sum(case when t.goal_out then -t.amount else t.amount end), 0)
  from public.goals g
  left join public.transfers t on t.user_id = g.user_id and t.goal_id = g.id
  where g.id = p_goal
  group by g.id
$$;

-- Po każdej zmianie wpłat, także usunięciu: cel nie może spaść poniżej zera, a zakończony,
-- w którym znów coś jest (ktoś cofnął ostatnią wypłatę), wraca do trwających.
-- SECURITY DEFINER, bo przy usuwaniu użytkownika w panelu Supabase trigger działa w roli,
-- która nie widzi tych tabel. Sięga tylko do celów właściciela zmienianego wiersza.
create or replace function public.goal_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_goals  uuid[];
  v_amount numeric;
  g        record;
begin
  if tg_table_name = 'goals' then
    v_goals := array[new.id];
  else
    v_goals := array[old.goal_id, new.goal_id];
  end if;

  -- Blokada: druga wypłata z innej karty czeka i widzi już pierwszą.
  for g in
    select id, name, is_piggy, closed_on from public.goals
    where id = any (v_goals) and user_id = coalesce(new.user_id, old.user_id)
    order by id
    for update
  loop
    if g.is_piggy and tg_table_name = 'transfers' then
      raise exception 'Do skarbonki wrzuca się wpisem w kategorii „Skarbonka”.'
        using errcode = '23514';
    end if;
    v_amount := public.goal_amount(g.id);
    if v_amount < 0 then
      raise exception 'W celu „%” byłoby mniej niż zero.', g.name
        using errcode = '23514', constraint = 'goals_not_negative';
    end if;
    if v_amount > 0 and g.closed_on is not null then
      update public.goals set closed_on = null where id = g.id;
    end if;
  end loop;
  return null;
end;
$$;

drop trigger if exists transfers_goal_changed on public.transfers;
create trigger transfers_goal_changed
  after insert or update or delete on public.transfers
  for each row execute function public.goal_changed();

drop trigger if exists goals_opening_changed on public.goals;
create trigger goals_opening_changed
  after update of opening_amount on public.goals
  for each row execute function public.goal_changed();

-- „Zakończ cel”: wypłaca wszystko na `p_to` (może to być konto celu) i zamyka cel. Oba
-- zapisy powstają razem albo wcale. `p_amount` to kwota, którą widział użytkownik: gdy
-- w tym czasie zmieniła się w innej karcie, funkcja nic nie robi i zwraca false.
create or replace function public.close_goal(
  p_id          uuid,
  p_amount      numeric,
  p_to          uuid,
  p_date        date,
  p_from_moment timestamptz default null,
  p_to_moment   timestamptz default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  g public.goals%rowtype;
begin
  select * into g from public.goals
  where id = p_id and not is_piggy and closed_on is null
  for update;
  if not found or public.goal_amount(p_id) is distinct from p_amount then
    return false;
  end if;

  if p_amount > 0 then
    insert into public.transfers
      (from_account_id, to_account_id, amount, date, goal_id, goal_out, from_moment, to_moment)
    values
      (g.account_id, p_to, p_amount, p_date, p_id, true, p_from_moment, p_to_moment);
  end if;
  update public.goals set closed_on = p_date where id = p_id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Salda. Zmiana wobec 20261223220000_balance_moment.sql: transfer w obrębie jednego
-- konta (odłożenie na cel) go nie rusza.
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
    where f.from_account_id <> f.to_account_id
    union all
    select f.to_account_id, f.date, coalesce(f.to_moment, f.created_at), f.amount
    from public.transfers f
    where f.from_account_id <> f.to_account_id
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

-- ---------------------------------------------------------------------------
-- Zapis transferu. Zmiana wobec 20261223220000_balance_moment.sql: `p_goal` i `p_goal_out`.
-- Najpierw usuwamy starą wersję: z nowymi parametrami powstałaby druga funkcja obok.
-- ---------------------------------------------------------------------------

drop function if exists public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid, timestamptz, timestamptz);
drop function if exists public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid, timestamptz, timestamptz, uuid, boolean);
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
  p_to_moment    timestamptz default null,
  -- null = zwykły transfer
  p_goal         uuid default null,
  p_goal_out     boolean default false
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
      (from_account_id, to_account_id, amount, date, description, from_moment, to_moment,
       goal_id, goal_out)
    values
      (p_from, p_to, p_amount, p_date, p_description, p_from_moment, p_to_moment,
       p_goal, p_goal_out)
    returning id, coalesce(from_moment, created_at) into v_id, v_moment;
  else
    update public.transfers
    set from_account_id = p_from, to_account_id = p_to, amount = p_amount,
        date = p_date, description = p_description,
        from_moment = coalesce(p_from_moment, from_moment),
        to_moment = coalesce(p_to_moment, to_moment),
        goal_id = p_goal, goal_out = p_goal_out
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

-- ---------------------------------------------------------------------------
-- Uprawnienia do funkcji (anon nie może ich wywołać przez API)
-- ---------------------------------------------------------------------------

revoke execute on function public.goal_changed() from public, anon, authenticated;
revoke execute on function
  public.goal_amount(uuid),
  public.close_goal(uuid, numeric, uuid, date, timestamptz, timestamptz),
  public.account_balances(),
  public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid, timestamptz, timestamptz, uuid, boolean)
  from public, anon;
grant execute on function
  public.goal_amount(uuid),
  public.close_goal(uuid, numeric, uuid, date, timestamptz, timestamptz),
  public.account_balances(),
  public.save_transfer(uuid, uuid, uuid, numeric, date, text, numeric, uuid, timestamptz, timestamptz, uuid, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Kontrola: te same wpisy, transfery i salda co przed zmianą
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1 from stan_przed p
    where (p.wpisy, p.suma_wpisow, p.transfery, p.suma_transferow) is distinct from (
      (select count(*) from public.transactions),
      (select coalesce(sum(amount), 0) from public.transactions),
      (select count(*) from public.transfers),
      (select coalesce(sum(amount), 0) from public.transfers)
    )
  ) then
    raise exception 'Liczba albo suma wpisów lub transferów zmieniła się w trakcie migracji. Wszystko wycofane.';
  end if;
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

select
  (select count(*) from kopia.transactions_etap5)    as wpisy_w_kopii,
  (select count(*) from public.transactions)         as wpisy_teraz,
  (select sum(amount) from kopia.transactions_etap5) as suma_w_kopii,
  (select sum(amount) from public.transactions)      as suma_teraz,
  (select sum(balance) from public.account_balances()) as suma_sald;
