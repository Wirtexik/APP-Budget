-- Kategorie w Ustawieniach (Budżet 2.0, etap 7).
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionych wszystkich wcześniejszych migracji. Skrypt jest
-- idempotentny (można go uruchomić ponownie bez szkody).
--
-- Zasada: tylko dokładamy. Istniejących wierszy skrypt nie zmienia ani nie usuwa, więc
-- stara wersja aplikacji działa dalej na tej samej bazie. Najpierw robi kopię kategorii,
-- a na końcu je porównuje. Gdyby cokolwiek się różniło, wycofuje wszystko.
--
-- Model:
--   * Ikona i kolor to klucze z list w kodzie, jak przy kontach; null = wygląd domyślny.
--     Stara wersja zapisuje tylko nazwę i typ, więc ich nie nadpisze.
--   * Kategorii, której coś używa, baza nadal nie usunie. `remove_category` najpierw
--     przenosi wpisy i stałe płatności do innej kategorii tego samego typu, więc salda kont
--     i sumy wydatków oraz przychodów zostają takie same.

begin;

-- Do końca migracji nikt nic nie dopisze, inaczej porównanie by się nie zgadzało.
lock table public.categories in share row exclusive mode;

-- ---------------------------------------------------------------------------
-- Kopia (schemat niewidoczny dla API), usuwana razem z poprzednimi w etapie 8
-- ---------------------------------------------------------------------------

create table if not exists kopia.categories_etap7 as table public.categories;
alter table kopia.categories_etap7 enable row level security;

create temporary table kategorie_przed on commit drop as
  select id, user_id, name, type, monthly_limit, created_at from public.categories;

-- ---------------------------------------------------------------------------
-- Wygląd
-- ---------------------------------------------------------------------------

alter table public.categories
  add column if not exists icon  text check (char_length(icon) between 1 and 30),
  add column if not exists color text check (char_length(color) between 1 and 30);

-- ---------------------------------------------------------------------------
-- Ile wpisów i stałych płatności ma każda kategoria
-- ---------------------------------------------------------------------------

-- SECURITY INVOKER: RLS pokazuje tylko własne.
create or replace function public.category_usage()
returns table (category_id uuid, entries bigint, rules bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id,
         (select count(*) from public.transactions t
          where t.user_id = c.user_id and t.category_id = c.id),
         (select count(*) from public.recurring_rules r where r.category_id = c.id)
  from public.categories c
$$;

-- ---------------------------------------------------------------------------
-- Usuwanie kategorii
-- ---------------------------------------------------------------------------

-- Przenosi wpisy i stałe płatności do `p_into` i usuwa kategorię: albo wszystko, albo nic.
-- Bez `p_into` usunie tylko pustą, bo używanej pilnują klucze obce (błąd 23503).
-- Zwraca false, gdy kategorii już nie ma (np. usunięta w drugiej karcie) albo jest cudza.
create or replace function public.remove_category(p_id uuid, p_into uuid default null)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_type text;
begin
  -- Blokada: wpis dodawany w tej chwili na innym urządzeniu zdąży powstać i też się
  -- przeniesie. Najpierw zlecenia, potem kategorie, jak przy zapisie stałej płatności,
  -- żeby oba zapisy nie czekały na siebie nawzajem.
  perform 1 from public.recurring_rules where category_id = p_id order by id for update;
  perform 1 from public.categories where id in (p_id, p_into) order by id for update;

  select type into v_type from public.categories where id = p_id;
  if not found then
    return false;
  end if;

  if p_into is not null then
    -- Inny typ zamieniłby wydatki w przychody i zmienił salda.
    if not exists (
      select 1 from public.categories
      where id = p_into and id <> p_id and type = v_type
    ) then
      raise exception 'Wybierz inną kategorię tego samego typu.';
    end if;
    update public.transactions    set category_id = p_into where category_id = p_id;
    update public.recurring_rules set category_id = p_into where category_id = p_id;
  end if;

  delete from public.categories where id = p_id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Uprawnienia do funkcji (anon nie może ich wywołać przez API)
-- ---------------------------------------------------------------------------

revoke execute on function public.category_usage(), public.remove_category(uuid, uuid)
  from public, anon;
grant execute on function public.category_usage(), public.remove_category(uuid, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Kontrola: te same kategorie co przed zmianą
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    (select * from kategorie_przed
     except all
     select id, user_id, name, type, monthly_limit, created_at from public.categories)
    union all
    (select id, user_id, name, type, monthly_limit, created_at from public.categories
     except all
     select * from kategorie_przed)
  ) then
    raise exception 'Kategorie zmieniły się w trakcie migracji. Wszystko wycofane.';
  end if;
end;
$$;

commit;

-- Liczby w obu parach mają być takie same.
select
  (select count(*) from kopia.categories_etap7)      as kategorie_w_kopii,
  (select count(*) from public.categories)           as kategorie_teraz,
  (select sum(entries) from public.category_usage()) as wpisy_w_kategoriach,
  (select count(category_id) from public.transactions) as wpisy_teraz;
