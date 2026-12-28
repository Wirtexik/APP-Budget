"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { glassButton } from "@/components/glass/button";
import { Field } from "@/components/glass/field";
import { Glass } from "@/components/glass/glass";
import { LogoMark } from "@/components/glass/logo-mark";
import { beginStart } from "@/components/start/start-store";
import { loginToEmail } from "@/lib/auth";
import { HOME_PATH } from "@/lib/navigation";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

// Komunikat dla użytkownika albo null, gdy logowanie się udało.
async function signIn(login: string, password: string): Promise<string | null> {
  try {
    const { error } = await getSupabase().auth.signInWithPassword({
      email: loginToEmail(login),
      password,
    });
    if (!error) return null;
    return error.message === "Invalid login credentials"
      ? "Nieprawidłowy login lub hasło."
      : error.message;
  } catch (err) {
    return err instanceof Error && err.message === "SUPABASE_NOT_CONFIGURED"
      ? "Brak konfiguracji Supabase. Uzupełnij plik .env.local."
      : "Nie udało się zalogować. Spróbuj ponownie.";
  }
}

export function LoginForm() {
  const router = useRouter();
  const logo = useRef<HTMLSpanElement>(null);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const failure = await signIn(login, password);
    if (failure) {
      setError(failure);
      setLoading(false);
      return;
    }

    if (logo.current) beginStart(logo.current.getBoundingClientRect());
    // `replace`: „Wstecz” z aplikacji nie ma wracać do logowania.
    router.replace(HOME_PATH);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rise relative isolate grid w-full max-w-[400px] gap-3.5 rounded-[34px] px-6 pt-8 pb-7 shadow-[0_50px_100px_-40px_rgb(20_18_15/0.8)] sm:px-8"
    >
      <Glass anchor="center" />
      <span
        ref={logo}
        className="grid size-16 place-items-center rounded-[22px] bg-ink text-white"
      >
        <LogoMark className="size-[38px]" />
      </span>
      <div className="mt-1 mb-1">
        <h1 className="text-[30px] leading-tight font-semibold tracking-[-0.03em]">Zaloguj się</h1>
        <p className="text-[15px] text-ink-soft">Twój budżet czeka.</p>
      </div>

      {/* Bez `name`: formularz wysłany, zanim wczyta się skrypt strony, wpisałby hasło do adresu. */}
      <Field
        label="Login"
        id="login"
        type="text"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        value={login}
        onChange={(e) => setLogin(e.target.value)}
        disabled={loading}
      />
      <Field
        label="Hasło"
        id="password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={loading}
      />

      {error && (
        <p role="alert" className="text-[15px] font-medium text-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className={cn(glassButton({ size: "lg" }), "mt-1.5 w-full")}
      >
        {loading ? "Logowanie…" : "Zaloguj się"}
      </button>
    </form>
  );
}
