# Architektura – Budżet

Aplikacja do prowadzenia domowego budżetu (przychody, wydatki, kategorie, historia, raporty). Interfejs po polsku.

Ten plik opisuje to, **co działa dziś**: wspólną warstwę danych i dwa interfejsy. Stary stoi pod `/` i jest osobny na komputer i na telefon. Nowy, czyli wersja 2.0 (gałąź `v2`), jest jeden na wszystkie ekrany, ma własne adresy i po przełączeniu zastąpi stary. Ustalenia i otwarte zadania są w [DO_ZROBIENIA.md](DO_ZROBIENIA.md), a wzór wyglądu w [design/v2/index.html](design/v2/index.html). Baza, `lib/` i konwencje poniżej obowiązują w obu wersjach.

## Stack

- **Next.js 16** (App Router) + **React 19** + **TypeScript** (tryb ścisły, bez `any`)
- **Tailwind CSS 4** + **shadcn/ui** (styl `base-nova`, oparty na Base UI, nie Radix) – komponenty w `components/ui/`
- **Lucide** (`lucide-react`) – ikony; **Recharts** – wykresy starego interfejsu (wersja 2.0 rysuje je w SVG); **Sonner** – komunikaty (toast)
- **Supabase** (`@supabase/supabase-js`) – baza PostgreSQL i logowanie
- Zmienne środowiskowe: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (szablon: `.env.example`, prawdziwe wartości w `.env.local`, który jest w `.gitignore`)

## Baza danych (Supabase)

Źródło prawdy: [`supabase/schema.sql`](supabase/schema.sql) + migracje z `supabase/migrations/`. Plik odtworzony z prawdziwej bazy 2026-10-18 (kolumny, typy, wartości domyślne, RLS), klucze obce, CHECK i indeksy sprawdzone 2026-10-29. Migracja [`20261109120000_rls_indexes_hardening.sql`](supabase/migrations/20261109120000_rls_indexes_hardening.sql): polityki RLS z `(select auth.uid())` (liczone raz na zapytanie), indeksy `transactions (user_id, category_id)` i `recurring_rules (category_id)`, `CHECK (amount <= 99999999.99)` w `recurring_rules` (limit transakcji) oraz trigger `transactions_check_category` – transakcja może wskazywać tylko kategorię swojego użytkownika (klucz obcy nie widzi RLS; zlecenia mają to samo w `recurring_rules_before_write`). Migracje wersji 2.0, uruchomione 2026-12-23: [`20261223120000_accounts_transfers.sql`](supabase/migrations/20261223120000_accounts_transfers.sql) (konta i transfery), [`20261223180000_friends_refunds.sql`](supabase/migrations/20261223180000_friends_refunds.sql) (znajomi, przelewy między nimi i zwroty), [`20261223180500_friends_live.sql`](supabase/migrations/20261223180500_friends_live.sql) (sygnał na żywo), [`20261223200000_friend_codes.sql`](supabase/migrations/20261223200000_friend_codes.sql) (kody znajomych), [`20261223220000_balance_moment.sql`](supabase/migrations/20261223220000_balance_moment.sql) (saldo co do chwili), [`20261223230000_limits_goals.sql`](supabase/migrations/20261223230000_limits_goals.sql) (limity, cele i przeczytane powiadomienia) i [`20261223234500_recurring_pay.sql`](supabase/migrations/20261223234500_recurring_pay.sql) (stała płatność zapłacona wcześniej). Po nich doszła [`20261224120000_category_settings.sql`](supabase/migrations/20261224120000_category_settings.sql) (wygląd i usuwanie kategorii). Kopie tabel sprzed zmian są w schemacie `kopia`: API go nie widzi, a RLS bez polityk nikogo nie wpuszcza.

`user_id` w `categories` i `transactions` wskazuje na `auth.users` **bez `ON DELETE`**, więc konta z danymi nie da się usunąć w Auth, dopóki nie usunie się jego wierszy (pozostałe tabele mają `CASCADE`).

Wszystkie `id` to `uuid` (`gen_random_uuid()`). `user_id` w `categories` i `transactions` **nie ma wartości domyślnej** – aplikacja wysyła go sama.

**`categories`** – `id`, `user_id`, `name`, `type` (`'wydatek'` lub `'przychod'`), `monthly_limit` (limit na miesiąc w złotych, null = bez limitu), `icon` i `color` (klucze z `lib/category-style.ts` i `lib/palette.ts`, null = wygląd domyślny), `created_at`. Limitu, ikony i koloru stara wersja nie czyta i nie nadpisuje.

**`transactions`** – `id`, `user_id`, `category_id` → `categories.id` (w bazie dopuszcza NULL), `amount` (`numeric(10,2)`, maks. 99 999 999,99), `refunded` (ile z zapłaconej kwoty wróciło; liczy to trigger tabeli `refunds`), `date` (`date`), `description` (opcjonalny), `created_at` (`default now()`), `moment` (ukryta chwila, patrz *Saldo* niżej), `recurring_rule_id` → `recurring_rules.id` (`ON DELETE SET NULL`) i `recurring_term` (termin zlecenia, którego dotyczy wpis; unikalny w zleceniu, null we wpisach ręcznych i sprzed migracji `recurring_pay`), `account_id` → konto (null = konto główne: wszystkie wpisy sprzed kont i te ze starej wersji), `transfer_id` → transfer, którego wpis jest opłatą (`ON DELETE CASCADE`, najwyżej jeden na transfer), `friend_transfer_id` → przelew ze znajomym (`ON DELETE SET NULL`, najwyżej jeden wpis każdej z osób). `CHECK`: `amount >= 0`, `refunded >= 0` i `amount + refunded > 0`. Indeks `(user_id, date)` dodała migracja [`20261029120000_transactions_amount_check.sql`](supabase/migrations/20261029120000_transactions_amount_check.sql).

**`recurring_rules`** (zlecenia stałe, migracja [`supabase/migrations/20261018120000_recurring_rules.sql`](supabase/migrations/20261018120000_recurring_rules.sql)) – `category_id` (`RESTRICT`), `amount`, `description`, `frequency` (`daily`/`weekly`/`monthly`/`yearly`) × `interval_count`, `start_date`, `end_date`, `max_occurrences`, `is_active`, `account_id` (null = konto główne; wpis ze zlecenia dostaje jego konto, a wybrać je można tylko w wersji 2.0). Kolumny `run_index`, `occurrences_count`, `next_run_date` są wewnętrzne: trigger nadpisuje to, co wyśle klient, a zmieniają je tylko `materialize_recurring()` i `pay_recurring()`.

- N-ty termin = `start_date + N × okres` (31. dzień → ostatni dzień krótszego miesiąca, bez dryfu).
- Transakcje tworzy RPC `materialize_recurring()` (idempotentne, nadrabia zaległe terminy, „dziś” liczone w `Europe/Warsaw`). Wywołuje je aplikacja przy otwarciu oraz `pg_cron` raz dziennie o 23:05 UTC (migracja [`supabase/migrations/20261023120000_recurring_cron.sql`](supabase/migrations/20261023120000_recurring_cron.sql); działa jako `postgres`, więc obejmuje wszystkich użytkowników). Podgląd przyszłych terminów: RPC `upcoming_recurring(p_until)`.
- Wstrzymanie i zmiana harmonogramu nie nadrabiają przeszłości. Nowe zlecenie z datą startu w przeszłości nadrabia w bazie, ale aplikacja na to nie pozwala (`validateRuleInput` blokuje start i koniec w przeszłości; przy edycji niezmieniona data startu może być przeszła).
- `pay_recurring(zlecenie, termin, dzień, kwota, konto, chwila)` zapisuje najbliższy termin z podanym dniem i przechodzi do następnego, więc w dniu terminu drugi wpis już nie powstaje. `termin` to ten, który widział użytkownik: gdy jest nieaktualny (druga karta, telefon, nocne zadanie), funkcja nic nie robi i nie zwraca wiersza.
- Wpis należy do terminu (`recurring_term`), a nie do dnia. Można więc zmienić mu datę także na dzień następnego terminu i tamten nie przepadnie.

**`accounts`** – `name` (niepowtarzalna u użytkownika, bez wielkości liter i spacji na brzegach), `kind` (`bank`/`oszczednosci`/`portfel`/`gotowka`/`inne`), `icon` i `color` (klucze z `lib/account-style.ts`, null = wygląd domyślny dla rodzaju), `opening_balance` (może być ujemne) z `opening_date` i `opening_at` (dzień i chwila, w której je podano), `opening_complete` (wszystko z tego dnia było już wtedy wpisane), `is_main`, `is_hidden`. Konto główne jest jedno; nie da się go schować (`CHECK`) ani usunąć (polityka `restrictive`, wynik: 0 wierszy). Konta z wpisami, transferami, zleceniami albo celami baza nie usunie.

**`transfers`** – `from_account_id`, `to_account_id`, `amount`, `date`, `description`, `from_moment` i `to_moment` (ukryte chwile, osobno dla każdego konta), `goal_id` i `goal_out` (cel, którego dotyczy, i czy to wypłata z niego). Transfer nie jest wydatkiem ani przychodem. Jego opłata to zwykły wydatek w `transactions` z `transfer_id`, więc widzą ją wszystkie raporty, także stare. Oba konta mogą być takie same tylko przy wpłacie na cel albo wypłacie: pieniądze zostają wtedy na miejscu i saldo się nie zmienia.

- *Saldo* = `opening_balance` + wpisy ± transfery + zwroty do dziś; liczy je RPC `account_balances()`. Dni przed `opening_date` są już w saldzie, a późniejsze je zmieniają. W samym dniu podania salda decyduje chwila: liczy się tylko to, czego `moment` (a gdy jest pusty, `created_at`) jest późniejszy niż `opening_at`. Wpis z tego dnia zapisany przed wyrównaniem nie zmieni więc salda już nigdy, także po poprawce w starej wersji.
- `opening_at` = null ma konto z saldem podanym przed migracją `balance_moment`. Do pierwszego wyrównania liczy się u niego cały dzień.
- `set_account_balance(konto, kwota, wszystko_wpisane)` ustawia nowy punkt startu z bieżącą chwilą, `ensure_accounts()` zakłada „Konto główne” i „Gotówkę” z saldem 0, a `save_transfer(…)` zapisuje transfer razem z opłatą (albo oba wiersze, albo żaden).
- *Klucze obce są złożone*, np. `(user_id, account_id) → accounts (user_id, id)`, więc baza sama pilnuje, że konto i transfer należą do tego samego użytkownika. To wzór dla nowych tabel; trigger nie jest potrzebny.

**`goals`** – `name` (niepowtarzalna wśród trwających celów), `icon` (klucz z `lib/goal-style.ts`), `target` (ile ma być razem), `deadline`, `account_id` (konto, na którym leżą pieniądze), `opening_amount` (odłożone, zanim cel trafił do aplikacji), `closed_on` (dzień zakończenia, null = trwa), `is_piggy` (skarbonka). Celu z wpłatami baza nie usunie, można go zakończyć.

- *Ile jest w celu* = `opening_amount` + wpłaty − wypłaty, czyli transfery z `goal_id`; liczy to `goal_amount(cel)`. Trigger `goal_changed` nie pozwala zejść poniżej zera, a zakończony cel wznawia, gdy znów są w nim pieniądze, np. po usunięciu ostatniej wypłaty.
- `close_goal(…)` wypłaca całość i zamyka cel w jednym zapisie. Gdy kwota zmieniła się w tym czasie w innej karcie, nic nie robi i zwraca false.
- *Skarbonka* jest najwyżej jedna i nie ma konta. Jej zawartość wynika z wpisów w kategoriach „Skarbonka” i „Ze skarbonki”, bo tylko je zna stara wersja; w `goals` są tylko kwota do uzbierania i termin. Wiersz zakłada `loadGoals`, gdy znajdzie takie wpisy.

