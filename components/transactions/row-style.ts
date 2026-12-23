// Wiersz listy: wpis (entry-row.tsx) i transfer (transfer-row.tsx).

/** Tło ma cały element listy: szary tekst wprost na szkle ginąłby nad ciemniejszym tłem. */
export const ROW_ITEM = "rounded-2xl bg-white/50";

export const ROW = "flex min-h-[58px] w-full items-center gap-3 px-3.5 py-2.5 text-left";

/** Środek wiersza: nazwa i drobny podpis pod nią. */
export const ROW_TEXT = "min-w-0 flex-1";

/**
 * Wąska karta: nazwa łamie się między słowami, a gdy najdłuższe słowo nie mieści się obok
 * kwoty, kwota schodzi pod spód.
 */
export const COMPACT_ROW = "flex-wrap";
export const COMPACT_TEXT = "min-w-0 grow basis-[min-content] wrap-break-word";

export const ROW_BUTTON = "cursor-pointer rounded-2xl transition-colors hover:bg-white/50";

/** Ołówek widać pod kursorem i przy fokusie wiersza (klasa `group`). */
export const ROW_PENCIL =
  "size-4 shrink-0 text-ink-soft opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100";
