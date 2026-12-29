# Budżet

Aplikacja do prowadzenia domowego budżetu: wydatki i przychody, kategorie,
historia z wyszukiwaniem i filtrami, zlecenia stałe oraz raporty miesięczne
i roczne. Dwie wersje interfejsu (komputerowa i mobilna) na wspólnych danych;
na telefonie da się ją zainstalować jak aplikację (PWA). Zbudowana w Next.js
(App Router) z backendem w Supabase.

> Na gałęzi `v2` jest wersja 2.0: jeden nowy interfejs na komputer i telefon,
> z kontami, transferami, rozliczeniami ze znajomymi i budżetami. Do przełączenia
> działa pod własnymi adresami, a pod `/` zostaje obecny interfejs. Co jeszcze przed nią:
> [DO_ZROBIENIA.md](DO_ZROBIENIA.md), prototyp: [design/v2/index.html](design/v2/index.html).
> Nową opisuje „Wersja 2.0”; „Funkcje” dotyczą obecnego interfejsu.

## Funkcje

- **Logowanie loginem i hasłem.** Supabase wymaga adresu e-mail, więc do loginu
  automatycznie dokładana jest domena `@budzet.local` (`lib/auth.ts`).
- **Wybór miesiąca i roku** dotyczy wszystkich widoków (karty, listy, raporty).
  Widok, okres i filtry są w adresie URL, więc działa „Wstecz” i odświeżenie.
- **Kokpit:** saldo, przychody, wydatki i wykorzystanie budżetu wybranego
  miesiąca.
- **Historia:** transakcje miesiąca z edycją i usuwaniem, wyszukiwarką (od
  pierwszej litery, początki wyrazów w opisie i kategorii), filtrami (uznania,
  obciążenia, zlecenia stałe, kategorie) i sortowaniem (data, kwota).
- **Zlecenia stałe:** cykliczne wpisy (dziennie, co tydzień, co miesiąc, co
  rok) z wstrzymaniem, edycją i podglądem nadchodzących terminów. Wykonują się
  przy otwarciu aplikacji i raz dziennie przez `pg_cron`.
- **Raporty:** wykorzystanie budżetu (miesiąc lub rok) i rozwijana struktura
  Wydatki / Przychody → kategorie → transakcje.
- **Kategorie:** domyślne (Jedzenie, Transport, Wynagrodzenie…) są zdefiniowane
  w kodzie (`lib/categories.ts`) i trafiają do bazy dopiero przy pierwszym
  użyciu; własne można dodawać, edytować i usuwać. Kategorii z transakcjami
  lub zleceniami nie da się usunąć.
- **Skarbonka** (wersja mobilna, „Więcej”): wrzucenie to wydatek w kategorii
  „Skarbonka”, a rozbicie wraca do budżetu jako przychód; historia rozbitych
  skarbonek zostaje.
- **Dwie wersje interfejsu:** komputerowa (zakładki, tabele, okna dialogowe)
  i mobilna (dolna nawigacja, formularze na pełnym ekranie, panele z dołu,
  przesuwanie wierszy palcem). Wersja wybiera się sama wg szerokości ekranu
  albo ręcznie: „Automatycznie / Komputerowa / Mobilna” w menu konta (komputer)
  lub w ekranie „Więcej” (telefon).
- **Motyw:** systemowy (wg urządzenia), jasny albo ciemny.
- **Instalacja na telefonie (PWA):** Android – Chrome, „Zainstaluj aplikację”;
  iOS – Safari, „Udostępnij” → „Do ekranu początkowego”. Bez trybu offline.

## Wersja 2.0

Nowy interfejs działa na tych samych danych, pod własnymi adresami, na
komputerze i na telefonie.

- **Na telefonie:** wszystkie widoki i okna mieszczą się na małym ekranie, także
  trzymanym poziomo. „+” na środku dolnego paska dodaje wpis, „Więcej” ma pozostałe
  widoki, a lupa i dzwonek są u góry. Do przełączenia nową wersję otwierasz adresem
  `/pulpit`, bo ikona na ekranie początkowym prowadzi do obecnej.
- **Pulpit** (`/pulpit`): ile zostaje do końca miesiąca i ile to na dzień,
  wykorzystanie limitów, suma na kontach, odłożone pieniądze, najbliższe
  płatności, porównanie z poprzednim miesiącem, przychody i wydatki z 3, 6
  albo 12 miesięcy, wydatki według kategorii i ostatnie wpisy.
  Elementy z napisem „etap N” zaczną działać w kolejnych etapach.
- **Budżety i cele** (`/budzety`): miesięczny limit na kategorię z paskiem, ile
  z niego zostało, a pod limitami cele z kwotą i terminem oraz Skarbonka. Limit
  obowiązuje co miesiąc, dopóki go nie zmienisz.
