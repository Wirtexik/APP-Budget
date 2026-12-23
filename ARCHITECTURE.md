# Architektura – Budżet

Aplikacja do prowadzenia domowego budżetu (przychody, wydatki, kategorie, historia, raporty). Interfejs po polsku.

Ten plik opisuje to, **co działa dziś**: jedną warstwę danych i dwa interfejsy, komputerowy i mobilny. Trwa przebudowa na wersję 2.0 z jednym nowym interfejsem (gałąź `v2`); jej ustalenia i etapy są w [DO_ZROBIENIA.md](DO_ZROBIENIA.md), a wzór wyglądu w [design/v2/index.html](design/v2/index.html). Baza, `lib/` i konwencje poniżej obowiązują w obu wersjach; oba obecne interfejsy znikną po przełączeniu.

## Stack

- **Next.js 16** (App Router) + **React 19** + **TypeScript** (tryb ścisły, bez `any`)
- **Tailwind CSS 4** + **shadcn/ui** (styl `base-nova`, oparty na Base UI, nie Radix) – komponenty w `components/ui/`
- **Lucide** (`lucide-react`) – ikony; **Recharts** – wykresy starego interfejsu (wersja 2.0 rysuje je w SVG); **Sonner** – komunikaty (toast)
- **Supabase** (`@supabase/supabase-js`) – baza PostgreSQL i logowanie
- Zmienne środowiskowe: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (szablon: `.env.example`, prawdziwe wartości w `.env.local`, który jest w `.gitignore`)

## Baza danych (Supabase)

Źródło prawdy: [`supabase/schema.sql`](supabase/schema.sql) + migracje z `supabase/migrations/`. Plik odtworzony z prawdziwej bazy 2026-10-18 (kolumny, typy, wartości domyślne, RLS), klucze obce, CHECK i indeksy sprawdzone 2026-10-29. Migracja [`20261109120000_rls_indexes_hardening.sql`](supabase/migrations/20261109120000_rls_indexes_hardening.sql): polityki RLS z `(select auth.uid())` (liczone raz na zapytanie), indeksy `transactions (user_id, category_id)` i `recurring_rules (category_id)`, `CHECK (amount <= 99999999.99)` w `recurring_rules` (limit transakcji) oraz trigger `transactions_check_category` – transakcja może wskazywać tylko kategorię swojego użytkownika (klucz obcy nie widzi RLS; zlecenia mają to samo w `recurring_rules_before_write`). Migracja [`20261223120000_accounts_transfers.sql`](supabase/migrations/20261223120000_accounts_transfers.sql) (konta i transfery, uruchomiona 2026-12-23) zostawiła kopię `categories`, `transactions` i `recurring_rules` w schemacie `kopia`: API go nie widzi, a RLS bez polityk nikogo nie wpuszcza.

`user_id` w `categories` i `transactions` wskazuje na `auth.users` **bez `ON DELETE`**, więc konta z danymi nie da się usunąć w Auth, dopóki nie usunie się jego wierszy (`recurring_rules` ma `CASCADE`).

Wszystkie `id` to `uuid` (`gen_random_uuid()`). `user_id` w `categories` i `transactions` **nie ma wartości domyślnej** – aplikacja wysyła go sama.

**`categories`** – `id`, `user_id`, `name`, `type` (`'wydatek'` lub `'przychod'`), `created_at`.

**`transactions`** – `id`, `user_id`, `category_id` → `categories.id` (w bazie dopuszcza NULL), `amount` (`numeric(10,2)`, maks. 99 999 999,99, `CHECK (amount > 0)` z migracji [`20261029120000_transactions_amount_check.sql`](supabase/migrations/20261029120000_transactions_amount_check.sql), która dodaje też indeks `(user_id, date)`), `date` (`date`), `description` (opcjonalny), `created_at` (`default now()`), `recurring_rule_id` → `recurring_rules.id` (`ON DELETE SET NULL`, unikalne razem z `date`), `account_id` → konto (null = konto główne: wszystkie wpisy sprzed kont i te ze starej wersji), `transfer_id` → transfer, którego wpis jest opłatą (`ON DELETE CASCADE`, najwyżej jeden na transfer).

**`recurring_rules`** (zlecenia stałe, migracja [`supabase/migrations/20261018120000_recurring_rules.sql`](supabase/migrations/20261018120000_recurring_rules.sql)) – `category_id` (`RESTRICT`), `amount`, `description`, `frequency` (`daily`/`weekly`/`monthly`/`yearly`) × `interval_count`, `start_date`, `end_date`, `max_occurrences`, `is_active`, `account_id` (opcjonalne; wpis ze zlecenia dostaje jego konto, wybór w interfejsie dojdzie w etapie 6). Kolumny `run_index`, `occurrences_count`, `next_run_date` są wewnętrzne: trigger nadpisuje to, co wyśle klient, a zmienia je tylko `materialize_recurring()`.