**`seen_notices`** – powiadomienia, które użytkownik już widział (`key`, `seen_at`). Same powiadomienia wynikają ze stanu i nie mają tabeli. Klucze `stala:…` to „Nie podpowiadaj” ze Stałych płatności; sprzątanie starych powiadomień ich nie rusza.

**`friendships`** – `requester_id`, `addressee_id`, `accepted_at` (null = zaproszenie czeka na odpowiedź). Para to jeden wiersz, bez względu na to, kto kogo zaprosił.

**`profiles`** – `name` (nazwa dla znajomych, dziś login) i `friend_code` (osiem znaków bez tych, które łatwo pomylić). **`friend_code_misses`** – nietrafione kody z ostatniej godziny; po 10 trzeba poczekać.

**`friend_transfers`** – jeden wspólny wiersz na przelew albo prośbę: `sender_id`, `receiver_id`, `kind` (`darowizna`/`zwrot`), `status`, `amount`, `title`, `date` (null, dopóki to prośba), `expense_date` (dzień wydatku, o którego zwrot chodzi), `requested` (zaczęło się od prośby). Kont, kategorii ani wpisów żadnej z osób w nim nie ma.

**`refunds`** – pieniądze, które wróciły za konkretny wydatek: `expense_id` (`ON DELETE CASCADE`), `account_id` (konto, na które wpłynęły), `amount`, `date`, `moment`, `friend_transfer_id`. Trigger przenosi tę kwotę z `amount` wydatku do `refunded`, a usunięcie zwrotu to cofa. Zwrócić więcej, niż zapłacono, się nie da.

- *Stany przelewu:* `prosba` → `wyslany` → `przyjety`; przelew bez prośby zaczyna od `wyslany`. `odmowa` znaczy, że proszony nie odda, a `odrzucony`, że odbiorca nie przyjął. Oba znikają, gdy druga osoba zamknie sprawę.
- *Wspólne wiersze zmieniają tylko funkcje* `SECURITY DEFINER`, każda wyłącznie w imieniu `auth.uid()` (`invite_friend`, `send_friend_transfer`, `accept_friend_transfer` i pozostałe z migracji `friends_refunds`). Wspólny wiersz i własny wpis powstają w jednej, więc jest albo jedno i drugie, albo nic. Wynik `null` albo `false` znaczy, że sprawa jest nieaktualna, bo druga osoba była szybsza.
- *Usunięcie własnego zapisu cofa sprawę.* Robią to triggery, więc działa też w starej wersji. Bez wpisu nadawcy nieprzyjęty przelew znika u obu osób (a jeśli odpowiadał na prośbę, prośba wraca). Bez zapisu odbiorcy przelew znów czeka na jego decyzję. Kwota i data poprawione przed przyjęciem przechodzą do odbiorcy.
- *Sygnał na żywo.* Po każdej zmianie zaproszenia albo przelewu baza wysyła obu osobom pusty sygnał przez Supabase Realtime. Kanał `user:<id>` jest prywatny: słucha go tylko właściciel, a nadaje tylko baza.

Zasady, na których opiera się cała aplikacja:

- **Kwota nigdy nie jest ujemna**, a 0 zł ma tylko wydatek zwrócony w całości. Czy wpis to przychód czy wydatek, wynika wyłącznie z `categories.type`. Zmiana typu kategorii przeklasyfikowuje więc wszystkie jej dotychczasowe transakcje. Stara wersja o tym ostrzega, a 2.0 pozwala zmienić typ tylko w kategorii bez wpisów i zleceń.
- **Odłożone pieniądze to nie wydatek** (wersja 2.0). Typ wpisu do sum, wykresów i filtrów daje `flowType` (`lib/categories.ts`), a nie `category.type`: dla skarbonki zwraca null, więc nie trafia ona ani do wydatków, ani do przychodów. Wprost z `type` liczą się tylko salda kont. Stara wersja nadal liczy wrzucenie jako wydatek, a rozbicie jako przychód, więc za ten sam miesiąc pokazuje większe sumy.
- **`amount` to koszt po zwrotach, a zapłacono `amount + refunded`** (`paidAmount` w `lib/budget.ts`). Sumy i raporty biorą koszt, więc zgadzają się także w starej wersji. Salda i formularz wpisu biorą kwotę zapłaconą, czyli tę z wyciągu.
- **`created_at` jest wymagane** – służy jako drugie kryterium sortowania przy tej samej dacie (`date desc, created_at desc, id desc`), a przy pustym `moment` decyduje też o saldzie. Ustawia je zawsze baza; aplikacja nigdy go nie wysyła.
- **RLS włączone na wszystkich tabelach**, zwykle z polityką `for all` i warunkiem `auth.uid() = user_id`. Wyjątki: `friendships` i `friend_transfers` czytają obie osoby, a zapisują tylko funkcje; `refunds` można wprost czytać i usuwać; do `profiles` i `friend_code_misses` jest dostęp wyłącznie przez funkcje. To RLS jest prawdziwym zabezpieczeniem danych; klucz `anon` jest publiczny z założenia. Brak polityki `UPDATE`/`DELETE` nie zwraca błędu, tylko 0 wierszy – kod to wykrywa i pokazuje komunikat.
- **Każda nowa tabela musi mieć jawne `GRANT`.** Od 30.10.2026 Supabase nie daje nowym tabelom w `public` domyślnego dostępu przez Data API – bez uprawnień aplikacja dostaje `permission denied`. Migracja tworząca tabelę kończy się więc poleceniami `revoke all on table public.<tabela> from anon;` i `grant select, insert, update, delete on table public.<tabela> to authenticated, service_role;` (wzór: migracja `accounts_transfers`). Starsze tabele mają też uprawnienia dla `anon`, ale RLS nie pokazuje mu żadnych wierszy. `GRANT` otwiera tylko dostęp do tabeli; to, które wiersze są widoczne, nadal ustala RLS, więc tabela potrzebuje obu.
- **Autoryzacja:** użytkownik wpisuje sam login, a aplikacja loguje go przez `signInWithPassword` jako `login@budzet.local` (`lib/auth.ts`). Konta trzeba tworzyć w Supabase (Auth → Users) z takim adresem i opcją *Auto Confirm User*.
- **Kategorie domyślne** (`DEFAULT_CATEGORIES` w `lib/categories.ts`) istnieją tylko w kodzie. Wiersz w bazie powstaje dopiero przy pierwszym użyciu (`ensureCategory` w `lib/queries.ts`). Kategorie z bazy pasujące nazwą i typem do domyślnych nie są „własne” – nie da się ich usunąć ani nazwać inaczej, a ikonę i kolor zmienia się tylko w Ustawieniach 2.0. Wśród nich są kategorie skarbonki: „Skarbonka” (wydatek) i „Ze skarbonki” (przychód; tej drugiej nie ma na listach wyboru, a `insertCategory` / `updateCategory` nie pozwalają nadać jej nazwy własnej kategorii). `insertCategory` / `updateCategory` odrzucają też nazwę, która powieliłaby kategorię domyślną albo istniejącą tego samego typu (`duplicateCategoryMessage`, bez wielkości liter i spacji) – duplikat domyślnej byłby niewidoczny jako „własny”, a zapis wybierałby jeden z dwóch wierszy. Bazy to nie blokuje (mogą w niej być stare duplikaty), stąd wybór istniejącego `category_id` przy edycji z niezmienioną kategorią.
- Kategorii z transakcjami lub zleceniami stałymi baza nie usunie, więc wersja 2.0 najpierw przenosi je do innej (Ustawienia). Stara wersja odmawia (sprawdzenie obu w `useRemoveCategory`, wspólnym dla obu wersji, + `RESTRICT` w bazie). Komunikat mówi, co blokuje usunięcie.

## Funkcje

Opisy poniżej dotyczą starego interfejsu pod `/`, w wersji komputerowej (poza „Wyborem wersji” i „Motywem”). Jego wersja mobilna ma te same dane, zasady i URL, a różni się układem – patrz „Stary interfejs mobilny”.

**Stan widoku w URL** (`lib/dashboard-url.ts`, hook `useDashboardUrl`): aktywna zakładka, oglądany okres i filtry Historii, np. `/?widok=historia&rok=2026&miesiac=9&q=kino&typ=wydatek&stale=1&cat=id1,id2&sort=amount_desc`. Wartości domyślne (Kokpit, bieżący miesiąc, brak filtrów) nie trafiają do URL, błędne wracają do domyślnych. Zmiana zakładki dodaje wpis w historii (`pushState`, „Wstecz” cofa do poprzedniej zakładki), okres i filtry podmieniają bieżący (`replaceState`). „Wstecz” przywraca poprzedni wpis w całości, łącznie z okresem i filtrami.

**Globalny filtr miesiąca i roku** (nagłówek) służy **wyłącznie do filtrowania widoku**. Zapis z dowolną datą (wstecz i w przód) jest zawsze dozwolony, a po zapisie filtr zostaje bez zmian. Gdy zapisany wpis wypada poza oglądany miesiąc, pojawia się komunikat tłumaczący, czemu go nie widać.

**Kokpit**
- Karty Saldo / Przychody / Wydatki wybranego miesiąca (kolorowe gradienty, ikony).
- Formularz wydatku (`TransactionForm`) – tylko kategorie typu `wydatek`, własna data.
- Okno szybkiego przychodu (przycisk „+” na karcie Przychody, `QuickIncomeDialog`) – tylko kategorie typu `przychod`, **własna, niezależna data**. Oba formularze mają osobne stany i po zapisie czyszczą się całkowicie.
- Zarządzanie kategoriami (`CategoryForm`): dodawanie, edycja nazwy i typu, usuwanie; lista własnych kategorii przewija się (`max-h-32`).
- 5 ostatnich transakcji z edycją i usuwaniem.

**Historia** – pełna lista transakcji miesiąca z edycją i usuwaniem oraz paskiem (`HistoryFilters`, logika w `lib/filters.ts`): wyszukiwarka w opisie i nazwie kategorii (od pierwszej litery, dopasowuje tylko **początki wyrazów**, bez wielkości liter i polskich znaków), rozwijane menu „Filtry” (typ Uznania/Obciążenia, „Zlecenia stałe” – tylko wpisy z `recurring_rule_id`, łączy się z typem – i wiele kategorii, licznik na przycisku), menu „Sortuj” (data lub kwota, rosnąco/malejąco; nic nie zaznaczone = kolejność domyślna) i „Wyczyść wszystko”. Filtrowanie odbywa się w przeglądarce na danych miesiąca; filtry są w URL i zostają przy zmianie miesiąca. Id kategorii z URL, których nie ma (stary link, usunięta kategoria) albo które nie pasują do typu, są pomijane (`sanitizeFilters`).

**Zlecenia** – lista zleceń stałych (status, harmonogram, następny termin) z edycją, wstrzymaniem/wznowieniem jednym kliknięciem i usuwaniem, formularz dodawania/edycji (presety częstotliwości, zakończenie: bezterminowo / data / liczba wykonań) oraz „Nadchodzące” na 30 dni. `materializeRecurring()` jest wołane raz przy otwarciu aplikacji (przed pierwszym pobraniem danych) i po każdej zmianie zlecenia. Transakcje ze zleceń mają w tabelach ikonę `Repeat`.

**Raporty** – suwak **Miesiąc / Rok** (`Tabs`) decyduje, z jakich danych korzystają trzy elementy poniżej:
- **Wskaźnik budżetu** (`BudgetGauge`, donut z Recharts): w środku tylko kwota z napisem „Zostało” lub „Na minusie”, procent wykorzystania jako tekst pod wykresem. **Trzy kolory:** wydatki < przychody → część zużyta szara, pozostała zielona; wydatki ≥ przychody → całe koło czerwone.
- Legenda kategorii wydatków obok wskaźnika (`max-h-56`, przewijana).
- Akordeon „Struktura transakcji”: Wydatki/Przychody → kategorie → transakcje.
- Tryb „Rok” bierze rok z globalnego filtra i ignoruje miesiąc. Dane roczne pobierają się w tle (`fetchYearlyTransactions`).

