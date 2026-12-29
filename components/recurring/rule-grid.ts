// Kolumny listy stałych płatności, wspólne dla wierszy i nagłówka; w wąskim oknie zostają
// nazwa i kwota. Osobny plik, bo nagłówek rysuje serwer, a z pliku klienckiego dostałby
// zamiast tekstu odnośnik do niego.
/** Miejsce na przyciski „Zapłacone” i „Wstrzymaj” na końcu wiersza. */
export const ACTIONS = "w-[88px] shrink-0";

/** „Zapłacone” i „Wstrzymaj”: w telefonie białe krążki, bo nie ma tam dymka z podpowiedzią. */
export const ACTION_BUTTON =
  "group/tip relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-white hover:text-ink disabled:opacity-50 @max-[600px]:bg-white/55 @max-[600px]:text-ink @max-[600px]:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.5)]";

export const RULE_GRID =
  "grid min-w-0 flex-1 grid-cols-[38px_minmax(0,1fr)_auto] items-center gap-x-3.5 @min-[860px]:grid-cols-[38px_minmax(0,1fr)_124px_116px_112px]";