- N-ty termin = `start_date + N × okres` (31. dzień → ostatni dzień krótszego miesiąca, bez dryfu).
- Transakcje tworzy RPC `materialize_recurring()` (idempotentne, nadrabia zaległe terminy, „dziś” liczone w `Europe/Warsaw`). Wywołuje je aplikacja przy otwarciu oraz `pg_cron` raz dziennie o 23:05 UTC (migracja [`supabase/migrations/20261023120000_recurring_cron.sql`](supabase/migrations/20261023120000_recurring_cron.sql); działa jako `postgres`, więc obejmuje wszystkich użytkowników). Podgląd przyszłych terminów: RPC `upcoming_recurring(p_until)`.
- Wstrzymanie i zmiana harmonogramu nie nadrabiają przeszłości. Nowe zlecenie z datą startu w przeszłości nadrabia w bazie, ale aplikacja na to nie pozwala (`validateRuleInput` blokuje start i koniec w przeszłości; przy edycji niezmieniona data startu może być przeszła).

**`accounts`** – `name` (niepowtarzalna u użytkownika, bez wielkości liter i spacji na brzegach), `kind` (`bank`/`oszczednosci`/`portfel`/`gotowka`/`inne`), `icon` i `color` (klucze z `lib/account-style.ts`, null = wygląd domyślny dla rodzaju), `opening_balance` (może być ujemne) z `opening_date`, `is_main`, `is_hidden`. Konto główne jest jedno; nie da się go schować (`CHECK`) ani usunąć (polityka `restrictive`, wynik: 0 wierszy). Konta z wpisami, transferami albo zleceniami baza nie usunie.

**`transfers`** – `from_account_id`, `to_account_id` (różne), `amount`, `date`, `description`. Transfer nie jest wydatkiem ani przychodem. Jego opłata to zwykły wydatek w `transactions` z `transfer_id`, więc widzą ją wszystkie raporty, także stare.

- *Saldo* = `opening_balance` + wpisy ± transfery z datą od `opening_date` do dziś. Wpisy sprzed `opening_date` go nie zmieniają. Liczy je RPC `account_balances()`.
- `set_account_balance(konto, kwota)` ustawia nowy punkt startu z dzisiejszą datą, `ensure_accounts()` zakłada „Konto główne” i „Gotówkę” z saldem 0, a `save_transfer(…)` zapisuje transfer razem z opłatą (albo oba wiersze, albo żaden).
- *Klucze obce są złożone*, np. `(user_id, account_id) → accounts (user_id, id)`, więc baza sama pilnuje, że konto i transfer należą do tego samego użytkownika. To wzór dla nowych tabel; trigger nie jest potrzebny.

Zasady, na których opiera się cała aplikacja:

- **Kwota jest zawsze dodatnia.** Czy wpis to przychód czy wydatek, wynika wyłącznie z `categories.type`. Zmiana typu kategorii przeklasyfikowuje więc wszystkie jej dotychczasowe transakcje (dialog edycji kategorii ostrzega o tym).
- **`created_at` jest wymagane** – służy jako drugie kryterium sortowania przy tej samej dacie (`date desc, created_at desc, id desc`).
- **RLS włączone na wszystkich tabelach**, polityka `for all` z warunkiem `auth.uid() = user_id`. To RLS jest prawdziwym zabezpieczeniem danych; klucz `anon` jest publiczny z założenia. Brak polityki `UPDATE`/`DELETE` nie zwraca błędu, tylko 0 wierszy – kod to wykrywa i pokazuje komunikat.
- **Każda nowa tabela musi mieć jawne `GRANT`.** Od 30.10.2026 Supabase nie daje nowym tabelom w `public` domyślnego dostępu przez Data API – bez uprawnień aplikacja dostaje `permission denied`. Migracja tworząca tabelę kończy się więc poleceniami `revoke all on table public.<tabela> from anon;` i `grant select, insert, update, delete on table public.<tabela> to authenticated, service_role;` (wzór: migracja `accounts_transfers`). Starsze tabele mają też uprawnienia dla `anon`, ale RLS nie pokazuje mu żadnych wierszy. `GRANT` otwiera tylko dostęp do tabeli; to, które wiersze są widoczne, nadal ustala RLS, więc tabela potrzebuje obu.
- **Autoryzacja:** użytkownik wpisuje sam login, a aplikacja loguje go przez `signInWithPassword` jako `login@budzet.local` (`lib/auth.ts`). Konta trzeba tworzyć w Supabase (Auth → Users) z takim adresem i opcją *Auto Confirm User*.
- **Kategorie domyślne** (`DEFAULT_CATEGORIES` w `lib/categories.ts`) istnieją tylko w kodzie. Wiersz w bazie powstaje dopiero przy pierwszym użyciu (`ensureCategory` w `lib/queries.ts`). Kategorie z bazy pasujące nazwą i typem do domyślnych nie są „własne” – nie da się ich usunąć ani edytować. Wśród nich są kategorie skarbonki: „Skarbonka” (wydatek) i „Ze skarbonki” (przychód; tej drugiej nie ma na listach wyboru, a `insertCategory` / `updateCategory` nie pozwalają nadać jej nazwy własnej kategorii). `insertCategory` / `updateCategory` odrzucają też nazwę, która powieliłaby kategorię domyślną albo istniejącą tego samego typu (`duplicateCategoryMessage`, bez wielkości liter i spacji) – duplikat domyślnej byłby niewidoczny jako „własny”, a zapis wybierałby jeden z dwóch wierszy. Bazy to nie blokuje (mogą w niej być stare duplikaty), stąd wybór istniejącego `category_id` przy edycji z niezmienioną kategorią.
- Kategorii z transakcjami lub zleceniami stałymi nie da się usunąć (sprawdzenie obu w `useRemoveCategory`, wspólnym dla obu wersji, + `RESTRICT` w bazie). Komunikat mówi, co blokuje usunięcie.