**Zakładki** są sterowane z URL. Ukryta zakładka zostaje zamontowana od pierwszego otwarcia (`useVisited`, w desktopie przez `keepMounted`), więc suwak w Raportach i niezapisane formularze przetrwają przełączanie, a dane zleceń i roku nadal pobierają się leniwie.

**Motyw** – przycisk `ThemeToggle` w nagłówku (logika w `lib/theme.ts`, hook `useTheme`): kliknięcie przechodzi po kolei „Systemowy” (ikona monitora, domyślny, idzie za `prefers-color-scheme`) → „Jasny” (słońce) → „Ciemny” (księżyc) → „Systemowy”. W mobile ten sam wybór jest w „Więcej” (System/Jasny/Ciemny). Wymuszony motyw zapisuje się w `localStorage` (`motyw` = `light` albo `dark`), brak wpisu = systemowy. Ciemny motyw to klasa `dark` na `<html>`: ustawia ją skrypt w `<head>` przed renderem (bez mignięcia jasnego ekranu), a potem `ThemeSync`. Komunikaty (`Toaster`) i kolor paska przeglądarki (`theme-color`) idą za motywem.

**Wybór wersji** (komputerowa / mobilna) – po stronie klienta, bez `proxy.ts` i User-Agent (`lib/ui-variant.ts`, hook `useUiVariant`). Ręczny wybór w `localStorage` (`wersja`) ma pierwszeństwo; bez niego decyduje `matchMedia("(max-width: 767px)")`, na bieżąco (obrót tabletu, zwężenie okna). Powód: sesja Supabase jest w przeglądarce, więc pulpit i tak renderuje się dopiero po jej sprawdzeniu, a serwer nie ma nic do pokazania wcześniej; `/` zostaje statyczne. Grupy tras `(desktop)`/`(mobile)` pod tym samym `/` odpadają (konflikt ścieżek). Przełącznik „Automatycznie / Komputerowa / Mobilna” (`UI_CHOICES`) jest w menu konta na desktopie (`AccountMenu` w nagłówku: login, wersja, wylogowanie) i w mobilnym ekranie „Więcej”. Przełączenie nie gubi stanu: widok, okres i filtry są w URL, a dane w providerze nad obiema wersjami.

## Wersja 2.0 (przed przełączeniem, gałąź `v2`)

Jeden interfejs na komputer i telefon, pod własnymi adresami; stary działa pod `/` do etapu przełączenia. Lista widoków, ich adresy, miejsce w menu i odpowiednik w starej wersji są w jednym pliku, `lib/navigation.ts`. Widok, którego jeszcze nie ma, pokazuje `app/(app)/[widok]/page.tsx` z odnośnikiem do starej wersji; gotowy dostaje własny folder (np. `app/(app)/transakcje/`), który ma pierwszeństwo.

**Sesja** jest w ciasteczkach (`@supabase/ssr`), więc widzi ją i przeglądarka (`lib/supabase.ts`), i serwer (`lib/server/session.ts`). `proxy.ts` działa przed widokami 2.0 i `/login`: odświeża wygasłą sesję (komponent serwerowy nie może zapisać ciasteczek) i kieruje niezalogowanych na `/login`, a zalogowanych stamtąd na `/pulpit`. Nowy widok trzeba dopisać do `matcher`; pilnuje tego `lib/navigation.test.ts`. Każde czytanie danych na serwerze zaczyna się od `requireSession()` (układ nie wykonuje się ponownie przy zmianie widoku, więc nie jest zabezpieczeniem), a dane i tak chroni RLS. Ciasteczka mają `Secure` tylko przy HTTPS (`lib/session-cookies.ts`).

**Logowanie i animacja startowa.** Animacja gra wyłącznie po zalogowaniu; otwarcie z aktywną sesją jej nie ma. Trwa w poprzek zmiany adresu, więc jej stan żyje w module `components/start/start-store.ts`: `LoginForm` woła `beginStart`, zasłona `StartOverlay` stoi w głównym układzie, a powłoka po zamontowaniu woła `revealShell` (logo leci do rogu, koło odsłania aplikację, menu rośnie w dół). Esc albo kliknięcie pomija ją, „ogranicz ruch” w systemie wyłącza, a po 12 s bez nowego widoku zasłona sama znika. `StartWarmup` rysuje zasłonę niewidocznie już na ekranie logowania, żeby pierwsze przygotowanie efektów przez kartę graficzną nie wypadło w animacji.

**Powłoka** (`components/shell/`): menu boczne od 768 px (stan zwinięcia w ciasteczku `menu`, więc serwer od razu renderuje właściwą szerokość), niżej dolny pasek z „Więcej” (natywny `popover`). Przewija się szklana tafla, nie strona. Powłoka raz po otwarciu wykonuje należne zlecenia stałe (`useDueRecurring`). Stoją w niej też okna dostępne z każdego widoku: `DictionaryProvider` (kategorie, konta, cele i pamięć opisów dla formularzy), `BalanceQuestionProvider` (pytanie o saldo), `NotificationsProvider` (powiadomienia i lista znajomych), `FriendProvider` (przelewy ze znajomymi), `EntryProvider` (wpis i Ctrl K), `TransferProvider`, `BudgetProvider` (limity i cele) i `RecurringProvider` (stałe płatności). Formularze w oknach mają wspólny szkielet `SheetForm`: tytuł, przewijana treść, błąd i usuwanie z potwierdzeniem w miejscu. Okno bez formularza bierze z niego sam nagłówek (`SheetHeader`).

**Wygląd** (`app/glass.css`): tokeny pod `[data-ui="glass"]`, bez wpływu na stare interfejsy i niezależnie od ich motywu. Szkło (`.glass`, komponent `Glass`) to obraz tła rozmyty raz (`app/tlo/szklo.jpg`) i ustawiony dokładnie nad ostrym (`scena.jpg`). Zasady płynności: bez `backdrop-filter`, bez animowanego `filter: blur`, animujemy tylko `transform` i `opacity`; pomiary zawsze na czystym profilu przeglądarki, bo za drugim razem efekty są już przygotowane. Jedyny wyjątek to kreski pierścienia i linii trendu na Pulpicie: odmalowują się na małym polu i w pomiarze nie gubią klatek. Wspólny ruch i dodatki: liczby wjeżdżające jak w liczniku (`RollingNumber`, same klasy CSS), dymki (`Tip`), blask karty pod kursorem (`GlowArea`). W czasie animacji startowej ruch widoku czeka (`data-start="waiting"`).

**Telefon i dotyk.** Nie ma osobnych widoków na telefon: układ tych samych kart i okien zmienia CSS, a tylko kilka elementów widać na jednym z ekranów, np. dolny pasek albo kropki w Kalendarzu. Wygląd na komputerze się przez to nie zmienił. Wzorem był klikalny prototyp zaakceptowany 2026-12-29.
- *Warunki w klasach* są cztery. `@max-[600px]:` patrzy na szerokość przewijanej tafli, a nie okna, więc działa też w wąskim oknie z rozwiniętym menu. Powłoka i nagłówek widoku przełączają się razem z menu (`max-md:`, 768 px). `pointer-coarse:` to ekran dotykowy o dowolnej szerokości. Własny wariant `touch:` (`app/glass.css`) łączy wąską taflę z dotykiem i jest dla tego, co musi działać pod palcem także na telefonie trzymanym poziomo i na tablecie.
- *Powłoka.* W dolnym pasku są trzy widoki, „+” (nowy wpis) i „Więcej” z resztą. Lupa, czyli paleta z Ctrl K, i dzwonek stoją w nagłówku każdego widoku (`HeaderButtons`).
- *Pole dotyku* ma co najmniej 44 px. Mniejszym przyciskom powiększa je klasa `hit-44`, bez zmiany wyglądu. Wyjątki to kratki mapy dni w Analityce (26 px) i Kalendarza, które na wąskim telefonie mają 32–42 px szerokości, ale 60 px wysokości.
- *Nazwy się zawijają*, zamiast kończyć wielokropkiem (`TOUCH_WRAP`), bo na dotyku nie ma dymka z całością. Wiersze list mają wspólny układ (`PHONE_*` w `components/transactions/row-style.ts`): nazwa z kwotą, a pod nimi szczegóły na całą szerokość. Gdy najdłuższe słowo nie mieści się obok kwoty, kwota schodzi niżej.
- *Listy „Więcej” i powiadomień* to natywny `popover`. `PopoverShield` sprawia, że dotknięcie obok tylko zamyka listę, a nie otwiera przy okazji tego, co leży pod palcem.
- *Treść szersza niż karta* (mapa dni, wykres roku) przewija się w bok i zaczyna od najnowszych danych (`SideScroll`).
- *Wcięcia i klawiatura.* Marginesy powłoki (`--shell-*`) są co najmniej takie jak wcięcie ekranu, także z boku po obróceniu telefonu. Stopkę okna nad klawiaturę iPhone'a podnosi `useKeyboardInset`.
- *Komunikaty* zostają u góry i można je zsunąć palcem. Na dole chowałyby się pod otwartą listą powiadomień, a tuż pod nagłówkiem zasłaniałyby przyciski widoku.

**Pulpit** (`app/(app)/pulpit/`, `components/dashboard/`): zawsze bieżący miesiąc, układ z prototypu. Obliczenia są w `lib/dashboard.ts`, zdania karty głównej w `lib/month-message.ts`, kolory kategorii na wykresach w `lib/chart-colors.ts`.
- *Granicą jest dziś.* Wpisy do dziś to przychody i wydatki, a zlecenia stałe i wpisy z przyszłą datą (30 dni naprzód) to płatności przed nami. Suma wydatków bywa więc niższa niż w Transakcjach z okresem „Ten miesiąc”, który obejmuje też wpisy z przyszłą datą.
- *Karta główna.* Pierścień pokazuje wykorzystanie limitów, a kółka wokół niego sześć najbardziej wykorzystanych; przekroczone są czerwone, a kliknięcie otwiera limity. Bez limitów pierścień liczy wydatki względem przychodów, a kółka to największe kategorie, z odnośnikiem do ich wpisów. Nagłówek opisuje jeden ze stanów `MonthState`; najpierw ostrzega o braku pieniędzy, potem o limitach, na końcu o odkładaniu.
- *Kwota na dzień* to mniejsza z dwóch: tego, co po zaplanowanych płatnościach zostaje w limitach, i tego, co zostaje z przychodów. Zdanie na karcie mówi, z czego wynika. Z przychodów ubywa też to, co odłożono, a wypłata z celu je powiększa. Jeszcze niewpłacona część planu odkładania nie jest do wydania.
- *Procenty na kaflach* porównują z tym samym dniem poprzedniego miesiąca (`comparisonDay`). Z całym miesiącem na początku każdego nowego wychodziłby duży spadek. Ostatniego dnia porównanie obejmuje całe miesiące.
- *Na kontach:* suma widocznych kont. Linię trendu i procent liczymy wstecz od dzisiejszej sumy, odejmując późniejsze wpływy, zwroty i wydatki (`totalChanges` dla podanych kont i `totalsOn` w `lib/accounts.ts`), więc założenie konta albo wyrównanie salda nie wygląda jak nagły zarobek.
- *Odłożone:* suma wszystkich celów razem ze skarbonką; trend i procent liczą się wstecz tak samo jak przy kontach. „Wpłać na cel” podpowiada cel, któremu procentowo najbliżej do końca (`nearestGoal`), a bez celów otwiera zakładanie pierwszego.
- *Dane* (`lib/server/dashboard.ts`) pobierają się równolegle, a wpisy z 12 miesięcy przychodzą tylko z kwotą, datą i kategorią. Każda część ma własny błąd: bez płatności reszta działa, a karta główna mówi, że ich nie zna.
- *Elementy bez danych.* Kafel albo przycisk, którego dane powstaną później, stoi na swoim miejscu z napisem „etap N” (`StageChip`; numer z `lib/navigation.ts`) i prowadzi do zapowiedzi widoku. „Import z banku” robi to samo bez napisu. Podłączenie jest wpisane do właściwych etapów w [DO_ZROBIENIA.md](DO_ZROBIENIA.md).
- *Wykresy* są w SVG i CSS. Część kolorów ma na szkle kontrast poniżej 3:1, dlatego słupki mają tabelę („Pokaż jako tabelę”), a pierścień kategorii listę z kwotami. Oś, opis kolorów i tabela są wspólne z Analityką (`components/glass/plot.tsx`). Własne kategorie dostają kolory według nazwy, a nie kwoty, więc zmiana kolejności kwot nie przemalowuje wykresu; może to zrobić dopiero nowa kategoria.

