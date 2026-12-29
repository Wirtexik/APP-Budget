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

/**
 * Telefon: nazwa z kwotą, a pod nimi szczegóły na całą szerokość. Nazwa łamie się między
 * słowami; gdy najdłuższe słowo nie mieści się obok kwoty, kwota schodzi niżej. Zawijanie
 * działa też na szerokim ekranie dotykowym, reszta tylko w wąskiej karcie.
 */
export const PHONE_ROW =
  "@max-[600px]:relative @max-[600px]:flex-wrap @max-[600px]:content-center @max-[600px]:gap-y-0 @max-[600px]:pl-16";
export const PHONE_ICON = "@max-[600px]:absolute @max-[600px]:left-3.5";
export const PHONE_TEXT = "@max-[600px]:contents";
export const PHONE_NAME =
  "@max-[600px]:order-1 @max-[600px]:min-w-0 @max-[600px]:grow @max-[600px]:basis-[min-content] wrap-break-word touch:leading-snug touch:whitespace-normal";
export const PHONE_AMOUNT =
  "@max-[600px]:order-2 @max-[600px]:ml-auto @max-[600px]:self-start @max-[600px]:leading-snug";
export const PHONE_DETAILS =
  "@max-[600px]:order-3 @max-[600px]:basis-full wrap-break-word touch:leading-snug touch:whitespace-normal";

/** Ołówek widać pod kursorem i przy fokusie wiersza (klasa `group`). */
export const ROW_PENCIL =
  "size-4 shrink-0 text-ink-soft opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100";
