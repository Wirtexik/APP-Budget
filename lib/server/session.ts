import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { emailToLogin } from "@/lib/auth";
import { LOGIN_PATH } from "@/lib/navigation";
import { sessionCookieOptions } from "@/lib/session-cookies";
import { supabaseEnv } from "@/lib/supabase-env";

// Klient dla komponentów serwerowych: osobny na każde żądanie, z sesją
// z ciasteczek, więc RLS działa jak w przeglądarce.
async function createClient() {
  const env = supabaseEnv();
  if (!env) return null;

  const [store, incoming] = await Promise.all([cookies(), headers()]);
  return createServerClient(env.url, env.anonKey, {
    cookieOptions: sessionCookieOptions(incoming.get("x-forwarded-proto")),
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Komponent serwerowy nie może zapisać ciasteczek. Odświeżoną sesję
          // zapisuje proxy.ts, które działa przed każdym widokiem.
        }
      },
    },
  });
}

export interface CurrentUser {
  id: string;
  login: string;
}

export interface ServerSession {
  supabase: SupabaseClient;
  user: CurrentUser;
}

// Sesja z ciasteczek albo null. `getClaims` sprawdza podpis tokenu;
// `getSession` ufałoby ciasteczku. `cache` – raz na żądanie.
export const readSession = cache(async (): Promise<ServerSession | null> => {
  const supabase = await createClient();
  const claims = (await supabase?.auth.getClaims())?.data?.claims;
  if (!supabase || !claims) return null;
  return { supabase, user: { id: claims.sub, login: emailToLogin(claims.email) } };
});

// Sesja albo przekierowanie na /login. Wołać wszędzie tam, gdzie serwer czyta
// dane: układ nie wykonuje się ponownie przy zmianie widoku, więc sam w sobie
// nie jest zabezpieczeniem.
export async function requireSession(): Promise<ServerSession> {
  return (await readSession()) ?? redirect(LOGIN_PATH);
}
