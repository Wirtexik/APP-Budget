// Bez „use client”: tych klas używa też zarys przy wczytywaniu, który renderuje serwer.

/**
 * Miesiąc i obok niego wybrany dzień. W węższym oknie dzień jest pod miesiącem, bo inaczej
 * w kratkach nie mieściłyby się nazwy.
 */
export const CALENDAR_GRID =
  "grid grid-cols-1 items-start gap-4 @max-[600px]:gap-3 @min-[1040px]:grid-cols-[minmax(0,1fr)_262px] @min-[1120px]:grid-cols-[minmax(0,1fr)_320px]";

/** Wybrany dzień jedzie za przewijaniem, bo miesiąc bywa wyższy od okna. */
export const DAY_COLUMN = "@min-[1040px]:sticky @min-[1040px]:top-5";

/**
 * Siedem dni obok siebie. Poniżej 600 px (telefon) w kratce są tylko dzień, saldo i kropki,
 * a nazwy wpisów pokazuje wybrany dzień pod miesiącem.
 */
export const WEEK_GRID = "grid grid-cols-7 gap-[5px] @max-[600px]:gap-[3px]";