## Funkcje

Opisy poniżej dotyczą wersji komputerowej (poza „Wyborem wersji” i „Motywem”). Wersja mobilna ma te same dane, zasady i URL, a różni się układem – patrz „Wersja mobilna”.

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

## Wersja 2.0 (w budowie, gałąź `v2`)

Jeden interfejs na komputer i telefon, pod własnymi adresami; stary działa pod `/` do etapu przełączenia. Nowe widoki powstają najpierw na komputer, a dopasowanie do telefonu to osobny etap na końcu. Lista widoków, ich adresy, miejsce w menu i odpowiednik w starej wersji są w jednym pliku, `lib/navigation.ts`. Widok, którego jeszcze nie ma, pokazuje `app/(app)/[widok]/page.tsx` z odnośnikiem do starej wersji; gotowy dostaje własny folder (np. `app/(app)/transakcje/`), który ma pierwszeństwo.

**Sesja** jest w ciasteczkach (`@supabase/ssr`), więc widzi ją i przeglądarka (`lib/supabase.ts`), i serwer (`lib/server/session.ts`). `proxy.ts` działa przed widokami 2.0 i `/login`: odświeża wygasłą sesję (komponent serwerowy nie może zapisać ciasteczek) i kieruje niezalogowanych na `/login`, a zalogowanych stamtąd na `/pulpit`. Nowy widok trzeba dopisać do `matcher`; pilnuje tego `lib/navigation.test.ts`. Każde czytanie danych na serwerze zaczyna się od `requireSession()` (układ nie wykonuje się ponownie przy zmianie widoku, więc nie jest zabezpieczeniem), a dane i tak chroni RLS. Ciasteczka mają `Secure` tylko przy HTTPS (`lib/session-cookies.ts`).

**Logowanie i animacja startowa.** Animacja gra wyłącznie po zalogowaniu; otwarcie z aktywną sesją jej nie ma. Trwa w poprzek zmiany adresu, więc jej stan żyje w module `components/start/start-store.ts`: `LoginForm` woła `beginStart`, zasłona `StartOverlay` stoi w głównym układzie, a powłoka po zamontowaniu woła `revealShell` (logo leci do rogu, koło odsłania aplikację, menu rośnie w dół). Esc albo kliknięcie pomija ją, „ogranicz ruch” w systemie wyłącza, a po 12 s bez nowego widoku zasłona sama znika. `StartWarmup` rysuje zasłonę niewidocznie już na ekranie logowania, żeby pierwsze przygotowanie efektów przez kartę graficzną nie wypadło w animacji.

**Powłoka** (`components/shell/`): menu boczne od 768 px (stan zwinięcia w ciasteczku `menu`, więc serwer od razu renderuje właściwą szerokość), niżej dolny pasek z „Więcej” (natywny `popover`). Przewija się szklana tafla, nie strona. Powłoka raz po otwarciu wykonuje należne zlecenia stałe (`useDueRecurring`). Stoją w niej też okna dostępne z każdego widoku: `DictionaryProvider` (kategorie, konta i pamięć opisów dla formularzy), `BalanceQuestionProvider` (pytanie o saldo), `EntryProvider` (wpis i Ctrl K) i `TransferProvider`. Formularze w oknach mają wspólny szkielet `SheetForm`: tytuł, przewijana treść, błąd i usuwanie z potwierdzeniem w miejscu.

**Wygląd** (`app/glass.css`): tokeny pod `[data-ui="glass"]`, bez wpływu na stare interfejsy i niezależnie od ich motywu. Szkło (`.glass`, komponent `Glass`) to obraz tła rozmyty raz (`app/tlo/szklo.jpg`) i ustawiony dokładnie nad ostrym (`scena.jpg`). Zasady płynności: bez `backdrop-filter`, bez animowanego `filter: blur`, animujemy tylko `transform` i `opacity`; pomiary zawsze na czystym profilu przeglądarki, bo za drugim razem efekty są już przygotowane. Jedyny wyjątek to kreski pierścienia i linii trendu na Pulpicie: odmalowują się na małym polu i w pomiarze nie gubią klatek. Wspólny ruch i dodatki: liczby wjeżdżające jak w liczniku (`RollingNumber`, same klasy CSS), dymki (`Tip`), blask karty pod kursorem (`GlowArea`). W czasie animacji startowej ruch widoku czeka (`data-start="waiting"`).