**Limity i cele** (`app/(app)/budzety/`, `components/budgets/`). Okna otwiera każdy widok przez `useBudgetEditor()`.
- *Limit* (`lib/limits.ts`) jest jeden na kategorię wydatków i obowiązuje w każdym miesiącu, dopóki się go nie zmieni; niewykorzystana reszta nie przechodzi dalej. Liczą się wydatki do dziś, po zwrotach. Stare duplikaty nazwy kategorii liczą się razem i dostają ten sam limit. Kategoria z limitem nie jest już do wyboru przy nowym: zmienia się go kliknięciem na liście.
- *Limit „Skarbonki” to plan odkładania.* Wypełniają go wpłaty na wszystkie cele. Dobrze jest go wypełnić, więc nie wchodzi do sumy limitów, a odłożenie więcej nie jest przekroczeniem.
- *Cel* (`lib/goals.ts`) leży na swoim koncie. Wpłata z innego konta to transfer, a z tego samego tylko rezerwuje pieniądze. Zakup za odłożone pieniądze liczy się więc raz: przy zakupie, a nie przy odkładaniu.
- *Wpłaty i wypłaty* (`lib/server/goal-moves.ts`) zapisuje `saveTransfer`, więc pytają o saldo jak każdy transfer. Nie mogą mieć daty z przyszłości.
- *Zakończenie celu* wypłaca całość na wybrane konto. Zakończone cele zostają na dole widoku z historią i można je wznowić.
- *Zmiana konta celu* sama nie przelewa pieniędzy, dlatego po zapisie otwiera się wypełniony transfer między tymi kontami.
- *Skarbonka* jest celem wspólnym ze starą wersją: „Wrzuć” i „Rozbij” zapisują te same wpisy co telefon, a jej okno pokazuje rozbite wcześniej. W prototypie jest wydatkiem; to, że w 2.0 nim nie jest, to decyzja z 2026-12-23.
- *Karta Skarbonki* jest w widoku zawsze, za celami. Przed pierwszą wpłatą nie ma jeszcze wiersza w `goals`, więc stoi tam `UnusedPiggyCard`, a kliknięcie otwiera nowy wpis z wybraną kategorią „Skarbonka”. Po zapisie zastępuje ją zwykła karta. Gdy nie ma żadnych celów, obok stoi zachęta do założenia pierwszego (`NoGoalsCard`).

**Stałe płatności** (`app/(app)/stale/`, `components/recurring/`). To te same zlecenia co w starej wersji. Okna otwiera każdy widok przez `useRecurringEditor()`.
- *Widok:* koszt na 12 miesięcy, terminy z 30 dni, podpowiedzi i lista w grupach: płatności od najdroższej, wpływy, odkładanie do skarbonki, wstrzymane i zakończone. Bez żadnej płatności są przykłady do kliknięcia (`StartCard`).
- *Koszt* (`groupRules` w `lib/recurring-plan.ts`) sumuje prawdziwe terminy z bazy, od jutra przez rok, więc uwzględnia raty i datę zakończenia. Odkładanie nie jest kosztem.
- *Formularz* (`lib/recurring-input.ts`) pyta o najbliższą płatność i o to, ile razy jeszcze, a baza trzyma datę startu i liczbę wszystkich wykonań. Nietknięty termin zostawia dawny start, inaczej zlecenie z 31. dnia miesiąca po lutym przeszłoby na 28. Nowa data albo częstotliwość liczy się od daty z formularza.
- *Zapłacone wcześniej* (`payRule`, `PaySheet`): przycisk ✓ zapisuje najbliższy termin z prawdziwym dniem, a w razie potrzeby z inną kwotą i kontem. Dzień może być też przyszły. Po terminie wpis już jest, więc okno proponuje zmianę jego daty zamiast drugiego wpisu (`likelySame`). Płatność zrobioną później poprawia się we wpisie. Tryb czekania na potwierdzenie użytkownik odrzucił 2026-12-23 jako niepotrzebny.
- *Termin na dziś.* Dodanie, zmiana i wznowienie od razu zamieniają go na wpis (`runDue`). Dopiero baza wie, czy taki był, więc o saldo pyta po zapisie `useAskMissed`. „Zapłacone” pyta przed zapisem, jak każdy wpis.
- *Podpowiedzi* (`lib/recurring-hints.ts`) szukają w ostatnich 200 dniach wpisów bez zlecenia: co najmniej trzech w równych odstępach, w których kolejne kwoty różnią się najwyżej o jedną czwartą, albo dwóch co miesiąc z kwotą co do grosza. „Nie podpowiadaj” zapisuje klucz w `seen_notices`. Robi to też usunięcie płatności, bo jej dawne wpisy wyglądają potem jak ręczne.

**Kalendarz** (`app/(app)/kalendarz/`, `components/calendar/`). Miesiąc dzień po dniu, a obok wybrany dzień z jego wpisami; w węższym oknie dzień schodzi pod miesiąc.
- *Adres* ma miesiąc i konto (`miesiac`, `konto`), wybrany dzień jest tylko w przeglądarce. Kontrolki stoją w układzie, a siatka na stronie, więc wspólny stan daje im `CalendarNav`. Naprzód można przejść tak daleko, jak znane są terminy stałych płatności, czyli około 11 miesięcy (`canShowMonth`).
- *Saldo dnia* (`lib/calendar.ts`): dzisiejsze to suma widocznych kont, czyli kafel „Na kontach”, albo saldo wybranego konta. Wcześniejsze dni liczą się od niego wstecz, jak linia trendu na Pulpicie. Od jutra dochodzą wpisy z przyszłą datą i terminy stałych płatności; zwykłych wydatków Kalendarz nie zgaduje. Dni sprzed pierwszego wpisu i pierwszego podanego salda nie mają kwoty, bo byłaby zmyślona.
- *Kratka* mieści trzy wiersze albo dwa i „i jeszcze N”: wpisy i płatności od największej kwoty, a pod nimi transfery i zwroty. Wydatek ze zwrotem ma tu kwotę zapłaconą (`movedAmount`), bo tyle zeszło z konta tego dnia, a w panelu dnia koszt po zwrocie, jak w Transakcjach. Saldo nigdy nie jest ucięte wielokropkiem: w ciasnej kratce przechodzi do drugiej linii. Na telefonie kratka ma tylko dzień, skrócone saldo („27,4k”, `thousands` w `lib/money.ts`) i po kropce na wiersz, najwyżej cztery (`DayDots`), a nazwy i kwoty są w panelu wybranego dnia.
- *Zaplanowana stała płatność* w panelu dnia otwiera po kliknięciu swoją edycję, a najbliższy jej termin ma też „Zapłacone”.
- *Przeciąganie* (`useEntryDrag`, `useDayMoves`) działa myszą, z kratki i z panelu dnia, a takie same wpisy przechodzą razem. Z klawiatury i dotykiem dzień zmienia się w oknie wpisu. Nie da się przeciągnąć terminu stałej płatności, transferu, jego opłaty, zwrotu ani rozbicia skarbonki (`canMove`, `fixedDayReason`). Wpis od razu stoi na nowym dniu (`useOptimistic`), a salda przychodzą z odpowiedzią serwera.
- *Zapis i „Cofnij”* (`lib/day-move.ts`, `lib/server/day-moves.ts`): przeniesienie zmienia tylko datę i przechodzi przez `settle`. Cofnięcie oddaje dawny dzień i dawną ukrytą chwilę, z tą samą odpowiedzią na pytanie o saldo. Sama dawna data nie wystarcza: odpowiedź zostałaby we wpisie i przy następnej zmianie saldo policzyłoby się źle. Pilnuje tego symulacja w `lib/day-move.test.ts`.
- *Dane* (`lib/server/calendar.ts`): pełne wpisy są tylko z pokazywanych dni, a między nimi a dniem dzisiejszym same kwoty potrzebne do sald. O to samo pytają strona i zdanie w nagłówku (fragment `@zaplanowane`), a `cache` łączy to w jedno pobranie.

**Analityka** (`app/(app)/analityka/`, `components/analytics/`). Raport miesiąca albo roku, zawsze do dziś. Z Pulpitu otwiera go „Raport”.
- *Adres* ma miesiąc (`miesiac`) albo rok (`rok`). Kontrolki stoją w układzie, a karty na stronie, jak w Kalendarzu (`AnalyticsNav`). Kategoria, częsty zakup i dzień na mapie otwierają Transakcje z filtrem (`expensesHref`), największy i nietypowy wydatek swój wpis, a słupek w roku raport miesiąca.
- *Dane* (`lib/server/analytics.ts`): wszystkie karty liczą się z jednej listy wpisów, która przy miesiącu sięga 12 miesięcy wstecz. Salda dni daje `loadBalanceSource`, czyli ten sam kod co w Kalendarzu, więc obie zakładki pokazują te same kwoty. Gdy sald nie da się pobrać, reszta raportu działa.
- *Prognoza* (`lib/forecast.ts`): saldo z Kalendarza na ostatni dzień miesiąca minus zwykłe wydatki od jutra. Kalendarz ich nie zgaduje, więc jego kwota jest inna. Zwykłe wydatki to typowy tydzień (mediana z ostatnich 13), bez stałych płatności, liczony do dnia ostatniego wpisu, bo budżet bywa uzupełniany raz w tygodniu. Przez pierwsze trzy tygodnie jest to średnia bez jednorazowych zakupów, czyli takich od 800 zł i droższych niż wszystkie tańsze razem. Gdy nie ma tygodnia wpisów albo pięciu zakupów, zostają same zaplanowane płatności. Ostrzeżenie o limitach obejmuje tylko kategorie z limitem.
- *Miniony miesiąc* (i bieżący ostatniego dnia) ma w miejscu prognozy „Na koniec listopada”: ile było na kontach i jak się to zmieniło.
- *Porównanie z poprzednim miesiącem* pojawia się dopiero, gdy tamten jest zapisany w całości: pierwszy wpis najpóźniej 7. dnia i bez przerwy dłuższej niż trzy tygodnie (`monthScope`). Inaczej ktoś, kto zaczął 20 stycznia, zobaczyłby w lutym wydatki kilka razy większe. Wpisy ze stałych płatności się tu nie liczą, bo powstają same. Do tego czasu karty pokazują udział kategorii i mówią, od kiedy będzie porównanie.
- *Nietypowe wydatki* (`lib/unusual.ts`): ręczny wpis porównany z takimi samymi z 12 miesięcy, a gdy ich nie ma, z kategorią. Pierwszy zakup w nowej kategorii (lodówka) porównuje się ze zwykłym zakupem.
- *Progi prognozy i nietypowych wydatków* są dobrane na symulacji losowych budżetów o różnych zwyczajach i tylko tak należy je zmieniać. Próg, który wyglądał rozsądnie, brał cotygodniowe zakupy dużej rodziny za jednorazowe.
- *Rok:* średnia, najdroższy i najtańszy miesiąc liczą się z zamkniętych miesięcy zapisanych w całości, gdy są co najmniej dwa. „Największe wydatki” roku są bez stałych płatności, bo inaczej byłby to trzy razy czynsz.
- *Mapa dni* (`lib/day-map.ts`) obejmuje cały rok, bez stałych płatności. Odcienie zależą od zwykłych wydatków danej osoby, a dzień sprzed pierwszego wpisu jest pusty, a nie „bez wydatków”. Kliknięcie otwiera wszystkie wydatki dnia, więc suma w Transakcjach bywa większa. Tab wchodzi na jedną kratkę, a dalej chodzą po nich strzałki. Na dotyku dotknięcie tylko pokazuje dzień pod mapą, a do wpisów prowadzi stamtąd osobny przycisk.
- *Zdania* są w `lib/report-message.ts`. Własnych nazw kategorii nie umiemy odmienić, więc jest „na kategorię Siłownia”.

