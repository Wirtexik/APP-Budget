// Ustawienia widoku w ciasteczkach, a nie w localStorage: serwer od razu
// renderuje stronę we właściwej postaci, bez przeskoku po wczytaniu.

/** Rozwinięte menu boczne; domyślnie zwinięte. */
export const MENU_COOKIE = "menu";
/** Łączenie takich samych wpisów w Transakcjach; domyślnie włączone. */
export const MERGE_COOKIE = "laczenie";

const YEAR = 60 * 60 * 24 * 365;

export const isMenuOpen = (value: string | undefined) => value === "1";
export const isMerging = (value: string | undefined) => value !== "0";

export function saveUiCookie(name: typeof MENU_COOKIE | typeof MERGE_COOKIE, on: boolean) {
  document.cookie = `${name}=${on ? 1 : 0}; path=/; max-age=${YEAR}; samesite=lax`;
}
