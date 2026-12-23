import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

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
// błędzie sieci, więc zdarzenie zawsze przyjdzie.
export function signOut() {
  void getSupabase().auth.signOut();
}