- **Odkładanie na cel:** wybierasz konto, na którym leżą pieniądze, i wpłacasz
  z niego albo z innego. Odłożone pieniądze nie są wydatkiem, więc zakup z nich
  liczy się raz. Aplikacja ostrzega, gdy transfer sięga po to, co odłożone.
- **Skarbonka:** wrzucasz dowolną kwotę, np. resztę z zakupów, bez podawania, na co
  i ile chcesz zebrać. Jej karta jest zawsze w „Budżety i cele”, także pusta.
  Skarbonka jest wspólna dla obu wersji: w 2.0 to jeden z celów, z historią
  rozbitych skarbonek. Obecny interfejs nadal liczy wrzucenie jako wydatek, więc
  jego sumy za miesiąc są większe niż w 2.0.
- **Stałe płatności** (`/stale`): rachunki, abonamenty i stałe wpływy z kosztem na
  najbliższe 12 miesięcy. Wpis powstaje sam w dniu terminu, a gdy zapłacisz wcześniej,
  „Zapłacone” zapisuje go z prawdziwym dniem i odhacza ten termin. Aplikacja podpowiada
  też płatności, które się powtarzają, a nie ma ich na liście.
- **Kalendarz** (`/kalendarz`): miesiąc dzień po dniu z wpisami, zaplanowanymi
  płatnościami i saldem na koniec każdego dnia, a od jutra przewidywanym. Możesz
  wybrać jedno konto i przejść do innych miesięcy. Wpis przeciągniesz myszą na inny
  dzień, a „Cofnij” przywraca go razem z saldem. Na telefonie dzień zmienisz w oknie wpisu.
- **Analityka** (`/analityka`): raport miesiąca albo roku. Pokazuje, na co poszło
  najwięcej, ile będzie na kontach na koniec miesiąca, które wydatki były nietypowe, co
  kupujesz najczęściej i w które dni wydajesz najwięcej. Działa od pierwszego wpisu,
  a porównanie z poprzednim miesiącem dochodzi, gdy masz go zapisanego w całości.
- **Konta** (`/konta`): bank, oszczędności, portfele typu Revolut i gotówka
  z saldem każdego z nich i wspólną sumą. Każdy zaczyna z „Kontem głównym”
  i „Gotówką”, a kolejne dodaje sam. Nieużywane konto można schować.
- **Wyrównanie salda:** podajesz, ile naprawdę masz, i od tej chwili saldo liczy
  się od tej kwoty. Godzin nie wpisujesz: aplikacja pamięta, co było zapisane
  wcześniej. Pyta tylko o wpisy z dnia wyrównania, i to wtedy, gdy nie wie, czy były
  przed nim, czy po nim. Budżet możesz też uzupełniać raz w tygodniu: wpisz wszystko,
  a na końcu wyrównaj saldo.
- **Transfery między kontami:** nie są wydatkiem ani przychodem, więc nie zmieniają
  raportów. Wydatkiem jest tylko opłata, jeśli ją podasz.
- **Znajomi** (`/znajomi`): zapraszasz kodem osobę, która też ma tu konto. Przelew
  do niej wpisujesz raz; u niej zapisze się, gdy go przyjmie i wybierze konto. Nikt
  nie widzi cudzych kont, sald ani innych wpisów.
- **Zwroty:** gdy zapłacisz 100 zł za kolację i dostaniesz 50 zł, kolacja kosztuje
  50 zł, a zwrot nie udaje przychodu. O zwrot możesz poprosić prosto z wpisu.
- **Powiadomienia:** pod dzwonkiem są sprawy, które czekają na Twoją decyzję
  (zaproszenia, prośby i przelewy), oraz przekroczone limity, jutrzejsze płatności
  i postęp celów. Zmiany od znajomych pojawiają się od razu, bez odświeżania strony.
- **Transakcje** (`/transakcje`): cała historia z transferami i zwrotami, wyszukiwarką,
  filtrami (także jednego konta) i łączeniem takich samych wpisów z jednego dnia
  („Kawa ×3”).
- **Ustawienia** (`/ustawienia`): własne kategorie z wybraną ikoną i kolorem, wygląd kategorii
  podstawowych i zmiana hasła. Kategorię, która ma już wpisy, też usuniesz: aplikacja
  przeniesie je razem ze stałymi płatnościami do kategorii, którą wskażesz.
- **Wpisy z każdego widoku:** dodawanie z wyborem konta, edycja (także zmiana
  Wydatek/Przychód) i usuwanie. Kategoria podpowiada się z opisu na podstawie
  wcześniejszych wpisów.
- **Ctrl K** (na telefonie lupa): wpis zwykłym tekstem („kawa 14,50 wczoraj”,
  „obiad 38 gotówką”), przejście do widoku albo szukanie w Transakcjach.

