"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { Card } from "@/components/analytics/card";
import { glassButton } from "@/components/glass/button";
import { Field } from "@/components/glass/field";
import { SPAN } from "@/components/glass/grid";
import { MIN_PASSWORD, passwordError, type PasswordValues } from "@/lib/password";
import { changePassword } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const EMPTY: PasswordValues = { current: "", next: "", repeated: "" };

/**
 * `id` i `autoComplete` czytają menedżery haseł. Bez `name`: formularz wysłany, zanim wczyta się
 * skrypt strony, wpisałby hasła do adresu.
 */
const FIELDS = [
  { key: "current", label: "Obecne hasło", id: "current-password", autoComplete: "current-password" },
  { key: "next", label: "Nowe hasło", id: "new-password", autoComplete: "new-password" },
  { key: "repeated", label: "Powtórz nowe hasło", id: "repeat-password", autoComplete: "new-password" },
] as const;

/** Zmiana hasła; hasła idą z przeglądarki prosto do Supabase. */
export function PasswordCard({ index, login }: { index: number; login: string }) {
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const wrong = passwordError(values);
    setError(wrong);
    if (wrong) return;
    startTransition(async () => {
      const failure = await changePassword(login, values);
      setError(failure);
      if (failure) return;
      setValues(EMPTY);
      toast.success("Zmieniono hasło", {
        description: "Pozostałe urządzenia poproszą o nowe najpóźniej za godzinę.",
      });
    });
  }

  return (
    <Card
      index={index}
      span={cn(SPAN.side, "self-start")}
      title="Hasło"
      note={`Co najmniej ${MIN_PASSWORD} znaków`}
    >
      <form onSubmit={handleSubmit} className="mt-4 grid gap-3.5">
        {/* Menedżer haseł musi wiedzieć, do którego loginu zapisać nowe hasło. */}
        <input type="text" id="username" autoComplete="username" value={login} readOnly hidden />
        {FIELDS.map(({ key, ...field }) => (
          <Field
            key={key}
            {...field}
            type="password"
            value={values[key]}
            disabled={busy}
            onChange={(e) => {
              setError(null);
              setValues((v) => ({ ...v, [key]: e.target.value }));
            }}
          />
        ))}
        {error && (
          <p role="alert" className="text-[15px] font-medium text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={cn(glassButton(), "mt-1 w-full")}>
          {busy ? "Zmienianie…" : "Zmień hasło"}
        </button>
        <p className="text-[13px] text-ink-soft">
          Zapisz je w bezpiecznym miejscu: zapomnianego hasła nie da się jeszcze odzyskać w
          aplikacji.
        </p>
      </form>
    </Card>
  );
}