**Pulpit** (`app/(app)/pulpit/`, `components/dashboard/`): zawsze bieżący miesiąc, układ z prototypu. Obliczenia są w `lib/dashboard.ts`, zdania karty głównej w `lib/month-message.ts`, kolory kategorii na wykresach w `lib/chart-colors.ts`.
- *Granicą jest dziś.* Wpisy do dziś to przychody i wydatki, a zlecenia stałe i wpisy z przyszłą datą (30 dni naprzód) to płatności przed nami. Suma wydatków bywa więc niższa niż w Transakcjach z okresem „Ten miesiąc”, który obejmuje też wpisy z przyszłą datą.
- *Karta główna.* Pierścień pokazuje wydatki względem przychodów (od etapu 5 wykorzystanie limitów), a kółka wokół niego sześć największych kategorii; kliknięcie otwiera Transakcje z tą kategorią i miesiącem. Kwota na dzień to reszta po zaplanowanych wpływach i płatnościach, podzielona przez dni do końca miesiąca. Nagłówek ma pięć stanów (`MonthState`): pusty miesiąc, brak przychodów, zgodnie z planem, zabraknie na płatności, na minusie.
- *Procenty na kaflach* porównują z tym samym dniem poprzedniego miesiąca (`comparisonDay`). Z całym miesiącem na początku każdego nowego wychodziłby duży spadek. Ostatniego dnia porównanie obejmuje całe miesiące.
- *Na kontach:* suma widocznych kont. Linię trendu i procent liczymy wstecz od dzisiejszej sumy, odejmując późniejsze wpływy i wydatki (`totalChanges`, `totalsOn` w `lib/accounts.ts`), więc założenie konta albo wyrównanie salda nie wygląda jak nagły zarobek.
- *Dane* (`lib/server/dashboard.ts`) pobierają się równolegle, a wpisy z 12 miesięcy przychodzą tylko z kwotą, datą i kategorią. Każda część ma własny błąd: bez płatności reszta działa, a karta główna mówi, że ich nie zna.
- *Elementy bez danych.* Kafel albo przycisk, którego dane powstaną później, stoi na swoim miejscu z napisem „etap N” (`StageChip`, `SoonTile`; numer z `lib/navigation.ts`) i prowadzi do zapowiedzi widoku. „Import z banku”, „Zobacz budżety” i „Nowy limit” robią to samo bez napisu. Podłączenie jest wpisane do właściwych etapów w [DO_ZROBIENIA.md](DO_ZROBIENIA.md).
- *Wykresy* są w SVG i CSS. Część kolorów ma na szkle kontrast poniżej 3:1, dlatego słupki mają tabelę („Pokaż jako tabelę”), a pierścień kategorii listę z kwotami. Własne kategorie dostają kolory według nazwy, a nie kwoty, więc zmiana kolejności kwot nie przemalowuje wykresu; może to zrobić dopiero nowa kategoria.

**Konta i transfery** (`app/(app)/konta/`, `components/accounts/`). Dwa pierwsze konta zakłada `loadAccounts` przy pierwszym otwarciu dowolnego widoku. Zasady sald są w części „Baza danych”.
- *Widok:* suma z udziałem każdego konta, karty kont, transfer wprost w widoku (data, opłata i opis po rozwinięciu), cztery ostatnie transfery i schowane konta. Kliknięcie konta otwiera wyrównanie salda, a stamtąd edycję. Schowane konto znika z sumy i list wyboru, jego wpisy zostają.
- *Wyrównanie salda* (`lib/alignment.ts`): podana kwota staje się nowym punktem startu. W historii nie ma wpisu „korekta”, więc dopisany później stary wydatek ani import wyciągu nie rozjadą salda. Bank nie rozlicza wszystkiego od razu, dlatego okno pokazuje dzisiejsze wpisy oraz zlecenia i transfery z ostatnich 4 dni; to, co użytkownik odznaczy, aplikacja dolicza od razu.
- *Transfer* otwiera każdy widok przez `useTransferEditor()`. Gdy na koncie jest za mało, aplikacja ostrzega i pozwala zapisać mimo to. Prototyp blokuje, ale saldo bywa nieaktualne, a przelew w banku już się odbył (decyzja z 2026-12-23).
- *Opłata* nowego transferu trafia do „Rachunków”. Kategorię można potem zmienić jak w każdym wpisie i edycja transferu jej nie nadpisze.

