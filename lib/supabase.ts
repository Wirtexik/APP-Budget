import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { loginToEmail } from "@/lib/auth";
import { thrownMessage } from "@/lib/errors";
import { passwordFailure, type PasswordValues } from "@/lib/password";
import { sessionCookieOptions } from "@/lib/session-cookies";
import { supabaseEnv } from "@/lib/supabase-env";

let client: SupabaseClient | null = null;

// Klient dla przeglądarki. Sesja jest w ciasteczkach (nie w localStorage),
// więc widzi ją też serwer: proxy.ts i lib/server/session.ts.
// Tworzony leniwie, bo bez konfiguracji nie ma z czego go zbudować.
export function getSupabase(): SupabaseClient {
  if (client) return client;

  const env = supabaseEnv();
  if (!env) throw new Error("SUPABASE_NOT_CONFIGURED");

  client = createBrowserClient(env.url, env.anonKey, {
    cookieOptions: sessionCookieOptions(window.location.protocol),
  });
  return client;
}

// Przekierowanie na /login robi listener `onAuthStateChange` (SessionGate
// w starym interfejsie, `useSignedOutRedirect` w nowym) – działa też przy
// wylogowaniu w innej karcie. `signOut()` usuwa sesję lokalnie nawet przy
// błędzie sieci, więc zdarzenie zawsze przyjdzie. `local`: tylko to urządzenie,
// bo domyślnie Supabase wylogowuje wszystkie naraz.
export function signOut() {
  void getSupabase().auth.signOut({ scope: "local" });
}

/**
 * Zmiana hasła prosto z przeglądarki, więc żadne hasło nie przechodzi przez nasz serwer.
 * Obecne sprawdza zwykłe logowanie: Supabase wymaga go przy zmianie tylko po włączeniu tego
 * w panelu. Po zmianie Supabase sam kończy sesje na pozostałych urządzeniach. Zwraca
 * komunikat błędu albo null.
 */
export async function changePassword(
  login: string,
  { current, next }: Pick<PasswordValues, "current" | "next">
): Promise<string | null> {
  const { auth } = getSupabase();
  try {
    const signedIn = await auth.signInWithPassword({ email: loginToEmail(login), password: current });
    if (signedIn.error) return passwordFailure(signedIn.error);
    const { error } = await auth.updateUser({ password: next, current_password: current });
    return error && passwordFailure(error);
  } catch (thrown) {
    return thrownMessage(thrown);
  }
}
