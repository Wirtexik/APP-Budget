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

### Konta i transfery

- Każdy użytkownik zaczyna z dwoma kontami: **„Konto główne” i „Gotówka”** (saldo 0), a kolejne (oszczędnościowe, Revolut, PayPal…) dodaje sam. Powstają przy pierwszym otwarciu, także u dotychczasowych użytkowników.
- Konto ma nazwę, rodzaj (bank, oszczędności, portfel typu Revolut lub PayPal, gotówka, inne), ikonę, kolor i saldo początkowe z datą. Saldo = saldo początkowe + wpisy ± transfery od tej daty.
- Każdy wpis należy do konta. Wpis bez konta (wszystkie dotychczasowe i te ze starej wersji) należy do „Konta głównego”, dzięki czemu starych wierszy nie trzeba zmieniać.
- **Transfer** to osobny rodzaj zapisu: z konta, na konto, kwota, data, opcjonalnie opłata i opis. Nie jest wydatkiem ani przychodem, więc nie zmienia raportów; wydatkiem jest tylko opłata.
- Takie same wpisy z różnych kont łączą się w jeden wiersz (konto widać w szczegółach); po wybraniu filtra jednego konta liczą się tylko jego wpisy. Transfery nie łączą się nigdy.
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

Etapy 1 i 2 (wygląd, logowanie, animacja, menu, Pulpit, Transakcje, dodawanie wpisów i Ctrl K) są zrobione i opisane w [ARCHITECTURE.md](ARCHITECTURE.md).

Każdy etap kończą cztery zielone sprawdzenia (`typecheck`, `lint`, `test`, `build`) i akceptacja.

### 3. Konta i transfery (pierwsza migracja)

- [ ] „Konto główne” i „Gotówka” na start dla każdego użytkownika.
- [ ] Tabele `accounts` i `transfers`, opcjonalna kolumna `account_id` we wpisach i zleceniach.
- [ ] Widok Konta: suma, lista, dodawanie, edycja, chowanie, wyrównanie salda.
- [ ] Transfery: formularz, lista, edycja i usuwanie, widoczne też w Transakcjach.
- [ ] Wybór konta przy dodawaniu wpisu i w Ctrl K.
- [ ] Pulpit: kafel „Na kontach” (suma, liczba kont, trend) i „Transfer między kontami”, który otwiera formularz.

### 4. Znajomi i przelewy (migracja)

- [ ] Znajomi: zaproszenie po loginie, przyjęcie, usunięcie.
- [ ] Przelew do znajomego jako darowizna albo zwrot, z potwierdzeniem „Przyjmij” i wyborem konta.
- [ ] Prośby o zwrot.
- [ ] Zwrot pomniejsza wydatek zamiast zwiększać przychody (także w raportach i budżetach).
- [ ] Powiadomienia w aplikacji: prośby i przelewy czekające na decyzję.

### 5. Budżety i cele (migracja)

- [ ] Limity miesięczne na kategorie; pierścień i kwota na dzień na Pulpicie liczą się z limitów, a kółka wokół pierścienia pokazują ich wykorzystanie (przekroczone na czerwono).
- [ ] Cele oszczędnościowe z kwotą i terminem.
- [ ] Skarbonka jako cel. Historia skarbonek zostaje, a sposób przejścia (dziś wrzucenie to wydatek) wymaga decyzji przed migracją.
- [ ] Pulpit: „Nowy limit” i „Wpłać na cel” otwierają formularze, kafel „Odłożone” sumuje cele.
- [ ] Powiadomienia także o przekroczonym limicie, jutrzejszej płatności i postępie celu.

### 6. Analityka, Kalendarz i Stałe płatności (bez zmian w bazie)

- [ ] Analityka: trendy, porównanie miesięcy i lat, prognoza końca miesiąca, mapa dni z największymi wydatkami, wykrywanie nietypowych wydatków; kliknięcie kategorii otwiera Transakcje z filtrem.
- [ ] Pulpit: „Raport” otwiera podsumowanie bieżącego miesiąca.
- [ ] Kalendarz: płatności, wpisy i przewidywane saldo dzień po dniu; przeciągnięcie wpisu na inny dzień.
- [ ] Stałe płatności: obecne zlecenia w nowym wyglądzie, także ze zmianą typu w edycji, plus koszt roczny i podpowiedź, gdy płatność się powtarza, a nie ma zlecenia.

### 7. Import i Ustawienia

- [ ] Import CSV z banku z podglądem, regułami kategorii i wykrywaniem duplikatów; eksport do CSV. „Import z banku” i „Wczytaj wyciąg” na Pulpicie otwierają wybór pliku.
- [ ] Ustawienia: kategorie z ikoną i kolorem (z potwierdzeniem usuwania), zmiana hasła, motyw, tło i animacja startowa (zawsze, raz dziennie albo wcale; powtórka po kliknięciu logo).

### 8. Telefon i przełączenie

- [ ] Wersja na telefon: wszystkie gotowe widoki dopasowane do małego ekranu i dotyku.
- [ ] Przełączenie `/` na nowy interfejs i usunięcie `components/desktop`, `components/mobile` oraz nieużywanego kodu.

## Odłożone (bez terminu)

- Zakładanie kont przez użytkowników, np. link z zaproszeniem. Dziś konta powstają ręcznie w Supabase, a publiczna rejestracja jest wyłączona i ma taka zostać.
- Tryb offline i powiadomienia push na telefon (powiadomienia w samej aplikacji: etap 4).
- Konta w innych walutach.
- Tagi i podział jednego paragonu na kilka kategorii.
- Aktualizacje do nowych wersji głównych: TypeScript 7, ESLint 10, Vitest 5.