**Pytanie o saldo** (`lib/balance-question.ts`). Użytkownik nie może musieć pamiętać o wyjątkach w liczeniu salda, więc gdy aplikacja nie wie, jak je policzyć, pyta przed zapisem.
- *Kiedy:* tylko przy datach równych `opening_date` konta. Wpisy mają datę bez godziny, więc wydatek z tego dnia mógł być przed ustawieniem salda albo po nim. Dotyczy to nowych wpisów i transferów (także z Ctrl K), zmian, usuwania i przenoszenia między kontami.
- *Jak:* funkcje zapisu wołają `settle`, które z ruchu przed zmianą i po niej wylicza dwa możliwe salda. Bez odpowiedzi akcja niczego nie zapisuje i zwraca `question`; przeglądarka pyta i ponawia zapis (`useAnsweredSave`). „Wcześniej” przesuwa saldo początkowe (`lib/server/settlement.ts`), żeby dzisiejsze się nie zmieniło. Przy starszych wpisach komunikat mówi, dlaczego saldo stoi (`unchangedNote`).
- *Każdy nowy zapis, który zmienia saldo, musi przechodzić przez `settle`.* Test `lib/balance-question.test.ts` symuluje losowe dodawanie, zmiany i usuwanie i po każdym kroku porównuje saldo z prawdziwym.
- *Wpisy spoza wersji 2.0* (`lib/server/missed.ts`): stara wersja i zlecenia stałe nie pytają, a ich wpisy mają puste `account_id`. Wersja 2.0 zapisuje konto zawsze wprost, a wyrównanie oznacza tak wpisy z tego dnia, więc puste konto z datą `opening_date` znaczy „doszło później i bez pytania”. O takie wpisy pyta `MissedEntries` po otwarciu aplikacji. Działa to dla sald ustawionych od 2026-12-24 (`UNMARKED_UNTIL`), bo wcześniejsze wyrównania nie oznaczały wpisów. Zmiany i usunięcia zrobionego w starej wersji nie da się wykryć.

**Wpisy i Ctrl K** (`components/entry/`, `app/(app)/wpisy/`). `EntryProvider` stoi w powłoce, więc okno wpisu i paletę Ctrl K otwiera każdy widok przez `useEntryEditor()` (`openNew`, `openEdit`, `openPalette`).
- *Zapis* robią akcje serwera (`saveEntryAction`, `deleteEntryAction`). To publiczne punkty wejścia, więc każda sama sprawdza sesję i dane (`lib/entry-input.ts`), a `reply` (`lib/server/reply.ts`) przez `refresh()` od razu odsyła odświeżony widok. Kategoria domyślna albo nowa, wpisana w oknie, powstaje dopiero razem z wpisem (`lib/server/entries.ts`).
- *Podpowiadanie kategorii* (`lib/entry-memory.ts`): najpierw pamięć opisów z ostatnich 1000 wpisów („kawa” była ostatnio w Jedzeniu), potem nazwa kategorii w tekście, na końcu lista słów na start. Typ i kategoria wybrane przez użytkownika same się już nie zmieniają, także typ z przycisku „Dodaj przychód”. Słownik (razem z kontami) przychodzi z `GET /wpisy/slownik` po otwarciu aplikacji i po każdym zapisie.
- *Edycja.* Zmiana typu czyści kategorię, a powrót do poprzedniego ją przywraca. Usuwanie prosi o potwierdzenie w tym samym oknie. Rozbicie skarbonki można tylko usunąć (`PiggyBreak`).
- *Ctrl K* (`lib/quick-entry.ts`): tekst z kwotą to gotowy wpis („kawa 14,50 wczoraj”), a bez kwoty przejście do widoku albo szukanie w Transakcjach. Zna „wczoraj”, „w środę” (ostatnia miniona), „30 grudnia” i „30.12” (najbliższy taki dzień, także w poprzednim roku). „12.10” bez innej liczby to kwota, a „+50” to przychód. Konto bierze z nazwy w tekście, także odmienionej („gotówką”, „z revoluta”); bez niej wpis idzie na główne. Po nieudanym zapisie otwiera się formularz z tymi danymi, żeby tekst nie przepadł.
- *Komunikat po dodaniu* liczy takie same wpisy z tego dnia: „Kawa: to już 4. raz dziś, razem 59,50 zł” (`lib/entry-message.ts`).

**Transakcje** (`app/(app)/transakcje/`, `components/transactions/`): cała historia, nie jeden miesiąc. Filtry są w adresie (`q`, `typ`, `konto`, `cat`, `stale`, `od`, `do`, `min`, `max`, `sort`), a wyniki liczy serwer (`lib/server/history.ts`); kontrolki pokazują wybór od razu (`useOptimistic`).
- *Dwa tryby pobierania.* Pełna historia bez filtrów idzie porcjami po 200 wpisów, zawsze uciętymi na pełnym dniu, żeby suma dnia się zgadzała. Gdy jest filtr albo inne sortowanie, serwer pobiera wszystkie pasujące wpisy (partiami, limit PostgREST), liczy podsumowanie i oddaje po 100 wierszy. Kolejne strony: `GET /transakcje/strona` z `kursor`.
- *Łączenie takich samych wpisów* (`lib/entry-groups.ts`): ten sam dzień, kategoria (typ i nazwa) i opis, bez wielkości liter i polskich znaków, także z różnych kont (nazwy kont są w wierszu i w szczegółach). Tylko w widoku – w bazie wpisy zostają osobne. Zakres kwot i sortowanie po kwocie dotyczą sumy wiersza. Wyłącza je przełącznik (ciasteczko `laczenie`).
- *Transfery* (`lib/history-rows.ts`) stoją pod wpisami swojego dnia, bez znaku przy kwocie. Nie łączą się i nie wchodzą do sum. Przy filtrze typu, kategorii albo zleceń ich nie ma; same transfery pokazuje `typ=transfer`. W pełnej historii każda porcja pobiera transfery z tych samych dni co wpisy.
- *Filtr konta* zawęża wpisy już w bazie (główne obejmuje też puste `account_id`), więc łączenie i sumy dotyczą tylko tego konta.
- „Dziś” i godziny są zawsze w strefie `Europe/Warsaw` (`lib/today.ts`), bo serwer działa zwykle w UTC.

