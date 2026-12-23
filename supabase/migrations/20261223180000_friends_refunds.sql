-- Znajomi, przelewy między użytkownikami i zwroty (Budżet 2.0, etap 4).
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionych: supabase/schema.sql i wszystkich wcześniejszych
-- migracji. Skrypt jest idempotentny (można go uruchomić ponownie bez szkody).
--
-- Zasada: tylko dokładamy. Istniejących wierszy skrypt nie zmienia ani nie usuwa,
-- więc stara wersja aplikacji działa dalej na tej samej bazie. Najpierw robi kopię
-- tabel, a na końcu porównuje liczbę i sumę wpisów oraz salda wszystkich kont. Gdyby
-- cokolwiek się różniło, wycofuje wszystko. Ostatnie zapytanie pokazuje liczby.
--
-- Model:
--   * `friend_transfers` to jeden wspólny wiersz na przelew albo prośbę. Obie osoby
--     widzą w nim tylko to, co i tak sobie mówią: kwotę, tytuł, datę i stan. Kont,
--     kategorii ani wpisów drugiej osoby tam nie ma.
--   * Każdy ma własny zapis: nadawca wydatek, odbiorca przychód albo zwrot. Powstaje
--     dopiero, gdy ta osoba sama wyśle albo przyjmie.
--   * Wspólne tabele zmieniają wyłącznie funkcje poniżej. Przeglądarka może je tylko
--     czytać, i tylko wiersze, w których użytkownik jest jedną ze stron.
--   * Zwrot obniża wydatek: `transactions.amount` to kwota po zwrotach, czyli tyle, ile
--     wydatek naprawdę kosztował. Dlatego wszystkie sumy i raporty, także w starej
--     wersji, są od razu dobre. Zapłacona kwota = amount + refunded.
--
-- Stany w `friend_transfers.status`:
--   prosba    – odbiorca poprosił o zwrot, czeka na decyzję nadawcy
--   odmowa    – nadawca odmówił; znika, gdy odbiorca to potwierdzi
--   wyslany   – nadawca wysłał, czeka na decyzję odbiorcy
--   odrzucony – odbiorca nie przyjął; znika, gdy nadawca usunie wpis albo go zostawi
--   przyjety  – obie osoby mają swój zapis

begin;

-- Do końca migracji nikt nic nie dopisze, inaczej porównanie by się nie zgadzało.
lock table public.transactions, public.transfers, public.accounts in share row exclusive mode;

-- ---------------------------------------------------------------------------
-- Kopia (schemat niewidoczny dla API), usuwana razem z poprzednią w etapie 8:
--   drop schema kopia cascade;
-- ---------------------------------------------------------------------------

create schema if not exists kopia;
revoke all on schema kopia from public, anon, authenticated;

create table if not exists kopia.categories_etap4      as table public.categories;
create table if not exists kopia.transactions_etap4    as table public.transactions;
create table if not exists kopia.recurring_rules_etap4 as table public.recurring_rules;
create table if not exists kopia.accounts_etap4        as table public.accounts;
create table if not exists kopia.transfers_etap4       as table public.transfers;

alter table kopia.categories_etap4      enable row level security;
alter table kopia.transactions_etap4    enable row level security;
alter table kopia.recurring_rules_etap4 enable row level security;
alter table kopia.accounts_etap4        enable row level security;
alter table kopia.transfers_etap4       enable row level security;

create temporary table stan_przed on commit drop as
  select count(*) as wpisy, coalesce(sum(amount), 0) as suma from public.transactions;
create temporary table salda_przed on commit drop as
  select * from public.account_balances();

-- ---------------------------------------------------------------------------
-- Znajomi
-- ---------------------------------------------------------------------------

create table if not exists public.friendships (
  requester_id uuid not null references auth.users (id) on delete cascade,
  addressee_id uuid not null references auth.users (id) on delete cascade,
  -- null = zaproszenie czeka na odpowiedź
  accepted_at  timestamptz,
  created_at   timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  constraint friendships_two_people check (requester_id <> addressee_id)
);