**Konta i transfery** (`app/(app)/konta/`, `components/accounts/`). Dwa pierwsze konta zakłada `loadAccounts` przy pierwszym otwarciu dowolnego widoku. Zasady sald są w części „Baza danych”.
- *Widok:* suma z udziałem każdego konta, karty kont, transfer wprost w widoku (data, opłata i opis po rozwinięciu), cztery ostatnie transfery i schowane konta. Karta konta mówi, ile z salda jest odłożone na cele albo ile na nie brakuje. Kliknięcie konta otwiera wyrównanie salda, a stamtąd edycję. Schowane konto znika z sumy i list wyboru, jego wpisy zostają. Napis „do wyrównania” ma konto z saldem sprzed migracji `balance_moment`.
- *Nowe konto* z saldem na wcześniejszy dzień dostaje stan z rana, więc liczą się wszystkie wpisy z tą datą i późniejsze.
- *Wyrównanie salda* (`lib/alignment.ts`): podana kwota staje się nowym punktem startu, liczonym od tej chwili. W historii nie ma wpisu „korekta”, więc dopisany później stary wydatek ani import wyciągu nie rozjadą salda. Okno pyta, czy wszystko z dziś na tym koncie jest już wpisane (`opening_complete`); bez odpowiedzi nie zapisze.
- *Nierozliczone przez bank:* okno wyrównania pokazuje dzisiejsze wpisy oraz zlecenia, transfery, zwroty i przelewy ze znajomymi z ostatnich 4 dni. To, co użytkownik odznaczy, aplikacja dolicza od razu. Jeśli taka kwota później się zmieni, trzeba wyrównać ponownie, bo wpis zapisany przed wyrównaniem salda już nie rusza.
- *Transfer* otwiera każdy widok przez `useTransferEditor()`. Gdy na koncie jest za mało, aplikacja ostrzega i pozwala zapisać mimo to. Prototyp blokuje, ale saldo bywa nieaktualne, a przelew w banku już się odbył (decyzja z 2026-12-23). Pieniądze odłożone na cele nie są wolne (`reservedOn`), więc ostrzega też o sięganiu po nie.
- *Opłata* nowego transferu trafia do „Rachunków”. Kategorię można potem zmienić jak w każdym wpisie i edycja transferu jej nie nadpisze.

**Pytanie o saldo** (`lib/balance-question.ts`). Użytkownik nie może musieć pamiętać o wyjątkach w liczeniu salda, więc gdy aplikacja nie wie, jak je policzyć, pyta przed zapisem. Godzin nikt nie wpisuje, a budżet bywa uzupełniany raz w tygodniu, więc pytań ma być mało i mają dotyczyć tego, co człowiek pamięta.
- *Kiedy:* o wpis albo transfer z datą równą `opening_date` konta, dodany już po ustawieniu salda albo przeniesiony na ten dzień lub na to konto (także z Ctrl K i przez przeciągnięcie w Kalendarzu). Mógł być przed tą chwilą albo po niej, bo ktoś dopisuje na przykład wieczorem poranne zakupy. Pytania nie ma, gdy przy wyrównaniu padło, że wszystko z tego dnia jest już wpisane. Poprawka i usunięcie nie pytają, bo wpis ma już swoją chwilę. Tak samo zmiana daty albo konta we wpisie zapisanym przed ustawieniem salda (`countedAlready`): był już w saldzie, więc w nim zostaje.
- *Jak brzmi:* „Kiedy to było?”, a odpowiedzi to „Przed 18:40” i „Po 18:40” (godzina ustawienia salda), każda z saldem, które z niej wyniknie.
- *Przyjmowany przelew od znajomego* ma inne pytanie: „Czy te pieniądze były już na koncie?”. Pada ono także wtedy, gdy wszystko inne było wpisane albo gdy przelew wysłano do 4 dni przed ustawieniem salda (`arrivalDate`), bo nie wiadomo, kiedy doszedł.
- *Zapis:* funkcje zapisu wołają `settle`, które z ruchu przed zmianą i po niej wylicza oba możliwe salda. Bez odpowiedzi akcja niczego nie zapisuje i zwraca `question`; przeglądarka pyta i ponawia zapis (`useAnsweredSave`). Odpowiedź trafia do kolumny `moment`: „przed” to chwila ustawienia salda, „po” to chwila zapisu. Gdy saldo się nie zmienia, komunikat mówi dlaczego (`unchangedNote`).
- *Każdy nowy zapis, który zmienia saldo, musi przechodzić przez `settle`.* Test `lib/balance-question.test.ts` symuluje losowe zapisy oraz prawdziwe nawyki (raz w tygodniu, na bieżąco) i porównuje saldo z bankiem.
- *Wpisy spoza wersji 2.0* (`lib/server/missed.ts`): stara wersja i zlecenia stałe nie pytają i zostawiają pusty `moment`. O taki wpis z dnia ustawienia salda, zapisany po tej chwili, pyta `MissedEntries` po otwarciu aplikacji i `useAskMissed` po zapisie stałej płatności.
- *Konta do wyrównania* (`opening_at` = null) działają po staremu: niepewny jest cały dzień, pytają też poprawka i usunięcie, a odpowiedź „przed” przesuwa saldo początkowe (`lib/server/settlement.ts`). O wpisy ze starej wersji nikt przy nich nie pyta. Ten tryb zniknie w etapie 8.

**Znajomi, przelewy i zwroty** (`app/(app)/znajomi/`, `components/friends/`). Prawdziwy przelew idzie w banku. W Budżecie nadawca wpisuje go raz, a zapis pojawia się u obu osób. Tabele i stany przelewu są w części „Baza danych”.
- *Zapraszanie* wymaga kodu, który znajomy sam podaje i może w każdej chwili zmienić. Nie ma listy ani podpowiedzi użytkowników, a loginu ani adresu nie da się sprawdzić. Gdy obie osoby wpiszą swoje kody, od razu są znajomymi.
- *Darowizna* to u nadawcy wydatek, a u odbiorcy przychód („Inne przychody”, do zmiany we wpisie).
- *Zwrot* to u nadawcy wydatek w wybranej kategorii, czyli jego część rachunku, a u odbiorcy obniża wskazany wydatek: kolacja za 100 zł po zwrocie 50 zł kosztowała 50 zł. Gdy odbiorca nie ma tego wydatku w aplikacji, może zapisać zwrot jako przychód.
- *Zawsze z „Przyjmij”.* Odbiorca wybiera konto, a przy zwrocie także wydatek (`offerExpenses`), i dopiero wtedy zmieniają się jego salda. Może też odrzucić; nadawca usuwa wtedy wpis albo zostawia go jako zwykły wydatek. Nieprzyjęty przelew nadawca może cofnąć.
- *Prośba o zwrot* ma kwotę i „za co”. Wysłana z wpisu („Poproś znajomego o zwrot”) bierze z niego tytuł i dzień, więc przy przyjmowaniu właściwy wydatek jest od razu zaznaczony, o ile pasuje dokładnie jeden. Proszony wybiera „Oddaję” albo „Odrzuć”.
- *Prywatność:* znajomy widzi moją nazwę oraz rodzaj, kwotę, tytuł, datę i stan wspólnych przelewów. Kont, sald, kategorii i pozostałych wpisów nie widzi. Opis zmieniony we wpisie po wysłaniu też do niej nie trafia.
- *Usunięcie znajomego* zostawia przyjęte przelewy u obu osób. Nieprzyjęte wracają do nadawców jak odrzucone, a prośby znikają.
- *Czytanie* jest w `lib/server/friend-transfers.ts`, a decyzje w `lib/server/friend-decisions.ts`. Wspólny wiersz i własny wpis zapisuje zawsze jedna funkcja bazy, a nie kilka zapytań z serwera.

**Powiadomienia** (`components/notifications/`): dzwonek w menu bocznym, a na telefonie w nagłówku widoku, liczy sprawy do decyzji i nieprzeczytane informacje. Jedne i drugie wynikają ze stanu, więc nieaktualne znikają same na każdym urządzeniu. Oba dzwonki otwierają tę samą listę (`NotificationsPanel` w powłoce).
- *Sprawy do decyzji* (`lib/notifications.ts`) to zaproszenia, prośby i przelewy od znajomych. Załatwia się je wprost z listy i dopiero wtedy schodzą z licznika.
- *Informacje* (`lib/notices.ts`) to przekroczony limit, jutrzejsza płatność i cel, który w ostatnich 7 dniach przeszedł 25, 50, 75 albo 100%. Klucz opisuje stan, np. miesiąc i kwotę limitu, więc nowa sytuacja jest znów nieprzeczytana. Otwarcie listy zapisuje klucze w `seen_notices`, a dawne sprząta (`lib/server/notices.ts`).
- *Odświeżanie:* po otwarciu aplikacji, po każdym zapisie, na sygnał z bazy (`useLiveSignal`) i po powrocie do karty. Sygnał odświeża też otwarty widok. Bez niego działa cała reszta.
- *Komunikat* przy otwartej aplikacji pokazuje się przy nowej sprawie do decyzji i przekroczonym limicie. O wpłacie na cel i zaplanowanej płatności mówi już komunikat po ich zapisaniu.
- *Dane* daje trasa `GET /powiadomienia`, a nie akcja serwera: akcje przeglądarka wysyła po kolei, więc pobieranie czekałoby na trwający zapis. Błąd przy informacjach nie zabiera spraw do decyzji.

**Wpisy i Ctrl K** (`components/entry/`, `app/(app)/wpisy/`). `EntryProvider` stoi w powłoce, więc okno wpisu i paletę Ctrl K otwiera każdy widok przez `useEntryEditor()` (`openNew`, `openEdit`, `openPalette`).
- *Zapis* robią akcje serwera (`saveEntryAction`, `deleteEntryAction`). To publiczne punkty wejścia, więc każda sama sprawdza sesję i dane (`lib/entry-input.ts`), a `reply` (`lib/server/reply.ts`) przez `refresh()` od razu odsyła odświeżony widok. Kategoria domyślna albo nowa, wpisana w oknie, powstaje dopiero razem z wpisem (`resolveCategory` w `lib/server/categories.ts`).
- *Podpowiadanie kategorii* (`lib/entry-memory.ts`): najpierw pamięć opisów z ostatnich 1000 wpisów („kawa” była ostatnio w Jedzeniu), potem nazwa kategorii w tekście, na końcu lista słów na start. Typ i kategoria wybrane przez użytkownika same się już nie zmieniają, także typ z przycisku „Dodaj przychód”. Słownik (razem z kontami i celami) przychodzi z `GET /wpisy/slownik` po otwarciu aplikacji i po każdym zapisie.
- *Edycja.* Zmiana typu czyści kategorię, a powrót do poprzedniego ją przywraca. Usuwanie prosi o potwierdzenie w tym samym oknie. Rozbicie skarbonki można tylko usunąć (`PiggyBreak`).
- *Wpis ze zwrotem albo z przelewu ze znajomym* (`linkedEntryError`): formularz pokazuje kwotę zapłaconą. Nie może ona spaść poniżej tego, co wróciło, rodzaju wpisu nie da się zmienić, a przelew nie może mieć daty z przyszłości. Pytanie przed usunięciem mówi, co stanie się u drugiej osoby (`removalQuestion`).
- *Ctrl K* (`lib/quick-entry.ts`): tekst z kwotą to gotowy wpis („kawa 14,50 wczoraj”), a bez kwoty przejście do widoku albo szukanie w Transakcjach. Zna „wczoraj”, „w środę” (ostatnia miniona), „30 grudnia” i „30.12” (najbliższy taki dzień, także w poprzednim roku). „12.10” bez innej liczby to kwota, a „+50” to przychód. Konto bierze z nazwy w tekście, także odmienionej („gotówką”, „z revoluta”); bez niej wpis idzie na główne. Po nieudanym zapisie otwiera się formularz z tymi danymi, żeby tekst nie przepadł.
- *Komunikat po dodaniu* liczy takie same wpisy z tego dnia: „Kawa: to już 4. raz dziś, razem 59,50 zł” (`lib/entry-message.ts`). Po wrzuceniu do skarbonki mówi, ile w niej jest.