**Bezpieczeństwo:** nagłówki w `next.config.ts` (tylko produkcja: strony nie da się osadzić w cudzej), publiczna rejestracja w Supabase wyłączona.

## Wersja mobilna

Korzeń to `MobileApp` (`components/mobile/mobile-app.tsx`), renderowany przez `AppShell` dla `variant === "mobile"`. Ten sam provider danych, hooki i `lib/` co na komputerze; własne są tylko komponenty. Układ poszczególnych ekranów opisują komentarze w plikach.

**Widoki:** Kokpit (saldo z wykresem dzień po dniu z `balanceSeries`, przychody, wydatki, pasek budżetu), Historia (lista po dniach z `groupByDay`), Zlecenia, Raporty, a jako nakładki „Więcej” (konto, skarbonka, kategorie, wygląd, wersja) i listy przychodów lub wydatków. Przełącza je dolny pasek, przesunięcie w bok (`useViewSwipe`) albo „Wstecz”.

**Skarbonka** (sekcja w „Więcej”, baza bez zmian). Wrzucenie to zwykły wydatek „Skarbonka” z formularza – w miesiącu i w raportach liczy się jak każdy wydatek. Rozbicie (`useBreakPiggyBank`) zapisuje przychód „Ze skarbonki” na całą zawartość z dzisiejszą datą. `summarizePiggyBank` (`lib/piggy-bank.ts`) układa wpisy obu kategorii po `date`, `created_at`, `id`: wrzucenia po ostatnim rozbiciu to bieżąca skarbonka (bez tych z datą w przyszłości – trafią do następnej), wcześniejsze odcinki to historia z kwotą wpisu rozbicia. Dzięki temu edycja starych wrzuceń nie zmienia stanu, a usunięcie wpisu rozbicia skleja skarbonki z powrotem. Wpisu rozbicia nie da się edytować, tylko usunąć (w obu wersjach).

**Nakładki w URL.** Formularz i ekrany na pełnym ekranie to parametry `?formularz=nowy|nowy-przychod|<uuid>|zlecenie|zlecenie-<uuid>` i `?ekran=wiecej|przychody|wydatki`. Otwarcie robi `pushState` ze znacznikiem `{ overlay: true }` w `history.state`, zamknięcie `history.back()`, więc systemowe „Wstecz” zamyka nakładkę zamiast wychodzić z aplikacji. Bez znacznika (odświeżona strona) parametr znika przez `replaceState`. `closeOverlay` jest odporne na podwójne wywołanie. Desktop czyści oba parametry.

**Formularze.** Kwota to pole tekstowe z `inputMode="decimal"`: separator na klawiaturze zależy od regionu telefonu, a na Androidzie klawiatura bywa szersza, dlatego `sanitizeAmountInput` zamienia kropkę na przecinek i przepuszcza tylko cyfry i 2 miejsca po przecinku. Stopka „Zapisz” podnosi się nad klawiaturę iOS przez `useKeyboardInset` (`visualViewport`). Zmiana typu w edycji (`setType`) czyści kategorię, powrót przywraca pierwotną; na desktopie edycja trzyma typ wpisu.

**Gesty.** Wiersz przesunięty w lewo odsłania „Edytuj” i „Usuń” (`lib/swipe.ts`, `useSwipeReveal`); akcje są też dostępne z klawiatury i dla czytnika ekranu. Zmiana widoku przesunięciem celowo nie działa od krawędzi ekranu, bo koliduje z gestem „Wstecz” Androida.

**Ikony i kolory kategorii** (`lib/category-style.ts`): mapa w kodzie, baza bez zmian. Kategorie domyślne mają przypisaną ikonę Lucide i kolor; własne dostają ikonę ogólną i kolor z palety wyliczony z nazwy (bez wielkości liter i spacji, więc zawsze ten sam).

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
                        konta/ (z akcjami kont i transferów), wpisy/ (akcje zapisu, słownik
                        podpowiedzi), [widok]/ (zastępczy ekran)
  glass.css, tlo/       wygląd wersji 2.0: tokeny, szkło, animacje wejścia; obrazy tła
  manifest.ts           manifest PWA (/manifest.webmanifest): standalone, kolory z THEME_COLORS
  icon.png, apple-icon.png  ikona karty (64 px) i ekranu początkowego iOS (180 px, pełne tło)
