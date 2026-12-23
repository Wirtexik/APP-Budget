# Do zrobienia: Budżet 2.0

Plan przebudowy aplikacji i lista rzeczy **jeszcze niezrobionych**. To, co już działa, opisuje [ARCHITECTURE.md](ARCHITECTURE.md). Zadanie znika stąd dopiero po zaakceptowaniu jego finalnej wersji (zasada w [CLAUDE.md](CLAUDE.md)).

Wzór wyglądu i ruchu: [design/v2/index.html](design/v2/index.html) (otwórz w przeglądarce). Kolory z prototypu zostają na razie bez zmian.

## Ustalenia

- **Nowy interfejs od zera**, jeden na komputer i telefon. Z obecnej aplikacji zostają: baza, wpisy, logika z `lib/`.
- **Praca na gałęzi `v2`.** `main` ze starą aplikacją działa do dnia przełączenia. Nowe widoki mają własne adresy (`/pulpit`, `/transakcje`…), a pod `/` do przełączenia zostaje stary interfejs.
- **Baza: tylko dokładamy.** Nowe tabele i opcjonalne kolumny; istniejących wierszy nie zmieniamy ani nie usuwamy, więc stara wersja działa na tej samej bazie. Przed każdą migracją kopia, po niej porównanie liczby i sumy wpisów. Schemat każdej migracji najpierw do akceptacji.
- **Bezpieczeństwo na bieżąco.** Wykryte problemy naprawiamy od razu. Ciasteczka sesji tylko po HTTPS, nagłówki blokujące osadzanie strony (`next.config.ts`), `npm audit` bez podatności.

### Łączenie takich samych wpisów

- Wpisy z **tego samego dnia, tej samej kategorii i z tym samym opisem** (bez wielkości liter i polskich znaków) widać jako jeden wiersz: nazwa, „×3” i suma. Bez opisu liczy się sama kategoria.
- Po kliknięciu: każdy wpis osobno (kwota, konto, edycja, usuwanie), liczba wpisów i średnia.
- Łączy tylko **widok**. W bazie wpisy zostają osobne, więc działa to także dla starych wpisów i niczego nie da się w ten sposób stracić. Przełącznik „Łącz takie same” wyłącza łączenie.
- Wpisy z różnych kont też się łączą: wiersz odpowiada na pytanie „ile dziś wydałem na kawę”, a konto widać w szczegółach. Po wybraniu filtra jednego konta liczą się tylko jego wpisy. Transfery nie łączą się nigdy.
- Sortowanie po kwocie używa sumy wiersza. Po dodaniu kolejnego takiego wpisu komunikat: „Kawa: to już 4. raz dziś, razem 59,50 zł”.

### Konta i transfery

- Każdy użytkownik zaczyna z dwoma kontami: **„Konto główne” i „Gotówka”** (saldo 0), a kolejne (oszczędnościowe, Revolut, PayPal…) dodaje sam. Powstają przy pierwszym otwarciu, także u dotychczasowych użytkowników.
- Konto ma nazwę, rodzaj (bank, oszczędności, portfel typu Revolut lub PayPal, gotówka, inne), ikonę, kolor i saldo początkowe z datą. Saldo = saldo początkowe + wpisy ± transfery od tej daty.
- Każdy wpis należy do konta. Wpis bez konta (wszystkie dotychczasowe i te ze starej wersji) należy do „Konta głównego”, dzięki czemu starych wierszy nie trzeba zmieniać.
- **Transfer** to osobny rodzaj zapisu: z konta, na konto, kwota, data, opcjonalnie opłata i opis. Nie jest wydatkiem ani przychodem, więc nie zmienia raportów; wydatkiem jest tylko opłata.
- „Wyrównaj saldo”, gdy rzeczywisty stan różni się od wyliczonego. Konta z wpisami nie da się usunąć, można je schować.
- Na początek wszystko w złotych. Inne waluty: osobna decyzja.

### Znajomi i przelewy między użytkownikami

Prawdziwy przelew idzie w banku. W Budżecie wpisujesz go raz, wybierasz znajomego, a zapis pojawia się u obu osób.

- **Znajomi:** zaproszenie po dokładnym loginie, druga osoba je przyjmuje. Nie ma listy ani podpowiedzi użytkowników.
- **Prośba o zwrot:** kwota i „za co”. Znajomy widzi ją od razu i wybiera „Oddaję” (z którego konta) albo „Odrzuć”.
- **Przelew do znajomego** ma rodzaj, który nadawca wybiera przy wpisywaniu:
  - **Darowizna** (prezent, wsparcie): u nadawcy wydatek, u odbiorcy przychód.
  - **Zwrot** (oddaję swoją część): u odbiorcy pomniejsza wskazany wydatek zamiast być przychodem. Gdy zapłaci 100 zł za kolację i dostanie 50 zł, kolacja kosztowała go 50 zł. U nadawcy to wydatek w tej kategorii, czyli jego połowa kolacji.