## Stos technologiczny

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui
(Base UI), Lucide, Recharts, Sonner oraz Supabase (`@supabase/supabase-js`).
Testy: Vitest.

## Uruchomienie

Wymagania: Node.js 22.13+ i projekt w [Supabase](https://supabase.com).

1. Zainstaluj zależności:

   ```bash
   npm install
   ```

2. Skonfiguruj zmienne środowiskowe: skopiuj `.env.example` jako `.env.local`
   i uzupełnij wartościami z Supabase (*Project Settings → API*):

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   ```

3. Utwórz tabele i reguły RLS: wklej zawartość
   [`supabase/schema.sql`](supabase/schema.sql) w *SQL Editor* i uruchom.
   Potem, w kolejności nazw, uruchom pliki z
   [`supabase/migrations/`](supabase/migrations/) (zlecenia stałe, `pg_cron`,
   ograniczenia, indeksy i optymalizacja RLS, konta i transfery, znajomi i zwroty,
   sygnał na żywo, kody znajomych, saldo co do chwili, limity i cele, stała
   płatność zapłacona wcześniej). Gdy Supabase ostrzeże o tabeli `stan_przed`,
   `wpisy_przed` albo `salda_przed` bez RLS, wybierz *Run without RLS*: to tabele
   tymczasowe.

4. Dodaj użytkownika w *Authentication → Users → Add user*. Adres e-mail musi
   mieć postać `login@budzet.local` (użytkownik wpisze w aplikacji tylko
   `login`). Zaznacz *Auto Confirm User*, bo adres nie istnieje naprawdę.

5. Uruchom aplikację:

   ```bash
   npm run dev
   ```

   i otwórz [http://localhost:3000](http://localhost:3000). Na telefonie w tej samej
   sieci otwórz `http://ADRES-KOMPUTERA:3000`. Działa to od razu dla adresów
   `192.168.0.*`; inne trzeba dopisać w `next.config.ts` (`allowedDevOrigins`).

## Skrypty

| Polecenie           | Opis                                   |
| ------------------- | -------------------------------------- |
| `npm run dev`       | serwer deweloperski                    |
| `npm run build`     | build produkcyjny                      |
| `npm start`         | uruchomienie buildu produkcyjnego      |
| `npm run lint`      | ESLint                                 |
| `npm run typecheck` | sprawdzenie typów TypeScript           |
| `npm test`          | testy Vitest (czysta logika w `lib/`)  |

## Struktura projektu

```
app/                  layout, strona główna (bramka sesji), /login, manifest PWA, ikony
  (app)/              widoki wersji 2.0: Pulpit, Transakcje, Analityka, Kalendarz, Konta, Budżety,
                      Stałe płatności, Znajomi, Ustawienia, zapis wpisów
components/
  dashboard/, transactions/, analytics/, calendar/, entry/, accounts/, budgets/,
  recurring/, friends/, notifications/, settings/, glass/, shell/, start/, login/   wersja 2.0
  app-shell.tsx       wspólna podstawa: stan z URL, provider danych, wybór wersji
  desktop/            stary interfejs komputerowy (zakładki, tabele, okna dialogowe)
  mobile/             stary interfejs mobilny (powłoka, widoki, formularze, panele z dołu)
  shared/             komponenty używane przez oba stare interfejsy
  ui/                 komponenty shadcn/ui
lib/                  czysta logika (z testami Vitest), zapytania do Supabase
  hooks/              provider danych i hooki wspólne dla obu wersji
public/icons/         ikony PWA
design/v2/            prototyp wersji 2.0 (poza aplikacją)
design/ikony/         źródła ikon aplikacji i skrypt, który z nich robi PNG
supabase/
  schema.sql          schemat bazy + RLS
  migrations/         zlecenia stałe, pg_cron, ograniczenia, indeksy, RLS, konta i transfery,
                      znajomi i zwroty, saldo co do chwili, limity i cele, stałe płatności,
                      wygląd i usuwanie kategorii
```

Szczegóły (baza, przepływ danych, układ na telefonie, konwencje):
[ARCHITECTURE.md](ARCHITECTURE.md). Plan i otwarte zadania:
[DO_ZROBIENIA.md](DO_ZROBIENIA.md).

## Uwagi

- Klucz `NEXT_PUBLIC_SUPABASE_ANON_KEY` jest publiczny z założenia, więc
  bezpieczeństwo danych zapewniają reguły **Row Level Security** z
  `supabase/schema.sql` i migracji. Bez nich każdy użytkownik zobaczyłby cudze wpisy.
- Przy wdrożeniu (np. na Vercel) ustaw te same zmienne środowiskowe co w
  `.env.local`.
- Plik `.env.local` jest w `.gitignore` i nie powinien trafić do repozytorium.