**Transakcje** (`app/(app)/transakcje/`, `components/transactions/`): cała historia, nie jeden miesiąc. Filtry są w adresie (`q`, `typ`, `konto`, `cat`, `stale`, `od`, `do`, `min`, `max`, `sort`), a wyniki liczy serwer (`lib/server/history.ts`); kontrolki pokazują wybór od razu (`useOptimistic`).
- *Dwa tryby pobierania.* Pełna historia bez filtrów idzie porcjami po 200 wpisów, zawsze uciętymi na pełnym dniu, żeby suma dnia się zgadzała. Gdy jest filtr albo inne sortowanie, serwer pobiera wszystkie pasujące wpisy (partiami, limit PostgREST), liczy podsumowanie i oddaje po 100 wierszy. Kolejne strony: `GET /transakcje/strona` z `kursor`.
- *Łączenie takich samych wpisów* (`lib/entry-groups.ts`): ten sam dzień, kategoria (typ i nazwa) i opis, bez wielkości liter i polskich znaków, także z różnych kont (nazwy kont są w wierszu i w szczegółach). Tylko w widoku – w bazie wpisy zostają osobne. Wpis ze zwrotem albo z przelewu ze znajomym stoi zawsze osobno. Zakres kwot i sortowanie po kwocie dotyczą sumy wiersza. Wyłącza je przełącznik (ciasteczko `laczenie`).
- *Transfery i zwroty* (`lib/history-rows.ts`) stoją pod wpisami swojego dnia, bez znaku przy kwocie. Nie łączą się i nie wchodzą do sum: transfer nic nie kosztuje, a zwrot obniżył już swój wydatek. Przy filtrze typu, kategorii albo zleceń ich nie ma; same transfery pokazuje `typ=transfer`. W pełnej historii każda porcja pobiera je z tych samych dni co wpisy. Kliknięcie zwrotu pokazuje szczegóły i cofnięcie.
- *Cele i skarbonka.* Wpłata i wypłata to wiersz transferu z nazwą celu, a kliknięcie otwiera jej okno. Wpisy skarbonki stoją na liście bez znaku, nie wchodzą do sum i nie ma ich przy filtrach „Wydatki” i „Przychody”.
- *Filtr konta* zawęża wpisy już w bazie (główne obejmuje też puste `account_id`), więc łączenie i sumy dotyczą tylko tego konta.
- „Dziś” i godziny są zawsze w strefie `Europe/Warsaw` (`lib/today.ts`), bo serwer działa zwykle w UTC.

**Ustawienia** (`app/(app)/ustawienia/`, `components/settings/`): kategorie i hasło.
- *Kategorie* stoją w tej samej kolejności co na listach wyboru, z liczbą wpisów i stałych płatności (`category_usage()`). We własnej zmienia się nazwę, ikonę i kolor, a rodzaj tylko wtedy, gdy nic w niej nie ma, bo inaczej zmieniłyby się salda. W domyślnej zmienia się tylko ikonę i kolor, a jej wiersz w bazie powstaje przy pierwszej zmianie.
- *Usuwanie* własnej kategorii (`remove_category()`) w jednej transakcji przenosi jej wpisy i stałe płatności do wskazanej kategorii tego samego rodzaju, więc salda i sumy się nie zmieniają. Limit usuwanej kategorii znika. Skarbonki nie ma do wyboru, bo przeniesione tam wydatki przestałyby być wydatkami.
- *Wygląd* (`categoryLook`): w bazie są tylko klucze, a nieznany daje wygląd domyślny. Wybrany kolor mają krążek z ikoną i wykresy (`lib/chart-colors.ts`). Domyślna kategoria, której kolor ktoś wybrał dla innej, dostaje na wykresie wolny.
- *Hasło* (`changePassword` w `lib/supabase.ts`) idzie z przeglądarki prosto do Supabase, nigdy przez nasz serwer. Obecne sprawdza zwykłe logowanie, bo Supabase wymaga go przy zmianie tylko po włączeniu tego w panelu. Pozostałe urządzenia Supabase wylogowuje sam, ale tracą dostęp dopiero, gdy wygaśnie ich token, domyślnie w ciągu godziny.

**Bezpieczeństwo:** nagłówki w `next.config.ts` (tylko produkcja: strony nie da się osadzić w cudzej), publiczna rejestracja w Supabase wyłączona.

## Stary interfejs mobilny

Działa pod `/` i zniknie po przełączeniu; nowy opisuje „Telefon i dotyk” wyżej. Korzeń to `MobileApp` (`components/mobile/mobile-app.tsx`), renderowany przez `AppShell` dla `variant === "mobile"`. Ten sam provider danych, hooki i `lib/` co na komputerze; własne są tylko komponenty. Układ poszczególnych ekranów opisują komentarze w plikach.

**Widoki:** Kokpit (saldo z wykresem dzień po dniu z `balanceSeries`, przychody, wydatki, pasek budżetu), Historia (lista po dniach z `groupByDay`), Zlecenia, Raporty, a jako nakładki „Więcej” (konto, skarbonka, kategorie, wygląd, wersja) i listy przychodów lub wydatków. Przełącza je dolny pasek, przesunięcie w bok (`useViewSwipe`) albo „Wstecz”.

**Skarbonka** (sekcja w „Więcej”; w wersji 2.0 ta sama skarbonka jest jednym z celów). Wrzucenie to zwykły wydatek „Skarbonka” z formularza – w miesiącu i w raportach liczy się jak każdy wydatek. Rozbicie (`useBreakPiggyBank`) zapisuje przychód „Ze skarbonki” na całą zawartość z dzisiejszą datą. `summarizePiggyBank` (`lib/piggy-bank.ts`) układa wpisy obu kategorii po `date`, `created_at`, `id`: wrzucenia po ostatnim rozbiciu to bieżąca skarbonka (bez tych z datą w przyszłości – trafią do następnej), wcześniejsze odcinki to historia z kwotą wpisu rozbicia. Dzięki temu edycja starych wrzuceń nie zmienia stanu, a usunięcie wpisu rozbicia skleja skarbonki z powrotem. Wpisu rozbicia nie da się edytować, tylko usunąć (w obu wersjach).

**Nakładki w URL.** Formularz i ekrany na pełnym ekranie to parametry `?formularz=nowy|nowy-przychod|<uuid>|zlecenie|zlecenie-<uuid>` i `?ekran=wiecej|przychody|wydatki`. Otwarcie robi `pushState` ze znacznikiem `{ overlay: true }` w `history.state`, zamknięcie `history.back()`, więc systemowe „Wstecz” zamyka nakładkę zamiast wychodzić z aplikacji. Bez znacznika (odświeżona strona) parametr znika przez `replaceState`. `closeOverlay` jest odporne na podwójne wywołanie. Desktop czyści oba parametry.

**Formularze.** Kwota to pole tekstowe z `inputMode="decimal"`: separator na klawiaturze zależy od regionu telefonu, a na Androidzie klawiatura bywa szersza, dlatego `sanitizeAmountInput` zamienia kropkę na przecinek i przepuszcza tylko cyfry i 2 miejsca po przecinku. Stopka „Zapisz” podnosi się nad klawiaturę iOS przez `useKeyboardInset` (`visualViewport`). Zmiana typu w edycji (`setType`) czyści kategorię, powrót przywraca pierwotną; na desktopie edycja trzyma typ wpisu.

**Gesty.** Wiersz przesunięty w lewo odsłania „Edytuj” i „Usuń” (`lib/swipe.ts`, `useSwipeReveal`); akcje są też dostępne z klawiatury i dla czytnika ekranu. Zmiana widoku przesunięciem celowo nie działa od krawędzi ekranu, bo koliduje z gestem „Wstecz” Androida.

**Ikony i kolory kategorii** (`categoryStyle` w `lib/category-style.ts`): mapa w kodzie. Wyglądu wybranego w Ustawieniach 2.0 ta wersja nie pokazuje. Kategorie domyślne mają przypisaną ikonę Lucide i kolor; własne dostają ikonę ogólną i kolor z palety wyliczony z nazwy (bez wielkości liter i spacji, więc zawsze ten sam).

**Tokeny.** Zmienne CSS w `app/globals.css` pod `[data-ui="mobile"]` i `.dark [data-ui="mobile"]`. Panele z dołu (`components/ui/drawer.tsx`) renderują się w portalu, dlatego sam popup też ma `data-ui="mobile"`.

**PWA.** `app/manifest.ts`: „Budżet”, `display: "standalone"`, kolory z `THEME_COLORS.light`, ikony 192, 512 i maskable 512 w `public/icons/`. iOS: `metadata.appleWebApp` i `app/apple-icon.png` (180 px, bez przezroczystości). PNG powstają jednorazowo skryptem `design/ikony/render-icons.mjs` (Chrome headless), bo `next/og` nie obsługuje rozmycia z SVG; `lib/manifest.test.ts` pilnuje, żeby ikony istniały i miały zadeklarowany rozmiar. Bez trybu offline, service workera i powiadomień.

## Struktura katalogów