public/icons/           ikony PWA: 192, 512 i maskable 512 (z design/ikony/render-icons.mjs)
components/
  auth/session-gate.tsx bramka sesji (klient): sprawdzenie sesji, listener, przekierowanie
                        na /login; sesja dla dzieci przez useSession()
  glass/, shell/, start/, login/   wersja 2.0: kontrolki i szkło (grid.ts – siatka kart, sheet-form.tsx –
                        szkielet formularza w oknie), powłoka z menu, animacja startowa,
                        formularz logowania
  dashboard/, transactions/, entry/, accounts/   wersja 2.0: karty Pulpitu, lista Transakcji, okno wpisu
                        i Ctrl K, konta z transferami i pytaniem o saldo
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
  category-style.ts     ikona Lucide i kolor kategorii (mapa dla domyślnych, kolor z nazwy
                        dla własnych); baza bez zmian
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
  paging.ts             pobieranie długich list partiami (fetchAllPages)
  history-query.ts      Transakcje 2.0: zapytanie w adresie, filtry, strony (czysta logika)
  history-rows.ts       wspólna lista wpisów i transferów, sumy dni i podsumowanie (czysta logika)
  entry-groups.ts       łączenie takich samych wpisów (czysta logika)
  accounts.ts           konta: które ma wpis, co jest do wyboru, suma w czasie (czysta logika)
  account-style.ts      ikony i kolory kont; account-input.ts – sprawdzanie formularza konta
  transfers.ts          transfery: nazwy, komunikaty, ostrzeżenie o saldzie; transfer-input.ts –
                        sprawdzanie formularza (czysta logika)
  alignment.ts          wyrównanie salda: czego bank mógł jeszcze nie rozliczyć (czysta logika)
  balance-question.ts   kiedy pytać o saldo i ile wyniesie po zapisie (czysta logika)
  action-result.ts      odpowiedź akcji serwera: błąd, komunikat, pytanie o saldo
  dashboard.ts          Pulpit 2.0: sumy miesięcy, płatności przed nami, stan miesiąca (czysta logika)
  month-message.ts      zdania karty głównej Pulpitu (czysta logika)
  chart-colors.ts       kolory kategorii na wykresach 2.0 (czysta logika)
  entry-input.ts        sprawdzanie wpisu po stronie serwera (czysta logika)
  entry-memory.ts       podpowiadanie kategorii z opisu (czysta logika)
  entry-message.ts      komunikat po dodaniu wpisu
  quick-entry.ts        Ctrl K: tekst → wpis (czysta logika)
  money.ts, today.ts    kwoty z groszy („7 400,00 zł”, „7 400”), „dziś” i powitanie w polskiej strefie
  server/history.ts     pobieranie historii (wpisy i transfery)
  server/categories.ts  kategorie: pobieranie i zakładanie przy pierwszym użyciu
  server/dashboard.ts   pobieranie danych Pulpitu
  server/entries.ts     zapis, zmiana i usuwanie wpisu, słownik podpowiedzi
  server/accounts.ts    konta z saldami; server/transfers.ts – transfery z opłatą
  server/alignment.ts   wyrównanie salda; server/settlement.ts – poprawka salda po odpowiedzi;
                        server/missed.ts – wpisy, o które nikt nie zapytał
  server/reply.ts       wynik zapisu → odpowiedź akcji; server/outcome.ts – błąd albo wartość
  server/session.ts     sesja po stronie serwera: requireSession, readSession
  supabase.ts           klient Supabase dla przeglądarki (tworzony leniwie – rzuca wyjątek przy pustym .env),
                        signOut() dla obu wersji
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
- Zapisy idą przez `lib/queries.ts` i `lib/recurring-queries.ts`; potem `afterSave` / `afterChange` / `refresh` z providera. Komponenty nie importują `getSupabase` (wylogowanie to `signOut()` z `lib/supabase.ts`; przekierowanie na /login robi tylko listener w `SessionGate`).
- Kontenery (zakładki, formularze, dialogi zapisu) czytają dane z hooków; komponenty prezentacyjne (`TransactionsTable`, `RecurringRulesList`, `UpcomingList`, `SummaryCards`, `BudgetGauge`, mobilne karty i listy) dostają propsy. Logika wspólna dla obu wersji jest w `lib/` i hookach; komponent trafia do `components/shared/` tylko wtedy, gdy używają go obie wersje.
- Lista Historii to `filterTransactions(monthTransactions, …)` w `useMemo`, bez dodatkowych zapytań.

## Konwencje i pułapki