-- Jedna para to jeden wiersz, bez względu na to, kto kogo zaprosił.
create unique index if not exists friendships_pair_key on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists friendships_addressee_idx on public.friendships (addressee_id);

-- ---------------------------------------------------------------------------
-- Przelewy i prośby między znajomymi
-- ---------------------------------------------------------------------------

create table if not exists public.friend_transfers (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references auth.users (id) on delete cascade,
  receiver_id  uuid not null references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('darowizna', 'zwrot')),
  status       text not null
    check (status in ('prosba', 'odmowa', 'wyslany', 'odrzucony', 'przyjety')),
  -- zaczęło się od prośby: cofnięty przelew znów jest prośbą
  requested    boolean not null default false,
  amount       numeric(10, 2) not null check (amount > 0),
  -- „za co”, jak tytuł przelewu w banku
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  -- dzień przelewu; null, dopóki to tylko prośba
  date         date,
  -- z którego dnia jest wydatek, o którego zwrot chodzi (podaje go proszący)
  expense_date date,
  created_at   timestamptz not null default now(),
  changed_at   timestamptz not null default now(),
  constraint friend_transfers_two_people check (sender_id <> receiver_id),
  constraint friend_transfers_sent_has_date
    check (date is not null or status in ('prosba', 'odmowa'))
);

create index if not exists friend_transfers_sender_idx
  on public.friend_transfers (sender_id, changed_at);
create index if not exists friend_transfers_receiver_idx
  on public.friend_transfers (receiver_id, changed_at);

-- ---------------------------------------------------------------------------
-- Nowe kolumny we wpisach
-- ---------------------------------------------------------------------------

alter table public.transactions
  -- przelew od znajomego albo do niego; po usunięciu przelewu zostaje zwykły wpis
  add column if not exists friend_transfer_id uuid
    references public.friend_transfers (id) on delete set null,
  -- ile z zapłaconej kwoty wróciło; liczy to trigger tabeli `refunds`
  add column if not exists refunded numeric(10, 2) not null default 0;

-- Każda ze stron ma najwyżej jeden wpis z danego przelewu.
create unique index if not exists transactions_friend_transfer_key
  on public.transactions (friend_transfer_id, user_id) where friend_transfer_id is not null;

