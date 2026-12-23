-- Stała płatność zapłacona wcześniej (Budżet 2.0, etap 6).
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionych wszystkich wcześniejszych migracji. Skrypt jest
-- idempotentny (można go uruchomić ponownie bez szkody).
--
-- Zasada: tylko dokładamy. Istniejących wierszy skrypt nie zmienia ani nie usuwa, więc
-- stara wersja aplikacji działa dalej na tej samej bazie. Najpierw robi kopię, a na końcu
-- porównuje wpisy i salda. Gdyby cokolwiek się różniło, wycofuje wszystko.
--
-- Model:
--   * Wpis nadal powstaje sam w dniu terminu. `pay_recurring` zapisuje najbliższy termin
--     z innym dniem, kwotą albo kontem i od razu przechodzi do następnego, więc w dniu
--     terminu drugi wpis już nie powstanie.
--   * `transactions.recurring_term` pamięta, którego terminu dotyczy wpis. Unikalny jest
--     teraz termin, a nie dzień wpisu. Dotąd wpis przeniesiony na dzień następnego terminu
--     blokował go i tamta płatność przepadała.

begin;

-- Do końca migracji nikt nic nie dopisze, inaczej porównanie by się nie zgadzało.
lock table public.transactions, public.recurring_rules in share row exclusive mode;

-- ---------------------------------------------------------------------------
-- Kopia (schemat niewidoczny dla API), usuwana razem z poprzednimi w etapie 8
-- ---------------------------------------------------------------------------

create table if not exists kopia.recurring_rules_etap6 as table public.recurring_rules;
create table if not exists kopia.transactions_etap6    as table public.transactions;
alter table kopia.recurring_rules_etap6 enable row level security;
alter table kopia.transactions_etap6    enable row level security;

create temporary table wpisy_przed on commit drop as
  select id, user_id, category_id, account_id, amount, refunded, date, description,
         recurring_rule_id, created_at, moment
  from public.transactions;
create temporary table salda_przed on commit drop as
  select * from public.account_balances();

-- ---------------------------------------------------------------------------
-- Którego terminu dotyczy wpis
-- ---------------------------------------------------------------------------

alter table public.transactions
  -- null = wpis ręczny albo sprzed tej migracji
  add column if not exists recurring_term date;

create unique index if not exists transactions_recurring_term_key
  on public.transactions (recurring_rule_id, recurring_term);
drop index if exists public.transactions_recurring_rule_date_key;

-- ---------------------------------------------------------------------------
-- Wykonywanie zleceń. Jedyna zmiana wobec 20261223120000_accounts_transfers.sql to
-- kolumna recurring_term, także w `on conflict`.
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
        (user_id, category_id, amount, date, description, recurring_rule_id, recurring_term, account_id)
      values
        (r.user_id, r.category_id, r.amount, v_date, r.description, r.id, v_date, r.account_id)
      on conflict (recurring_rule_id, recurring_term) do nothing;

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

-- „Zapłacone”: najbliższy termin z podanym dniem. `p_term` to termin, który użytkownik
-- widział. Zwraca jeden wiersz z następnym terminem (null = to był ostatni), a gdy w tym
-- czasie zapisała go druga karta, telefon albo nocne zadanie, nic nie robi i nie zwraca nic.
drop function if exists public.pay_recurring(uuid, date, date, numeric, uuid, timestamptz);
create function public.pay_recurring(
  p_rule    uuid,
  p_term    date,
  p_date    date,
  p_amount  numeric,
  p_account uuid,
  p_moment  timestamptz default null
)
returns table (next_date date)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.recurring_rules%rowtype;
begin
  select * into r from public.recurring_rules
  where id = p_rule and is_active and next_run_date = p_term
  for update;
  if not found then
    return;
  end if;

  insert into public.transactions
    (user_id, category_id, amount, date, description, recurring_rule_id, recurring_term, account_id, moment)
  values
    (r.user_id, r.category_id, p_amount, p_date, r.description, r.id, r.next_run_date, p_account, p_moment);

  next_date := public.recurring_next_date(
    r.start_date, r.frequency, r.interval_count,
    r.run_index + 1, r.occurrences_count + 1, r.max_occurrences, r.end_date
  );
  -- trigger pilnuje tych kolumn przed klientem, a wykonywanie zleceń ustawia je samo
  perform set_config('budget.materializing', 'on', true);
  update public.recurring_rules
  set run_index = r.run_index + 1,
      occurrences_count = r.occurrences_count + 1,
      next_run_date = pay_recurring.next_date
  where id = r.id;
  perform set_config('budget.materializing', 'off', true);
  return next;
end;
$$;

revoke execute on function
  public.materialize_recurring(),
  public.pay_recurring(uuid, date, date, numeric, uuid, timestamptz)
  from public, anon;
grant execute on function
  public.materialize_recurring(),
  public.pay_recurring(uuid, date, date, numeric, uuid, timestamptz)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Kontrola: te same wpisy i salda co przed zmianą
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    (select * from wpisy_przed
     except all
     select id, user_id, category_id, account_id, amount, refunded, date, description,
            recurring_rule_id, created_at, moment
     from public.transactions)
    union all
    (select id, user_id, category_id, account_id, amount, refunded, date, description,
            recurring_rule_id, created_at, moment
     from public.transactions
     except all
     select * from wpisy_przed)
  ) then
    raise exception 'Wpisy zmieniły się w trakcie migracji. Wszystko wycofane.';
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
  (select count(*) from kopia.transactions_etap6)      as wpisy_w_kopii,
  (select count(*) from public.transactions)           as wpisy_teraz,
  (select count(*) from public.recurring_rules)        as zlecenia,
  (select sum(balance) from public.account_balances()) as suma_sald;