```
app/
  layout.tsx            layout (Server Component): czcionki (latin + latin-ext), viewport
                        (viewport-fit=cover, theme-color), appleWebApp, skrypt motywu, <ThemeSync />,
                        <Toaster />
  page.tsx              Server Component: <SessionGate><AppShell /></SessionGate>
  login/page.tsx        nowy ekran logowania (dokleja @budzet.local)
  (app)/                widoki wersji 2.0: layout.tsx (sesja, powłoka), pulpit/, transakcje/,
                        konta/ (z akcjami kont i transferów), budzety/ (limity i cele
                        z akcjami), stale/ (stałe płatności z akcjami), kalendarz/ (miesiąc dzień po dniu
                        i przenoszenie wpisów), analityka/ (raport miesiąca albo roku), znajomi/ (z akcjami i wydatkami do zwrotu),
                        powiadomienia/ (dane dzwonka, oznaczanie przeczytanych), ustawienia/ (kategorie
                        z akcjami i hasło), wpisy/ (akcje zapisu, słownik podpowiedzi),
                        [widok]/ (zastępczy ekran)
  glass.css, tlo/       wygląd wersji 2.0: tokeny, szkło, animacje wejścia; obrazy tła
  manifest.ts           manifest PWA (/manifest.webmanifest): standalone, kolory z THEME_COLORS
  icon.png, apple-icon.png  ikona karty (64 px) i ekranu początkowego iOS (180 px, pełne tło)
public/icons/           ikony PWA: 192, 512 i maskable 512 (z design/ikony/render-icons.mjs)
components/
  auth/session-gate.tsx bramka sesji (klient): sprawdzenie sesji, listener, przekierowanie
                        na /login; sesja dla dzieci przez useSession()
  glass/, shell/, start/, login/   wersja 2.0: kontrolki i szkło (grid.ts – siatka kart i zawijanie nazw
                        na dotyku, sheet-form.tsx – szkielet formularza w oknie, plot.tsx – części wykresów,
                        side-scroll.tsx – treść przewijana w bok, popover-shield.tsx – zasłona pod otwartą
                        listą, icon-picker.tsx i color-picker.tsx – wybór wyglądu konta, celu i kategorii),
                        powłoka z menu bocznym i dolnym paskiem, animacja startowa, formularz logowania
  dashboard/, transactions/, calendar/, analytics/, entry/, accounts/, budgets/, recurring/, friends/, notifications/, settings/   wersja 2.0:
                        karty Pulpitu, lista Transakcji, Kalendarz, Analityka, okno wpisu i Ctrl K, konta
                        z transferami i pytaniem o saldo, limity i cele z wpłatami, stałe płatności,
                        znajomi z przelewami i zwrotami, dzwonek, kategorie i hasło
  app-shell.tsx         wspólna podstawa obu starych wersji: useDashboardUrl + BudgetDataProvider,
                        wybór wersji (useUiVariant)
  desktop/              stary interfejs komputerowy: dashboard.tsx (zakładki, dialogi), formularze,
                        tabele, karty, Raporty, menu konta; recurring/ – zakładka „Zlecenia”
  mobile/               stary interfejs mobilny: mobile-app.tsx (korzeń z data-ui="mobile"),
                        nagłówek, dolny pasek, panele; podfoldery wg widoków
  shared/               wspólne dla obu wersji, niezależne od układu: signed-amount.tsx,
                        theme-toggle.tsx, budget-gauge.tsx (oponka budżetu w Raportach),
                        error-alert.tsx (błąd wczytywania, opcjonalnie „Spróbuj ponownie”),
                        empty-state.tsx (pusty stan listy), list-skeleton.tsx (szkielet
                        listy w trakcie wczytywania); trafia tu tylko to, czego używają obie wersje
  ui/                   komponenty shadcn/ui (nie edytować ręcznie bez potrzeby),
                        m.in. dropdown-menu.tsx (Menu z Base UI), drawer.tsx (panel z dołu,
                        Drawer z Base UI, z uchwytem i safe-area), skeleton.tsx (szkielet
                        w kolorze `currentColor`, więc pasuje do każdej karty i motywu), chart.tsx (rozmiar
                        wykresu mierzony samodzielnie i podawany liczbowo; zerowy pomiar
                        w schowanym widoku jest pomijany, bez ostrzeżeń Recharts)
lib/
  budget.ts             typy, formatowanie, okres (Period, currentPeriod), zakresy dat,
                        kwoty i sumy w groszach (parseAmount, computeTotals), wspólne
                        formatery dat (DAY_MONTH, DAY_MONTH_YEAR, WEEKDAY, parseDateKey)
  categories.ts         kategorie domyślne, listy wyboru, komunikat o blokadzie usunięcia,
                        istniejąca kategoria o nazwie (existingCategoryValue), blokada
                        duplikatów (duplicateCategoryMessage)
  piggy-bank.ts         skarbonka: stan od ostatniego rozbicia i historia (summarizePiggyBank),
                        opisy dat i liczby wrzuceń
  amount-input.ts       czyszczenie wpisywanej kwoty w mobile (przecinek, 2 miejsca)
  report-groups.ts      Raporty: grupowanie wpisów wg typu i kategorii (sumy w groszach),
                        udział w procentach (share); kolory nadaje widok
  balance-series.ts     saldo narastająco dzień po dniu (wykres w Kokpicie mobilnym, grosze)
  transaction-groups.ts grupowanie wpisów po dniach z sumą dnia, etykiety dni („Dziś”, „Jutro”)
  swipe.ts              logika gestów: przesunięcie wiersza (kierunek, próg, przyciąganie), zmiana widoku
  category-style.ts     ikona Lucide i kolor kategorii: wygląd z Ustawień (categoryLook, 2.0) i stała
                        mapa starej wersji (categoryStyle); palette.ts – wspólna paleta kolorów
  queries.ts            zapytania do Supabase (dane miesiąca/roku/skarbonki, zapisy, usuwanie)
  recurring.ts          zlecenia stałe: typy, presety, walidacja formularza, opisy (czysta logika)
  recurring-queries.ts  zlecenia stałe: CRUD, wstrzymanie, RPC materialize/upcoming
  filters.ts            filtry i sortowanie Historii + zapis w URL (czysta logika)
  dashboard-url.ts      stan widoku w URL: zakładka (VIEWS), okres, filtry, w mobile także
                        formularz (`formularz`) i ekran „Więcej” (`ekran`) (czysta logika)
  transaction-input.ts  walidacja formularza transakcji (czysta logika)
  errors.ts             wspólne komunikaty błędów Supabase (errorMessage) i rzuconych
                        wyjątków (thrownMessage – hooki zapisu łapią je w try/finally,
                        żeby przycisk nie został zablokowany)
  theme.ts              motyw: wybór, rozwiązanie wg systemu, skrypt do <head>
  ui-variant.ts         wersja interfejsu: ręczny wybór vs szerokość ekranu, opcje przełącznika
  hooks/
    budget-data.tsx     BudgetDataProvider + useBudgetData / useRecurringData / useYearlyData /
                        usePiggyBankData; osobny kontekst na każdą część danych, więc
                        wczytanie zleceń, roku czy skarbonki nie przerysowuje reszty
    use-break-piggy-bank.ts  rozbicie skarbonki (przychód „Ze skarbonki” z dzisiejszą datą)
    use-transaction-form.ts  stan i zapis formularza transakcji (dodawanie i edycja);
                             `setType` (mobile) czyści kategorię, w edycji powrót ją przywraca
    use-delete-transaction.ts  usuwanie transakcji z potwierdzeniem (desktop i mobile)
    use-recurring-rule-form.ts  stan, walidacja i zapis formularza zlecenia (desktop i mobile)
    use-recurring-actions.ts    wstrzymanie i usuwanie zlecenia (desktop i mobile)
    use-swipe-reveal.ts      zdarzenia pointer* dla przesunięcia wiersza (mobile)
    use-category-actions.ts  formularz kategorii (dodawanie/edycja) i usuwanie z blokadą
                             dla używanych (desktop i mobile)
    use-keyboard-inset.ts    wysokość klawiatury ekranowej (visualViewport, iOS)
    use-dashboard-url.ts     stan widoku z URL (useSyncExternalStore, push/replace);
                             nakładki mobilne: openForm/openScreen/closeOverlay
    use-visited.ts      widoki odwiedzone choć raz (montowanie od pierwszej wizyty)
    preference-store.ts      ustawienie urządzenia: localStorage + matchMedia
    use-theme.ts        useTheme + ThemeSync (klasa `dark` na <html>)
    use-ui-variant.ts   useUiVariant
  *.test.ts             testy Vitest czystej logiki
  navigation.ts         widoki wersji 2.0: menu, adresy, odpowiedniki w starej wersji
  ui-cookies.ts         ustawienia widoku w ciasteczkach (menu, łączenie wpisów)
  session-cookies.ts    opcje ciasteczek sesji; supabase-env.ts – zmienne środowiskowe
  paging.ts             pobieranie długich list partiami (fetchAllPages) i wierszy po id (fetchByIds)
  history-query.ts      Transakcje 2.0: zapytanie w adresie, filtry, strony (czysta logika)
  history-rows.ts       wspólna lista wpisów, transferów i zwrotów, sumy dni i podsumowanie
                        (czysta logika)
  entry-groups.ts       łączenie takich samych wpisów (czysta logika)
  accounts.ts           konta: które ma wpis, co jest do wyboru, suma w czasie (czysta logika)
  account-style.ts      ikony i kolory kont; account-input.ts – sprawdzanie formularza konta
  transfers.ts          transfery: nazwy, komunikaty, ostrzeżenie o saldzie; transfer-input.ts –
                        sprawdzanie formularza (czysta logika)
  alignment.ts          wyrównanie salda: czego bank mógł jeszcze nie rozliczyć (czysta logika)
  balance-question.ts   kiedy pytać o saldo i ile wyniesie po zapisie (czysta logika)
  friends.ts            znajomi: stany, kod, odpowiedź na zaproszenie; friend-input.ts – sprawdzanie
                        formularzy przelewu i prośby (czysta logika)
  friend-transfers.ts   przelewy i prośby: co jest do zrobienia i jak to nazwać (czysta logika)
  refunds.ts            zwroty i wydatki, których mogą dotyczyć (czysta logika)
  notifications.ts      sprawy do decyzji ze stanu zaproszeń i przelewów; notices.ts – informacje
                        o limitach, płatnościach i celach (czysta logika)
  action-result.ts      odpowiedź akcji serwera: błąd, komunikat, pytanie o saldo
  limits.ts             limity: wykorzystanie, plan odkładania, opisy; limit-input.ts – sprawdzanie
                        formularza (czysta logika)
  goals.ts              cele: ile w nich jest, terminy, odłożona suma w czasie; goal-input.ts –
                        sprawdzanie formularzy, goal-style.ts – ikony (czysta logika)
  recurring-plan.ts     stałe płatności 2.0: koszt roczny, grupy, opisy; recurring-input.ts – sprawdzanie
                        formularzy, recurring-hints.ts – podpowiedzi powtarzanych płatności
                        (czysta logika)
  calendar.ts           Kalendarz 2.0: dni miesiąca, saldo każdego dnia, wiersze kratek (czysta logika)
  day-move.ts           przeniesienie wpisów na inny dzień i jego cofnięcie (czysta logika)
  analytics.ts          Analityka 2.0: okres z adresu, kategorie z trendem, tygodnie, miesiące roku,
                        zakupy; report-message.ts – zdania raportu (czysta logika)
  forecast.ts           prognoza końca miesiąca; unusual.ts – nietypowe wydatki, day-map.ts – mapa dni
                        (czysta logika)
  search-params.ts      parametry strony z Next jako URLSearchParams
  form-input.ts         wspólne narzędzia sprawdzania formularzy po stronie serwera
  dashboard.ts          Pulpit 2.0: sumy miesięcy, płatności przed nami, stan miesiąca (czysta logika)
  month-message.ts      zdania karty głównej Pulpitu (czysta logika)
  chart-colors.ts       kolory kategorii na wykresach 2.0 (czysta logika)
  category-settings.ts  Ustawienia: lista kategorii i dokąd przenieść wpisy usuwanej; category-input.ts –
                        sprawdzanie formularza (czysta logika)
  password.ts           zmiana hasła: sprawdzanie pól i komunikaty (czysta logika)
  entry-input.ts        sprawdzanie wpisu po stronie serwera (czysta logika)
  entry-memory.ts       podpowiadanie kategorii z opisu (czysta logika)
  entry-message.ts      komunikat po dodaniu wpisu
  quick-entry.ts        Ctrl K: tekst → wpis (czysta logika)
  money.ts, today.ts    kwoty z groszy („7 400,00 zł”, „7 400”), „dziś” i powitanie w polskiej strefie
  server/history.ts     pobieranie historii (wpisy, transfery i zwroty)
  server/categories.ts  kategorie: pobieranie, wybór z formularza i zakładanie przy pierwszym użyciu;
                        server/category-settings.ts – zapisy z Ustawień
  server/limits.ts      limity: pobieranie i zapis
  server/goals.ts       cele i skarbonka: pobieranie, zakładanie, zmiana, wznowienie;
                        server/goal-moves.ts – wpłaty, wypłaty, zakończenie, rozbicie
  server/recurring.ts   stałe płatności: pobieranie, zapis, „Zapłacone”, wstrzymanie, podpowiedzi
  server/calendar.ts    dane Kalendarza; server/day-moves.ts – zapis przeniesienia wpisów
  server/analytics.ts   dane Analityki
  server/notices.ts     informacje dla dzwonka i oznaczanie przeczytanych
  server/dashboard.ts   pobieranie danych Pulpitu
  server/entries.ts     wpisy z podanych dni, zapis, zmiana i usuwanie wpisu, słownik podpowiedzi
  server/accounts.ts    konta z saldami; server/transfers.ts – transfery z opłatą
  server/alignment.ts   wyrównanie salda; server/missed.ts – wpisy, o które nikt nie zapytał;
                        server/settlement.ts – poprawka sald sprzed ukrytej chwili (do etapu 8)
  server/friends.ts     znajomi, kod i zaproszenia; server/friend-links.ts – z kim jest przelew
                        z danego wpisu
  server/friend-transfers.ts  czytanie przelewów i próśb; server/friend-decisions.ts – decyzje
  server/refunds.ts     zwroty; server/refund-offer.ts – wydatki do wyboru przy przyjmowaniu
  server/reply.ts       wynik zapisu → odpowiedź akcji; server/outcome.ts – błąd albo wartość
  server/session.ts     sesja po stronie serwera: requireSession, readSession
  supabase.ts           klient Supabase dla przeglądarki (tworzony leniwie – rzuca wyjątek przy pustym .env),
                        signOut() dla obu wersji, changePassword()
  auth.ts               login ↔ e-mail
supabase/schema.sql     schemat bazy + RLS
design/v2/              wzór wersji 2.0: index.html (klikalny prototyp, otwierany w przeglądarce)
                        i tlo.svg (rysunek tła, z którego powstał obraz ostry i rozmyty)
design/ikony/           źródła obecnych ikon (ikona.svg, ikona-pelna.svg – bez zaokrągleń dla
                        maskable/iOS) i render-icons.mjs; folder design/ jest poza tsconfig i ESLint
```

