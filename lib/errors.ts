// Komunikaty błędów Supabase dla użytkownika. Wszystkie zapytania z lib/ zwracają
// tekst z `errorMessage`, a nie surowe (angielskie) `error.message`.
import type { PostgrestError } from "@supabase/supabase-js";

/** Komunikaty zastępujące domyślne dla wybranych kodów (np. błędy zleceń stałych). */
export type ErrorOverrides = Partial<Record<string, string>>;

const MIGRATION_NEEDED =
  "Baza nie ma jeszcze nowych tabel albo kolumn. Uruchom najnowszą migrację z supabase/migrations.";

// Kody PostgreSQL (5 znaków) i PostgREST (PGRST…).
const MESSAGES: Record<string, string> = {
  // Nieznana kolumna, tabela albo funkcja.
  "42703": MIGRATION_NEEDED,
  "42P01": MIGRATION_NEEDED,
  "42883": MIGRATION_NEEDED,
  PGRST202: MIGRATION_NEEDED,
  PGRST204: MIGRATION_NEEDED,
  PGRST205: MIGRATION_NEEDED,
  "23503": "Powiązany wpis nie istnieje albo nie należy do Ciebie.",
  "23505": "Taki wpis już istnieje.",
  "23514": "Niepoprawne dane – sprawdź wpisane wartości.",
  "22003": "Kwota jest za duża.",
  "42501": "Brak uprawnień do tej operacji.",
  PGRST301: "Sesja wygasła – zaloguj się ponownie.",
  PGRST303: "Sesja wygasła – zaloguj się ponownie.",
};

// fetch() przy braku sieci zgłasza TypeError, który supabase-js przekazuje jako `message`.
const NETWORK_ERROR = /failed to fetch|networkerror|load failed|fetch failed/i;

const NETWORK_MESSAGE =
  "Brak połączenia z serwerem – sprawdź internet i spróbuj ponownie.";
const UNKNOWN_ERROR = "Coś poszło nie tak – spróbuj ponownie.";

export function errorMessage(
  error: Pick<PostgrestError, "code" | "message">,
  overrides: ErrorOverrides = {}
): string {
  const known = overrides[error.code] ?? MESSAGES[error.code];
  if (known) return known;
  if (NETWORK_ERROR.test(error.message)) return NETWORK_MESSAGE;
  // Błąd serwera bywa bez treści, a pusty komunikat wyglądałby jak brak błędu.
  return error.message || UNKNOWN_ERROR;
}

// Komunikat dla wyjątku rzuconego zamiast zwróconego błędu (np. zerwane
// połączenie w trakcie zapytania). Hooki zapisu łapią go, żeby przycisk nie
// został zablokowany na zawsze.
export function thrownMessage(thrown: unknown): string {
  const message = thrown instanceof Error ? thrown.message : String(thrown);
  return NETWORK_ERROR.test(message) ? NETWORK_MESSAGE : UNKNOWN_ERROR;
}
