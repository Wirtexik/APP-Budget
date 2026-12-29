import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { HOME_PATH, LOGIN_PATH } from "@/lib/navigation";
import { sessionCookieOptions } from "@/lib/session-cookies";
import { supabaseEnv } from "@/lib/supabase-env";

// Działa przed widokami wersji 2.0 i ekranem logowania: odświeża wygasłą sesję
// (tylko tu da się zapisać nowe ciasteczka) i od razu kieruje na właściwy
// ekran. Dane i tak chroni RLS oraz `requireSession` w lib/server/session.ts.
export async function proxy(request: NextRequest) {
  const onLogin = request.nextUrl.pathname === LOGIN_PATH;
  const goTo = (path: string) => NextResponse.redirect(new URL(path, request.url));

  const env = supabaseEnv();
  if (!env) return onLogin ? NextResponse.next() : goTo(LOGIN_PATH);

  let response = NextResponse.next({ request });
  const protocol = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol;
  const supabase = createServerClient(env.url, env.anonKey, {
    cookieOptions: sessionCookieOptions(protocol),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        // Nowe ciasteczka muszą trafić i do tego żądania (widok renderuje się
        // zaraz po proxy), i do przeglądarki.
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  if (signedIn !== onLogin) return response;

  const redirect = goTo(signedIn ? HOME_PATH : LOGIN_PATH);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

// Lista musi być wpisana na stałe (Next czyta ją przy budowaniu). Test
// lib/navigation.test.ts pilnuje, żeby był tu każdy widok z menu.
export const config = {
  matcher: [
    "/login",
    "/pulpit/:path*",
    "/transakcje/:path*",
    "/analityka/:path*",
    "/kalendarz/:path*",
    "/budzety/:path*",
    "/konta/:path*",
    "/znajomi/:path*",
    "/stale/:path*",
    "/import/:path*",
    "/ustawienia/:path*",
  ],
};
