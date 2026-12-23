// Kolumny listy stałych płatności, wspólne dla wierszy i nagłówka; w wąskim oknie zostają
// nazwa i kwota. Osobny plik, bo nagłówek rysuje serwer, a z pliku klienckiego dostałby
// zamiast tekstu odnośnik do niego.
/** Miejsce na przyciski „Zapłacone” i „Wstrzymaj” na końcu wiersza. */
export const ACTIONS = "w-[88px] shrink-0";

export const RULE_GRID =
  "grid min-w-0 flex-1 grid-cols-[38px_minmax(0,1fr)_auto] items-center gap-x-3.5 @min-[860px]:grid-cols-[38px_minmax(0,1fr)_124px_116px_112px]";