- **Prawie wszystkie komponenty są klienckie** (`"use client"`), bo powstały, gdy sesja Supabase była w `localStorage`. Dziś sesja jest w ciasteczkach (`@supabase/ssr`), widzi ją też serwer (`lib/server/session.ts`, `proxy.ts`), z czego korzystają widoki 2.0 z `app/(app)/`. W starym interfejsie po stronie serwera są tylko `app/layout.tsx` i `app/page.tsx`. React Server Components stosuj tam, gdzie komponent nie potrzebuje sesji ani stanu.
- **Lint `react-hooks/set-state-in-effect`:** nie wołaj `setState` synchronicznie w ciele `useEffect` (tylko w `.then()`). Reset stanu przy zmianie propsa rób przez „dopasowanie stanu podczas renderu” (przykład: `wasOpen` w `new-category-drawer.tsx`), a świeży stan dialogów przez zmianę `key` (`editKey`).
- **URL i `useSearchParams`:** stan widoku czytamy przez `useSyncExternalStore` z `window.location`, nie przez `useSearchParams` – Next aktualizuje ten drugi po `pushState` w `startTransition`, więc pole sterowane z URL gubiłoby litery.
- **Bez danych z bazy w `layout.tsx` widoku.** Next trzyma układ w pamięci przeglądarki i pokazuje go ponownie przy wejściu z menu, więc liczba w nagłówku bywała nieaktualna po dodaniu wpisu w innym widoku. Zmienną część nagłówka robimy jako osobny fragment (parallel route: `@nazwa` z plikami `page`, `loading` i wymaganym `default`), wzór: `app/(app)/pulpit/@platnosci/`.
- **Odczyt po zapisie w jednym renderze.** Takie samo zapytanie `GET` Next wykonuje w trakcie renderu tylko raz, więc drugi odczyt dostaje starą odpowiedź. Wyłącza to własny sygnał: `.abortSignal(new AbortController().signal)` (wzór: `selectAccounts` w `lib/server/accounts.ts`).
- **Listy z uciętym tekstem w siatce:** `grid grid-cols-1`, nie samo `grid`. Bez tego długa nazwa rozpycha kartę, zamiast skończyć się wielokropkiem.
- **`history.pushState` / `replaceState`:** przekazujemy tylko własny znacznik. Next dokleja swój stan sam, a z `__NA` od nas pominąłby aktualizację routera.
- **Ustawienia w `localStorage`** (motyw, wersja) zawsze przez `createPreferenceStore` (`try/catch`, synchronizacja między kartami). Przy hydratacji `useSyncExternalStore` daje najpierw wartość serwerową – nie stosuj jej do DOM przed hydratacją (wzór: `ThemeSync`).
- **Wycięcia ekranu:** `viewport-fit=cover`, więc stałe paski przy krawędzi muszą mieć odstęp `env(safe-area-inset-*)`.
- **Select z Base UI** przyjmuje `items` (mapa wartość → etykieta), a `onValueChange` może dostać `null`.
- **Menu z Base UI** (`components/ui/dropdown-menu.tsx`): przycisk otwierający podajemy przez `render` (`<DropdownMenuTrigger render={<Button … />}>`), `DropdownMenuLabel` musi leżeć wewnątrz `DropdownMenuGroup`, a `CheckboxItem` domyślnie nie zamyka menu (sortowanie ma `closeOnClick`). `checked` musi być zawsze `boolean` – `undefined` przy pierwszym renderze (np. stary stan po Fast Refresh) robi z pola niekontrolowane i Base UI zgłasza ostrzeżenie „uncontrolled → controlled”.
- **Kwoty:** wpis z formularza zawsze przechodzi przez `parseAmount` (spacje pomijane, `,` lub `.`, najwyżej 2 miejsca po przecinku, od 0,01 do `MAX_AMOUNT` = 99 999 999,99, czyli limit `numeric(10,2)`). Ten sam limit obowiązuje zlecenia, choć ich kolumna ma `numeric(12, 2)`, bo wykonanie trafia do `transactions`. Sumy liczymy w groszach (`toGrosze` / `fromGrosze`), nie przez dodawanie liczb zmiennoprzecinkowych.
- **Strefy czasowe:** daty po stronie klienta liczy `dateKey` w strefie urządzenia (nigdy `toISOString()`, które przesuwa dzień). „Dziś” w formularzach to więc dzień urządzenia, a `materialize_recurring()` liczy „dziś” w `Europe/Warsaw`. Różnica wychodzi tylko poza polską strefą czasową i świadomie jej nie wyrównujemy.
- **Limit wierszy PostgREST** (`max_rows`, domyślnie 1000): zapytanie, które może zwrócić więcej, pobiera dane partiami przez `range()` z pełnym sortowaniem (wspólne `fetchAllPages`, używane przez `fetchYearlyTransactions` i `fetchPiggyBankEntries`). Dane miesiąca idą jednym zapytaniem.
- **Recharts** w ukrytym panelu/karcie ma szerokość 0 i nie rysuje wykresu – to nie błąd w kodzie.
- Pakiet `cn` (od shadcn) zastępuje `clsx` + `tailwind-merge`; importuj `cn` z `@/lib/utils`.
- **Sprawdzenia** (każde zadanie zamyka się wszystkimi czterema): `npm run typecheck`, `npm run lint`, `npm test` (Vitest 4 – tylko `lib/**/*.test.ts`, bez Supabase), `npm run build`.
