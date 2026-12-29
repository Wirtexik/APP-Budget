-- Znak na żywo dla znajomych (Budżet 2.0, etap 4), przez Supabase Realtime.
-- Uruchom w panelu Supabase: SQL Editor -> New query -> Run.
-- Wymaga wcześniej uruchomionej 20261223180000_friends_refunds.sql. Skrypt jest
-- idempotentny. Osobny plik, bo aplikacja działa i bez niego: powiadomienia odświeżają
-- się wtedy przy otwarciu i po powrocie do karty.
--
-- Po każdej zmianie zaproszenia albo przelewu obie osoby dostają pusty sygnał „coś się
-- zmieniło”, a aplikacja sama pobiera swoje dane (przez RLS). W sygnale nie ma kwot,
-- tytułów ani loginów. Kanał `user:<id>` jest prywatny: słucha go tylko jego właściciel,
-- a nadaje tylko baza (nie ma polityki INSERT).

begin;

drop policy if exists "budzet: tylko własny kanał" on realtime.messages;
create policy "budzet: tylko własny kanał" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'user:' || (select auth.uid())::text
  );

-- Argumenty triggera to nazwy kolumn z obiema osobami.
create or replace function public.signal_both()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb := to_jsonb(coalesce(new, old));
begin
  perform realtime.send('{}'::jsonb, 'zmiana', 'user:' || (r ->> tg_argv[0]), true);
  perform realtime.send('{}'::jsonb, 'zmiana', 'user:' || (r ->> tg_argv[1]), true);
  return null;
exception when others then
  -- brak sygnału nie może zablokować zapisu przelewu
  raise warning 'Nie wysłano sygnału: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists friendships_signal on public.friendships;
create trigger friendships_signal
  after insert or update or delete on public.friendships
  for each row execute function public.signal_both('requester_id', 'addressee_id');

drop trigger if exists friend_transfers_signal on public.friend_transfers;
create trigger friend_transfers_signal
  after insert or update or delete on public.friend_transfers
  for each row execute function public.signal_both('sender_id', 'receiver_id');

revoke execute on function public.signal_both() from public, anon, authenticated;

commit;