- **Zawsze z potwierdzeniem „Przyjmij”.** Odbiorca widzi przelew od razu, wybiera konto (przy zwrocie także wydatek, którego dotyczy) i dopiero wtedy zmieniają się jego salda. Może też odrzucić; nadawca dostaje o tym informację i może wpis usunąć lub zostawić. Nieprzyjęty przelew nadawca może cofnąć.
- Każdy ma własny zapis i nie widzi kont, sald ani wpisów drugiej osoby. Zapis u drugiej osoby tworzy funkcja w bazie, nigdy przeglądarka nadawcy.

## Etapy

Etap 1 (wygląd, logowanie, animacja, menu) jest zrobiony i opisany w [ARCHITECTURE.md](ARCHITECTURE.md).

Każdy etap kończą cztery zielone sprawdzenia (`typecheck`, `lint`, `test`, `build`) i akceptacja.

### 2. Pulpit, Transakcje i dodawanie (bez zmian w bazie)

- [ ] Pulpit: karta główna z pierścieniem, tydzień z płatnościami, kafle, wykresy, ostatnie wpisy. Do etapu 5 pierścień pokazuje wydatki względem przychodów.
- [ ] Transakcje: cała historia, a nie jeden miesiąc; wyszukiwarka, filtry (typ, kategorie, zakres dat i kwot), sortowanie. *Zrobione 2026-12-23, czeka na akceptację.*
- [ ] Łączenie takich samych wpisów. *Zrobione 2026-12-23, czeka na akceptację (komunikat „to już 4. raz” przyjdzie z dodawaniem).*
- [ ] Dodawanie i edycja wpisu, także ze zmianą typu Wydatek/Przychód; potwierdzenie usuwania.
- [ ] Ctrl K: szukanie widoków i wpis z tekstu („kawa 14,50 wczoraj”).

### 3. Konta i transfery (pierwsza migracja)

- [ ] „Konto główne” i „Gotówka” na start dla każdego użytkownika.
- [ ] Tabele `accounts` i `transfers`, opcjonalna kolumna `account_id` we wpisach i zleceniach.
- [ ] Widok Konta: suma, lista, dodawanie, edycja, chowanie, wyrównanie salda.
- [ ] Transfery: formularz, lista, edycja i usuwanie, widoczne też w Transakcjach.
- [ ] Wybór konta przy dodawaniu wpisu i w Ctrl K.

### 4. Znajomi i przelewy (migracja)

- [ ] Znajomi: zaproszenie po loginie, przyjęcie, usunięcie.
- [ ] Przelew do znajomego jako darowizna albo zwrot, z potwierdzeniem „Przyjmij” i wyborem konta.
- [ ] Prośby o zwrot.
- [ ] Zwrot pomniejsza wydatek zamiast zwiększać przychody (także w raportach i budżetach).
- [ ] Powiadomienia w aplikacji: prośby i przelewy czekające na decyzję.

### 5. Budżety i cele (migracja)

- [ ] Limity miesięczne na kategorie; pierścień na Pulpicie liczy limity i podpowiada kwotę na dzień.
- [ ] Cele oszczędnościowe z kwotą i terminem.
- [ ] Skarbonka jako cel. Historia skarbonek zostaje, a sposób przejścia (dziś wrzucenie to wydatek) wymaga decyzji przed migracją.

### 6. Analityka, Kalendarz i Stałe płatności (bez zmian w bazie)

- [ ] Analityka: trendy, porównanie miesięcy i lat, prognoza końca miesiąca; kliknięcie kategorii otwiera Transakcje z filtrem.
- [ ] Kalendarz: płatności i przewidywane saldo dzień po dniu.
- [ ] Stałe płatności: obecne zlecenia w nowym wyglądzie, także ze zmianą typu w edycji, plus koszt roczny.

### 7. Import, Ustawienia i przełączenie

- [ ] Import CSV z banku z podglądem, regułami kategorii i wykrywaniem duplikatów; eksport do CSV.
- [ ] Ustawienia: kategorie z ikoną i kolorem (z potwierdzeniem usuwania), zmiana hasła.
- [ ] Przełączenie `/` na nowy interfejs i usunięcie `components/desktop`, `components/mobile` oraz nieużywanego kodu.

## Odłożone (bez terminu)

- Zakładanie kont przez użytkowników, np. link z zaproszeniem. Dziś konta powstają ręcznie w Supabase, a publiczna rejestracja jest wyłączona i ma taka zostać.
- Tryb offline i powiadomienia push na telefon (powiadomienia w samej aplikacji: etap 4).
- Konta w innych walutach.
- Tagi i podział jednego paragonu na kilka kategorii.
- Aktualizacje do nowych wersji głównych: TypeScript 7, ESLint 10, Vitest 5.