-- Dotąd: amount > 0. Wydatek zwrócony w całości kosztował 0 zł.
alter table public.transactions drop constraint if exists transactions_amount_check;
alter table public.transactions add constraint transactions_amount_check
  check (amount >= 0 and refunded >= 0 and amount + refunded > 0);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_user_id_id_key') then
    alter table public.transactions
      add constraint transactions_user_id_id_key unique (user_id, id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Zwroty: pieniądze, które wróciły za konkretny wydatek
-- ---------------------------------------------------------------------------

create table if not exists public.refunds (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  expense_id         uuid not null,
  -- konto, na które wpłynęły (często inne niż to, z którego zapłacono)
  account_id         uuid not null,
  amount             numeric(10, 2) not null check (amount > 0),
  date               date not null,
  friend_transfer_id uuid references public.friend_transfers (id) on delete set null,
  created_at         timestamptz not null default now(),
  -- usunięcie wydatku cofa przyjęcie zwrotu (trigger `friend_transfer_record_deleted`)
  constraint refunds_expense_fkey
    foreign key (user_id, expense_id) references public.transactions (user_id, id) on delete cascade,
  constraint refunds_account_fkey
    foreign key (user_id, account_id) references public.accounts (user_id, id)
);

create index if not exists refunds_expense_idx on public.refunds (user_id, expense_id);
create index if not exists refunds_account_idx on public.refunds (user_id, account_id);
create index if not exists refunds_date_idx on public.refunds (user_id, date);
create unique index if not exists refunds_friend_transfer_key
  on public.refunds (friend_transfer_id) where friend_transfer_id is not null;

-- ---------------------------------------------------------------------------
-- RLS i uprawnienia
-- ---------------------------------------------------------------------------

alter table public.friendships      enable row level security;
alter table public.friend_transfers enable row level security;
alter table public.refunds          enable row level security;

drop policy if exists "friendships: moje pary" on public.friendships;
create policy "friendships: moje pary" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

drop policy if exists "friend_transfers: moje przelewy" on public.friend_transfers;
create policy "friend_transfers: moje przelewy" on public.friend_transfers
  for select to authenticated
  using ((select auth.uid()) in (sender_id, receiver_id));

drop policy if exists "refunds: własne wiersze" on public.refunds;
create policy "refunds: własne wiersze" on public.refunds
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Bez INSERT i UPDATE: zapisują tylko funkcje. Zwrot można usunąć, czyli cofnąć.
revoke all on table public.friendships, public.friend_transfers, public.refunds
  from anon, authenticated;
grant select on table public.friendships, public.friend_transfers to authenticated;
grant select, delete on table public.refunds to authenticated;
grant select, insert, update, delete
  on table public.friendships, public.friend_transfers, public.refunds to service_role;

-- ---------------------------------------------------------------------------
-- Triggery
-- ---------------------------------------------------------------------------

-- Zwrot obniża wydatek, a cofnięty go przywraca. Więcej niż zapłacono zwrócić się nie
-- da: pilnuje tego `transactions_amount_check`.
create or replace function public.refunds_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.transactions
    set amount = amount - new.amount, refunded = refunded + new.amount
    where id = new.expense_id and user_id = new.user_id;
    return null;
  end if;

  update public.transactions
  set amount = amount + old.amount, refunded = refunded - old.amount
  where id = old.expense_id and user_id = old.user_id;
  return null;
end;
$$;

drop trigger if exists refunds_after_write on public.refunds;
create trigger refunds_after_write
  after insert or delete on public.refunds
  for each row execute function public.refunds_after_write();

-- Ktoś usunął swój zapis z przelewu (wpis albo zwrot), w dowolnej wersji aplikacji.
create or replace function public.friend_transfer_record_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sent record;
begin
  -- Odbiorca: pieniądze nadal przyszły, więc przelew znów czeka na jego decyzję,
  -- z kwotą i datą, które nadawca ma u siebie teraz (mógł je w tym czasie poprawić).
  select t.amount + t.refunded as amount, t.date into v_sent
  from public.friend_transfers f
  join public.transactions t on t.friend_transfer_id = f.id and t.user_id = f.sender_id
  where f.id = old.friend_transfer_id;
  update public.friend_transfers
  set status = 'wyslany', changed_at = now(),
      amount = coalesce(v_sent.amount, amount), date = coalesce(v_sent.date, date)
  where id = old.friend_transfer_id and receiver_id = old.user_id and status = 'przyjety';

  -- Nadawca: nieprzyjęty przelew znika u obu osób, a jeśli był odpowiedzią na prośbę,
  -- prośba wraca. Po przyjęciu odbiorca ma już własny zapis i nic się nie dzieje.
  update public.friend_transfers
  set status = 'prosba', date = null, changed_at = now()
  where id = old.friend_transfer_id and sender_id = old.user_id
    and status = 'wyslany' and requested;
  if not found then
    delete from public.friend_transfers
    where id = old.friend_transfer_id and sender_id = old.user_id
      and status in ('wyslany', 'odrzucony');
  end if;
  return null;
end;
$$;

drop trigger if exists friend_transfer_record_deleted on public.transactions;
create trigger friend_transfer_record_deleted
  after delete on public.transactions
  for each row when (old.friend_transfer_id is not null)
  execute function public.friend_transfer_record_deleted();

drop trigger if exists friend_transfer_record_deleted on public.refunds;
create trigger friend_transfer_record_deleted
  after delete on public.refunds
  for each row when (old.friend_transfer_id is not null)
  execute function public.friend_transfer_record_deleted();

-- Jak w 20261109120000_rls_indexes_hardening.sql, a do tego wydatek, za który coś
-- wróciło, nie może stać się przychodem: saldo liczyłoby zwrot dwa razy.
create or replace function public.transactions_check_category()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type text;
begin
  if new.category_id is null then
    return new;
  end if;
  select c.type into v_type from public.categories c
  where c.id = new.category_id and c.user_id = new.user_id;
  if not found then
    raise exception 'Kategoria % nie należy do użytkownika', new.category_id
      using errcode = '23503';
  end if;
  if new.refunded > 0 and v_type <> 'wydatek' then
    raise exception 'Ten wydatek ma zwrot, więc nie może być przychodem. Najpierw cofnij zwrot.';
  end if;
  return new;
end;
$$;

-- Nadawca poprawił kwotę albo datę, zanim odbiorca zdecydował: odbiorca widzi nową.
-- Opisu nie przenosimy, bo zmieniony później bywa prywatny.
create or replace function public.friend_transfer_entry_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.friend_transfers
  set amount = new.amount + new.refunded, date = new.date, changed_at = now()
  where id = new.friend_transfer_id and sender_id = new.user_id and status = 'wyslany'
    and (amount, date) is distinct from (new.amount + new.refunded, new.date);
  return null;
end;
$$;

drop trigger if exists friend_transfer_entry_changed on public.transactions;
create trigger friend_transfer_entry_changed
  after update of amount, date on public.transactions
  for each row when (new.friend_transfer_id is not null)
  execute function public.friend_transfer_entry_changed();

-- ---------------------------------------------------------------------------
-- Znajomi: funkcje. SECURITY DEFINER, bo sięgają do wspólnych wierszy i loginów;
-- każda działa wyłącznie w imieniu `auth.uid()`.
-- ---------------------------------------------------------------------------

-- Moi znajomi z loginami: 'znajomy', 'zaproszony' (przeze mnie), 'zaprasza' (mnie),
-- 'dawny' (usunięty, ale jest w historii przelewów).
create or replace function public.friend_list()
returns table (friend_id uuid, login text, state text)
language sql
stable
security definer
set search_path = ''
as $$
  with pairs as (
    select f.addressee_id as friend_id,
           case when f.accepted_at is null then 'zaproszony' else 'znajomy' end as state
    from public.friendships f
    where f.requester_id = (select auth.uid())
    union all
    select f.requester_id,
           case when f.accepted_at is null then 'zaprasza' else 'znajomy' end
    from public.friendships f
    where f.addressee_id = (select auth.uid())
  ),
  others as (
    select t.receiver_id as friend_id from public.friend_transfers t
    where t.sender_id = (select auth.uid())
    union
    select t.sender_id from public.friend_transfers t
    where t.receiver_id = (select auth.uid())
  ),
  known as (
    select p.friend_id, p.state from pairs p
    union all
    select o.friend_id, 'dawny' from others o
    where not exists (select 1 from pairs p where p.friend_id = o.friend_id)
  )
  select k.friend_id, split_part(u.email::text, '@', 1), k.state
  from known k
  join auth.users u on u.id = k.friend_id
  order by 2
$$;

-- Zaproszenie po dokładnym loginie. Zwraca: 'zaproszony', 'znajomy' (ta osoba zaprosiła
-- mnie wcześniej), 'juz' (już zaproszona albo w znajomych), 'ja', 'brak'.
create or replace function public.invite_friend(p_login text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  v_friend uuid;
begin
  -- domena jak w lib/auth.ts
  select u.id into v_friend
  from auth.users u
  where u.email = lower(btrim(p_login)) || '@budzet.local';
  if v_friend is null then
    return 'brak';
  end if;
  if v_friend = v_me then
    return 'ja';
  end if;

  insert into public.friendships (requester_id, addressee_id)
  values (v_me, v_friend)
  on conflict do nothing;
  if found then
    return 'zaproszony';
  end if;

  update public.friendships set accepted_at = now()
  where requester_id = v_friend and addressee_id = v_me and accepted_at is null;
  return case when found then 'znajomy' else 'juz' end;
end;
$$;

create or replace function public.answer_invite(p_friend uuid, p_accept boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_accept then
    update public.friendships set accepted_at = now()
    where requester_id = p_friend and addressee_id = auth.uid() and accepted_at is null;
  else
    delete from public.friendships
    where requester_id = p_friend and addressee_id = auth.uid() and accepted_at is null;
  end if;
  return found;
end;
$$;

-- Usuwa znajomego albo cofa zaproszenie. Przyjęte przelewy zostają w historii u obu,
-- nieprzyjęte wracają do nadawców jak odrzucone, a otwarte prośby znikają.
create or replace function public.remove_friend(p_friend uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  delete from public.friendships
  where (requester_id = v_me and addressee_id = p_friend)
     or (requester_id = p_friend and addressee_id = v_me);
  if not found then
    return false;
  end if;

  update public.friend_transfers set status = 'odrzucony', changed_at = now()
  where status = 'wyslany'
    and v_me in (sender_id, receiver_id) and p_friend in (sender_id, receiver_id);
  delete from public.friend_transfers
  where status in ('prosba', 'odmowa')
    and v_me in (sender_id, receiver_id) and p_friend in (sender_id, receiver_id);
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Przelewy i prośby: funkcje. Zwracają null albo false, gdy sprawa jest już
-- nieaktualna (np. druga osoba zdążyła ją cofnąć).
-- ---------------------------------------------------------------------------

-- Czy to mój znajomy. Blokuje wiersz, żeby znajomość nie zniknęła w trakcie zapisu.
-- Tylko dla funkcji poniżej.
create or replace function public.is_my_friend(p_friend uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.friendships f
  where f.accepted_at is not null
    and ((f.requester_id = auth.uid() and f.addressee_id = p_friend)
      or (f.requester_id = p_friend and f.addressee_id = auth.uid()))
  for share;
  return found;
end;
$$;

create or replace function public.request_refund(
  p_friend       uuid,
  p_amount       numeric,
  p_title        text,
  p_expense_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_my_friend(p_friend) then
    return null;
  end if;

  insert into public.friend_transfers
    (sender_id, receiver_id, kind, status, requested, amount, title, expense_date)
  values
    (p_friend, auth.uid(), 'zwrot', 'prosba', true, p_amount, btrim(p_title), p_expense_date)
  returning id into v_id;
  return v_id;
end;
$$;

-- Nowy przelew razem z wydatkiem nadawcy: albo oba wiersze, albo żaden.
create or replace function public.send_friend_transfer(
  p_friend   uuid,
  p_kind     text,
  p_amount   numeric,
  p_title    text,
  p_date     date,
  p_category uuid,
  p_account  uuid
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
    (user_id, category_id, amount, date, description, account_id, friend_transfer_id)
  values
    (v_me, p_category, p_amount, p_date, btrim(p_title), p_account, v_id);
  return v_id;
end;
$$;

-- „Oddaję”: odpowiedź na prośbę, z wydatkiem proszonego.
create or replace function public.pay_refund_request(
  p_id       uuid,
  p_date     date,
  p_category uuid,
  p_account  uuid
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
    (user_id, category_id, amount, date, description, account_id, friend_transfer_id)
  values
    (v_me, p_category, r.amount, p_date, r.title, p_account, p_id);
  return true;
end;
$$;

-- „Przyjmij”. Z `p_expense` to zwrot obniżający ten wydatek, bez niego przychód
-- w `p_category`. `p_amount` to kwota, którą odbiorca widział: gdy nadawca zmienił ją
-- w tej samej chwili, nic się nie zapisze.
create or replace function public.accept_friend_transfer(
  p_id       uuid,
  p_amount   numeric,
  p_date     date,
  p_account  uuid,
  p_category uuid,
  p_expense  uuid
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
      (user_id, category_id, amount, date, description, account_id, friend_transfer_id)
    values
      (v_me, p_category, r.amount, p_date, r.title, p_account, p_id);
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
  insert into public.refunds (user_id, expense_id, account_id, amount, date, friend_transfer_id)
  values (v_me, p_expense, p_account, r.amount, p_date, p_id);
  return true;
end;
$$;

-- „Odrzuć”: odbiorca przelew, a proszony prośbę.
create or replace function public.decline_friend_transfer(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.friend_transfers
  set status = case status when 'wyslany' then 'odrzucony' else 'odmowa' end,
      changed_at = now()
  where id = p_id
    and ((receiver_id = auth.uid() and status = 'wyslany')
      or (sender_id = auth.uid() and status = 'prosba'));
  return found;
end;
$$;

-- Koniec sprawy: nadawca zostawia wpis mimo odrzucenia (staje się zwykłym wydatkiem)
-- albo cofa przelew, do którego nie ma już wpisu (z wpisem cofa go usunięcie wpisu),
-- a proszący cofa prośbę albo potwierdza, że wie o odmowie.
create or replace function public.close_friend_transfer(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  delete from public.friend_transfers
  where id = p_id
    and ((receiver_id = v_me and status in ('prosba', 'odmowa'))
      or (sender_id = v_me and status = 'odrzucony')
      or (sender_id = v_me and status = 'wyslany' and not exists (
        select 1 from public.transactions t
        where t.friend_transfer_id = p_id and t.user_id = v_me
      )));
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- Salda. Zmiany wobec 20261223120000_accounts_transfers.sql: z konta zeszła kwota
-- zapłacona (amount + refunded), a zwroty wpływają na swoje konta.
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
           case c.type when 'przychod' then 1 else -1 end * (t.amount + t.refunded) as amount
    from public.transactions t
    join public.categories c on c.id = t.category_id
    left join public.accounts main on main.user_id = t.user_id and main.is_main
    union all
    select f.from_account_id, f.date, -f.amount from public.transfers f
    union all
    select f.to_account_id, f.date, f.amount from public.transfers f
    union all
    select r.account_id, r.date, r.amount from public.refunds r
  )
  select a.id, a.opening_balance + coalesce(sum(f.amount), 0)
  from public.accounts a
  left join flows f
    on f.account_id = a.id
   and f.date between a.opening_date and public.budget_today()
  group by a.id
$$;

-- ---------------------------------------------------------------------------
-- Uprawnienia do funkcji (anon nie może ich wywołać przez API)
-- ---------------------------------------------------------------------------

revoke execute on function
  public.refunds_after_write(),
  public.friend_transfer_record_deleted(),
  public.friend_transfer_entry_changed(),
  public.is_my_friend(uuid)
  from public, anon, authenticated;

revoke execute on function
  public.friend_list(),
  public.invite_friend(text),
  public.answer_invite(uuid, boolean),
  public.remove_friend(uuid),
  public.request_refund(uuid, numeric, text, date),
  public.send_friend_transfer(uuid, text, numeric, text, date, uuid, uuid),
  public.pay_refund_request(uuid, date, uuid, uuid),
  public.accept_friend_transfer(uuid, numeric, date, uuid, uuid, uuid),
  public.decline_friend_transfer(uuid),
  public.close_friend_transfer(uuid),
  public.account_balances()
  from public, anon;

grant execute on function
  public.friend_list(),
  public.invite_friend(text),
  public.answer_invite(uuid, boolean),
  public.remove_friend(uuid),
  public.request_refund(uuid, numeric, text, date),
  public.send_friend_transfer(uuid, text, numeric, text, date, uuid, uuid),
  public.pay_refund_request(uuid, date, uuid, uuid),
  public.accept_friend_transfer(uuid, numeric, date, uuid, uuid, uuid),
  public.decline_friend_transfer(uuid),
  public.close_friend_transfer(uuid),
  public.account_balances()
  to authenticated;

-- ---------------------------------------------------------------------------
-- Kontrola: te same wpisy, ta sama suma i te same salda co przed zmianą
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
  if exists (
    (select * from salda_przed except select * from public.account_balances())
    union all
    (select * from public.account_balances() except select * from salda_przed)
  ) then
    raise exception 'Saldo któregoś konta zmieniło się w trakcie migracji. Wszystko wycofane.';
  end if;
  -- Funkcje powyżej czytają stąd loginy. Bez uprawnień błąd ma wyjść teraz, a nie przy
  -- pierwszym zaproszeniu.
  perform 1 from auth.users limit 1;
end;
$$;

commit;

select
  (select count(*) from kopia.transactions_etap4)    as wpisy_w_kopii,
  (select count(*) from public.transactions)         as wpisy_teraz,
  (select sum(amount) from kopia.transactions_etap4) as suma_w_kopii,
  (select sum(amount) from public.transactions)      as suma_teraz;
