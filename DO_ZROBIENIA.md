# Do zrobienia: Budżet 2.0

Plan przebudowy aplikacji i lista rzeczy **jeszcze niezrobionych**. To, co już działa, opisuje [ARCHITECTURE.md](ARCHITECTURE.md). Zadanie znika stąd dopiero po zaakceptowaniu jego finalnej wersji (zasada w [CLAUDE.md](CLAUDE.md)).

Wzór wyglądu i ruchu: [design/v2/index.html](design/v2/index.html) (otwórz w przeglądarce). Kolory z prototypu zostają na razie bez zmian.

## Ustalenia

- **Nowy interfejs od zera**, jeden na komputer i telefon. Z obecnej aplikacji zostają: baza, wpisy, logika z `lib/`.
- **Najpierw komputer, potem telefon.** Nowe widoki projektujemy tylko na komputer. Wyglądu na telefonie nie ruszamy, dopóki wersja na komputer nie będzie gotowa w całości; dopiero wtedy przenosimy ją na telefon (etap 8).
- **Wszystko z prototypu.** Docelowo aplikacja ma każdy element i każdą funkcję z prototypu; niczego nie zastępujemy czymś innym. Element, którego dane powstają później, od razu stoi na swoim miejscu z napisem „etap N” i prowadzi do widoku, z którym zacznie działać.
- **Praca na gałęzi `v2`.** `main` ze starą aplikacją działa do dnia przełączenia. Nowe widoki mają własne adresy (`/pulpit`, `/transakcje`…), a pod `/` do przełączenia zostaje stary interfejs.
- **Baza: tylko dokładamy.** Nowe tabele i opcjonalne kolumny; istniejących wierszy nie zmieniamy ani nie usuwamy, więc stara wersja działa na tej samej bazie. Przed każdą migracją kopia, po niej porównanie liczby i sumy wpisów. Schemat każdej migracji najpierw do akceptacji.
- **Bezpieczeństwo na bieżąco.** Wykryte problemy naprawiamy od razu. Ciasteczka sesji tylko po HTTPS, nagłówki blokujące osadzanie strony (`next.config.ts`), `npm audit` bez podatności.
- **Bez wyjątków do zapamiętania.** Gdy aplikacja nie wie, czy saldo konta już coś uwzględnia, pyta przed zapisem („Pytanie o saldo” w [ARCHITECTURE.md](ARCHITECTURE.md)). Każdy nowy sposób zapisu, który zmienia saldo, ma pytać tak samo; następny będzie import (etap 7).

## Etapy

Etapy 1–6 (wygląd, logowanie, animacja, menu, Pulpit, Transakcje, dodawanie wpisów, Ctrl K, Konta i transfery, Znajomi i zwroty, Budżety i cele, Stałe płatności, Kalendarz, Analityka) są zrobione i opisane w [ARCHITECTURE.md](ARCHITECTURE.md).

Każdy etap kończą cztery zielone sprawdzenia (`typecheck`, `lint`, `test`, `build`) i akceptacja.

### 7. Ustawienia i import

- [ ] Teraz: kategorie w Ustawieniach (ikona, kolor, nazwa, usuwanie z przeniesieniem wpisów i stałych płatności do innej kategorii) i zmiana hasła. Bez tego nie da się usunąć starego interfejsu, bo tylko on zmienia nazwy i usuwa kategorie, a hasła nie da się zmienić nigdzie. Architektura jest zaakceptowana, kodu widoku jeszcze nie ma:
  - skrypt do bazy [20261224120000_category_settings.sql](supabase/migrations/20261224120000_category_settings.sql) jest sprawdzony na testowej bazie, ale **nieuruchomiony na prawdziwej** i czeka na akceptację. Kod, który czyta nowe kolumny, dopiero po jego uruchomieniu,
  - domyślnym kategoriom zmienia się tylko ikonę i kolor, a typ (wydatek albo przychód) tylko w kategorii bez wpisów i stałych płatności. Bez wyboru koloru wszystko wygląda jak dotąd,
  - hasło: obecne i nowe, z przeglądarki prosto do Supabase (`signInWithPassword` sprawdza obecne, potem `updateUser` z `current_password`). Pozostałe urządzenia Supabase wylogowuje samo, ale tracą dostęp dopiero po wygaśnięciu swojego tokenu, domyślnie w ciągu godziny.
- [ ] Po wydaniu, czyli po etapie 8: motyw, tło i animacja startowa (zawsze, raz dziennie albo wcale; powtórka po kliknięciu logo).
- [ ] Po wydaniu: eksport wszystkich danych do CSV jako kopia zapasowa.
- [ ] Import z banku: **wstrzymany do decyzji, skąd brać dane.** Oficjalne pliki z banku raczej odpadają, bo są w nich numery kont. Do wyboru: wklejanie listy operacji skopiowanej ze strony banku, CSV czytany tylko w przeglądarce albo rezygnacja z importu. Niezależnie od źródła: podgląd, reguły kategorii i wykrywanie duplikatów. Szukamy ich po kwocie zapłaconej (`amount + refunded`, bo bank pokazuje całą), a także wśród przyjętych zwrotów. Otwierają go „Import z banku” i „Wczytaj wyciąg” na Pulpicie; do decyzji zostają zapowiedzią.

### 8. Telefon i przełączenie

- [ ] Wersja na telefon: wszystkie gotowe widoki dopasowane do małego ekranu i dotyku, a także dzwonek z powiadomieniami (dziś jest tylko w menu na komputerze).
- [ ] Przełączenie `/` na nowy interfejs i usunięcie `components/desktop`, `components/mobile` oraz nieużywanego kodu.
- [ ] Usunięcie kopii tabel sprzed migracji wersji 2.0: `drop schema kopia cascade`.
- [ ] Usunięcie liczenia salda od dnia, gdy każde konto było już raz wyrównane (nie ma `opening_at` = null): `lib/server/settlement.ts`, `corrections` w `lib/balance-question.ts` i warunek w `account_balances()`.

### 9. Inwestycje (nie teraz)

- [ ] Nowa zakładka „Inwestycje” z własną sekcją: portfel na wzór myFund, tylko minimalistyczny. Do ustalenia przed startem:
  - co pokazuje i jakie inwestycje obejmuje,
  - skąd biorą się ceny: wpisywane ręcznie czy pobierane,
  - czy kupno to wydatek, czy przejście pieniędzy z konta do portfela, jak przy odkładaniu na cel. Dotyczy to też kupna co miesiąc, bo dziś stała płatność jest zawsze wydatkiem albo przychodem.

## Odłożone (bez terminu)

- Tryb offline i powiadomienia push na telefon (w samej aplikacji powiadomienia już są).
- Zakładanie kont przez samych użytkowników:
  - rejestracja e-mailem z potwierdzeniem, logowanie e-mailem (dotychczasowe konta nadal loginem) i odzyskiwanie hasła,
  - ochrona: Cloudflare Turnstile, limit nowych kont z jednego adresu i limit wierszy na osobę,
  - usunięcie konta ze wszystkimi danymi,
  - włączenie dopiero po przełączeniu (etap 8), bo ochrona przed botami w Supabase obejmuje też logowanie, a stara wersja jej nie zna; wcześniej potrzebne są własna poczta SMTP, klucze Turnstile i polityka prywatności.
- Konta w innych walutach.
- Tagi i podział jednego paragonu na kilka kategorii.
- Aktualizacje do nowych wersji głównych: TypeScript 7, ESLint 10, Vitest 5.
