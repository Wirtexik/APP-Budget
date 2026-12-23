"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

import { glassButton } from "@/components/glass/button";

/** Ponownie pobiera dane widoku z serwera. */
export function RetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      className={glassButton()}
    >
      {pending ? "Wczytywanie…" : "Spróbuj ponownie"}
    </button>
  );
}