Przepływ danych:

- `SessionGate` wpuszcza zalogowanego użytkownika, `AppShell` czyta stan z URL (`useDashboardUrl`) i stawia `BudgetDataProvider` nad wybraną wersją. Przełączenie wersji nie gubi więc ani stanu widoku, ani danych.
- Provider (`lib/hooks/budget-data.tsx`) dostaje okres z URL i trzyma kategorie, transakcje miesiąca, zlecenia, dane roku i wpisy skarbonki. Miesiąc pobiera jedno `fetchDashboardData` (`date >= start AND date < następny miesiąc`); zlecenia, rok i skarbonka pobierają się leniwie, przy pierwszym użyciu `useRecurringData` / `useYearlyData` / `usePiggyBankData`, i zostają w providerze; `refresh` odświeża też te już pobrane rok i skarbonkę. Przed pierwszym pobraniem raz idzie `materializeRecurring()`. Numery żądań chronią przed nadpisaniem nowszych danych spóźnioną odpowiedzią. Zmiana okresu (także przez „Wstecz”) czyści stare dane w trakcie renderu.
- Zapisy idą przez `lib/queries.ts` i `lib/recurring-queries.ts`; potem `afterSave` / `afterChange` / `refresh` z providera. Komponenty nie importują `getSupabase` (wylogowanie to `signOut()` z `lib/supabase.ts`, tylko na tym urządzeniu; pozostałe kończy zmiana hasła; przekierowanie na /login robi tylko listener w `SessionGate`).
- Kontenery (zakładki, formularze, dialogi zapisu) czytają dane z hooków; komponenty prezentacyjne (`TransactionsTable`, `RecurringRulesList`, `UpcomingList`, `SummaryCards`, `BudgetGauge`, mobilne karty i listy) dostają propsy. Logika wspólna dla obu wersji jest w `lib/` i hookach; komponent trafia do `components/shared/` tylko wtedy, gdy używają go obie wersje.
- Lista Historii to `filterTransactions(monthTransactions, …)` w `useMemo`, bez dodatkowych zapytań.

## Konwencje i pułapki

- **Prawie wszystkie komponenty są klienckie** (`"use client"`), bo powstały, gdy sesja Supabase była w `localStorage`. Dziś sesja jest w ciasteczkach (`@supabase/ssr`), widzi ją też serwer (`lib/server/session.ts`, `proxy.ts`), z czego korzystają widoki 2.0 z `app/(app)/`. W starym interfejsie po stronie serwera są tylko `app/layout.tsx` i `app/page.tsx`. React Server Components stosuj tam, gdzie komponent nie potrzebuje sesji ani stanu.
- **Stała z pliku `"use client"` w komponencie serwerowym** jest odnośnikiem do modułu, a nie wartością. Typy i lint tego nie widzą, a klasy CSS po prostu nie działają. Wspólne stałe trzymamy w osobnym pliku bez dyrektywy (wzór: `components/recurring/rule-grid.ts`).
- **Lint `react-hooks/set-state-in-effect`:** nie wołaj `setState` synchronicznie w ciele `useEffect` (tylko w `.then()`). Reset stanu przy zmianie propsa rób przez „dopasowanie stanu podczas renderu” (przykład: `wasOpen` w `new-category-drawer.tsx`), a świeży stan dialogów przez zmianę `key` (`editKey`).
- **URL i `useSearchParams`:** stan widoku czytamy przez `useSyncExternalStore` z `window.location`, nie przez `useSearchParams` – Next aktualizuje ten drugi po `pushState` w `startTransition`, więc pole sterowane z URL gubiłoby litery.
- **Bez danych z bazy w `layout.tsx` widoku.** Next trzyma układ w pamięci przeglądarki i pokazuje go ponownie przy wejściu z menu, więc liczba w nagłówku bywała nieaktualna po dodaniu wpisu w innym widoku. Zmienną część nagłówka robimy jako osobny fragment (parallel route: `@nazwa` z plikami `page`, `loading` i wymaganym `default`), wzór: `app/(app)/pulpit/@platnosci/`.
- **„… is not a function” przy działającym `next dev`.** Serwer trzyma w pamięci moduły, które już wczytał, i nie podmienia w nich nowych eksportów, więc funkcja dopisana do istniejącego pliku bywa dla niego niewidoczna. Ponowny zapis pliku nie pomaga, wystarcza restart (bez kasowania `.next`). Z `next dev --no-server-fast-refresh` problemu nie ma (sprawdzone 2026-12-23 na Next 16.4.5).
- **Odczyt po zapisie w jednym renderze.** Takie samo zapytanie `GET` Next wykonuje w trakcie renderu tylko raz, więc drugi odczyt dostaje starą odpowiedź. Wyłącza to własny sygnał: `.abortSignal(new AbortController().signal)` (wzór: `selectAccounts` w `lib/server/accounts.ts`).
- **`cache()` z Reacta działa tylko w renderze.** W trasach `route.ts` i akcjach serwera każde wywołanie pyta bazę od nowa, więc pobrane dane przekazujemy dalej parametrem (wzór: `known` w `saveMove`).
- **Nowy parametr funkcji SQL:** `create or replace` z inną listą parametrów zakłada drugą funkcję obok starej. Najpierw `drop function if exists` ze starą sygnaturą, a po utworzeniu od nowa `revoke` i `grant` (wzór: migracja `balance_moment`).
- **Trigger sięgający do innej tabeli musi mieć `SECURITY DEFINER`.** Przy usuwaniu użytkownika w panelu Supabase działa w roli, która naszych tabel nie widzi, i całość kończy się „permission denied” (wzór: `goal_changed` w migracji `limits_goals`).
- **Listy z uciętym tekstem w siatce:** `grid grid-cols-1`, nie samo `grid`. Bez tego długa nazwa rozpycha kartę, zamiast skończyć się wielokropkiem.
- **Safari liczy inaczej niż Chrome.** W oknie (`<dialog>`) o wysokości `h-fit` treść z `h-full` ma tam 0 px, więc okna nie widać (stąd `FORM_SHEET_BODY`). Wysokość wiersza Safari ucina do pełnych pikseli, więc przesunięcie o kilka wierszy liczymy w %, a nie w `em` (`.reel`). Nowe widoki sprawdzamy w obu przeglądarkach.
- **Klasy na telefon w oknach.** `@max-[600px]:` działa tylko wewnątrz przewijanej tafli. Okno (`<dialog>`) i lista (`popover`) stoją poza nią, więc taka klasa po cichu nic tam nie robi, a `touch:` reaguje tylko na ekran dotykowy. W oknach używamy `max-sm:` i `max-md:`.
- **Tafla musi zostać `relative`, a korzeń powłoki `overflow-clip`.** Napisy `sr-only` są ustawione absolutnie i bez `relative` nie przewijały się z treścią, tylko wystawały poza ekran, a przeglądarka potrafiła przesunąć do nich całą powłokę. `overflow-hidden` tego nie blokuje.
- **Telefon trzymany poziomo ma zwykle mniej niż 400 px wysokości.** Każda lista i każde okno potrzebuje `max-h` i przewijania, inaczej górne pozycje uciekają poza ekran (tak było z „Więcej”).
- **Sprawdzanie telefonu:** szerokości 320, 360, 390 i 430 px, poziomo 667 × 375 i 844 × 390, z długimi nazwami i dużymi kwotami, w Chrome z emulacją dotyku i w silniku Safari. Potem porównanie z wyglądem na komputerze.
- **Podgląd na telefonie z `npm run dev`:** Next blokuje skrypty dla obcych adresów, więc strona się otwiera, ale żaden przycisk nie działa. Adresy `192.168.0.*` są dopuszczone w `next.config.ts` (`allowedDevOrigins`); w innej sieci trzeba dopisać jej początek i zrestartować serwer.
- **Kolumna `minmax(110px, 172px)` w siatce** rośnie do maksimum, zanim `1fr` dostanie cokolwiek, więc w wąskiej karcie znika nazwa obok. Najciaśniejszy układ dwóch kolumn kart to okno 1280 px z rozwiniętym menu; nowe widoki sprawdzamy także tam.
- **`history.pushState` / `replaceState`:** przekazujemy tylko własny znacznik. Next dokleja swój stan sam, a z `__NA` od nas pominąłby aktualizację routera.
- **Ustawienia w `localStorage`** (motyw, wersja) zawsze przez `createPreferenceStore` (`try/catch`, synchronizacja między kartami). Przy hydratacji `useSyncExternalStore` daje najpierw wartość serwerową – nie stosuj jej do DOM przed hydratacją (wzór: `ThemeSync`).
- **Wycięcia ekranu:** `viewport-fit=cover`, więc stałe paski przy krawędzi muszą mieć odstęp `env(safe-area-inset-*)`. W wersji 2.0 dają go marginesy `--shell-*`.
- **Select z Base UI** przyjmuje `items` (mapa wartość → etykieta), a `onValueChange` może dostać `null`.
- **Menu z Base UI** (`components/ui/dropdown-menu.tsx`): przycisk otwierający podajemy przez `render` (`<DropdownMenuTrigger render={<Button … />}>`), `DropdownMenuLabel` musi leżeć wewnątrz `DropdownMenuGroup`, a `CheckboxItem` domyślnie nie zamyka menu (sortowanie ma `closeOnClick`). `checked` musi być zawsze `boolean` – `undefined` przy pierwszym renderze (np. stary stan po Fast Refresh) robi z pola niekontrolowane i Base UI zgłasza ostrzeżenie „uncontrolled → controlled”.
- **Kwoty:** wpis z formularza zawsze przechodzi przez `parseAmount` (spacje pomijane, `,` lub `.`, najwyżej 2 miejsca po przecinku, od 0,01 do `MAX_AMOUNT` = 99 999 999,99, czyli limit `numeric(10,2)`). Ten sam limit obowiązuje zlecenia, choć ich kolumna ma `numeric(12, 2)`, bo wykonanie trafia do `transactions`. Sumy liczymy w groszach (`toGrosze` / `fromGrosze`), nie przez dodawanie liczb zmiennoprzecinkowych.
- **Strefy czasowe:** daty po stronie klienta liczy `dateKey` w strefie urządzenia (nigdy `toISOString()`, które przesuwa dzień). „Dziś” w formularzach to więc dzień urządzenia, a `materialize_recurring()` liczy „dziś” w `Europe/Warsaw`. Różnica wychodzi tylko poza polską strefą czasową i świadomie jej nie wyrównujemy.
- **Limit wierszy PostgREST** (`max_rows`, domyślnie 1000): zapytanie, które może zwrócić więcej, pobiera dane partiami przez `range()` z pełnym sortowaniem (wspólne `fetchAllPages`, używane przez `fetchYearlyTransactions` i `fetchPiggyBankEntries`). Dane miesiąca idą jednym zapytaniem.
- **Recharts** w ukrytym panelu/karcie ma szerokość 0 i nie rysuje wykresu – to nie błąd w kodzie.
- Pakiet `cn` (od shadcn) zastępuje `clsx` + `tailwind-merge`; importuj `cn` z `@/lib/utils`.
- **Sprawdzenia** (każde zadanie zamyka się wszystkimi czterema): `npm run typecheck`, `npm run lint`, `npm test` (Vitest 4 – tylko `lib/**/*.test.ts`, bez Supabase), `npm run build`.
