-- Zapraszanie znajomych kodem zamiast loginem (Budżet 2.0, etap 4).
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionej 20261223180000_friends_refunds.sql. Skrypt jest
-- idempotentny. Istniejących znajomości, zaproszeń, przelewów i wpisów nie zmienia.
--
-- Po co: login da się zgadnąć, więc przy samodzielnym zakładaniu kont obca osoba mogłaby
-- sprawdzać, kto ma konto, i zasypywać zaproszeniami. Kodu nie da się zgadnąć (31^8, czyli
-- ponad 850 miliardów możliwości), a jego właściciel sam decyduje, komu go poda, i może go
-- w każdej chwili zmienić.
--
-- `profiles.name` to nazwa, którą widzą znajomi. Dziś jest nią login, a po włączeniu
-- rejestracji nazwa podana przy zakładaniu konta. Adres e-mail nikomu się nie pokazuje.

begin;

create table if not exists public.profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  friend_code text not null constraint profiles_friend_code_key unique
    check (friend_code ~ '^[A-HJKMNP-Z2-9]{8}$'),
  created_at  timestamptz not null default now()
);

-- Nietrafione kody z ostatniej godziny: po 10 trzeba poczekać.
create table if not exists public.friend_code_misses (
  user_id  uuid not null references auth.users (id) on delete cascade,
  tried_at timestamptz not null default now()
);
create index if not exists friend_code_misses_user_idx
  on public.friend_code_misses (user_id, tried_at);

-- Bez polityk i uprawnień: obie tabele czytają i zmieniają wyłącznie funkcje poniżej.
alter table public.profiles           enable row level security;
alter table public.friend_code_misses enable row level security;
revoke all on table public.profiles, public.friend_code_misses from anon, authenticated;
grant select, insert, update, delete
  on table public.profiles, public.friend_code_misses to service_role;

-- Osiem znaków bez tych, które łatwo pomylić (0 i O, 1, I i L). Losowość z
-- gen_random_uuid(), bo random() da się przewidzieć.
create or replace function public.random_friend_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(
    substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
      1 + get_byte(uuid_send(gen_random_uuid()), 0) % 31, 1), '')
  from generate_series(1, 8)
$$;

-- Moja nazwa i kod; za pierwszym razem je zakłada. Pusty wynik jest możliwy tylko przy
-- powtórzonym kodzie i znika przy następnym wywołaniu.
create or replace function public.my_profile()
returns table (name text, friend_code text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  insert into public.profiles (user_id, name, friend_code)
  select u.id, left(split_part(u.email::text, '@', 1), 40), public.random_friend_code()
  from auth.users u
  where u.id = auth.uid()
    and not exists (select 1 from public.profiles p where p.user_id = u.id)
  on conflict do nothing;

  return query
    select p.name, p.friend_code from public.profiles p where p.user_id = auth.uid();
end;
$$;

-- Nowy kod; stary od razu przestaje działać. Znajomi i wysłane zaproszenia zostają.
create or replace function public.new_friend_code()
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  update public.profiles set friend_code = public.random_friend_code()
  where user_id = auth.uid()
  returning friend_code
$$;

-- Zwraca: 'zaproszony', 'znajomy' (ta osoba zaprosiła mnie wcześniej), 'juz' (już
-- zaproszona albo w znajomych), 'ja', 'brak', 'limit' (za dużo nietrafionych kodów).
-- Najpierw usuwamy wersję z loginem, bo nazwy parametru nie da się zmienić.
drop function if exists public.invite_friend(text);
create function public.invite_friend(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  v_friend uuid;
begin
  delete from public.friend_code_misses
  where user_id = v_me and tried_at < now() - interval '1 hour';
  if (select count(*) from public.friend_code_misses where user_id = v_me) >= 10 then
    return 'limit';
  end if;

  -- Zaproszony widzi moją nazwę, więc profil musi istnieć, zanim powstanie zaproszenie.
  perform public.my_profile();

  -- „k7qf-2mxd” i „K7QF 2MXD” to ten sam kod
  select p.user_id into v_friend
  from public.profiles p
  where p.friend_code = regexp_replace(upper(p_code), '[^A-Z0-9]', '', 'g');
  if v_friend is null then
    insert into public.friend_code_misses (user_id) values (v_me);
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

-- Jak w 20261223180000_friends_refunds.sql, ale z nazwą z profilu zamiast loginu.
drop function if exists public.friend_list();
create function public.friend_list()
returns table (friend_id uuid, name text, state text)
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
  select k.friend_id, n.name, k.state
  from known k
  join public.profiles n on n.user_id = k.friend_id
  order by n.name, k.friend_id
$$;

revoke execute on function public.random_friend_code() from public, anon, authenticated;
revoke execute on function
  public.my_profile(),
  public.new_friend_code(),
  public.invite_friend(text),
  public.friend_list()
  from public, anon;
grant execute on function
  public.my_profile(),
  public.new_friend_code(),
  public.invite_friend(text),
  public.friend_list()
  to authenticated;

-- Obecni użytkownicy: nazwą jest login. Bez tego znajomi sprzed tej migracji
-- zniknęliby z listy do czasu, aż sami otworzą aplikację.
insert into public.profiles (user_id, name, friend_code)
select u.id, left(split_part(u.email::text, '@', 1), 40), public.random_friend_code()
from auth.users u
where u.email is not null
on conflict do nothing;

commit;

-- Obie liczby mają być takie same.
select
  (select count(*) from auth.users where email is not null) as uzytkownicy,
  (select count(*) from public.profiles)                    as profile;
