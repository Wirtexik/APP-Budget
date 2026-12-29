"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { renewCodeAction } from "@/app/(app)/znajomi/actions";
import { useDecision } from "@/components/friends/use-decision";
import { glassButton } from "@/components/glass/button";
import { formatCode, type FriendProfile } from "@/lib/friends";

/** Kod do podania znajomemu. Zmiana unieważnia stary, więc prosi o potwierdzenie. */
export function MyCode({ profile }: { profile: FriendProfile | null }) {
  const { busy, decide } = useDecision();
  const [confirming, setConfirming] = useState(false);
  if (!profile) {
    return (
      <p role="alert" className="text-[15px]">
        Nie udało się wczytać Twojego kodu. Odśwież stronę.
      </p>
    );
  }

  const code = formatCode(profile.code);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Skopiowano kod");
    } catch {
      // Bez HTTPS przeglądarka nie daje dostępu do schowka.
      toast.error("Zaznacz kod i skopiuj go ręcznie");
    }
  }

  return (
    <div className="grid gap-2">
      <h3 className="text-sm text-ink-soft">Twój kod</h3>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[22px] font-semibold tracking-[0.04em] whitespace-nowrap tabular-nums select-all">
          {code}
        </span>
        <button
          type="button"
          aria-label="Kopiuj kod"
          title="Kopiuj kod"
          onClick={() => void copy()}
          className="relative z-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/60 hover:bg-white/85"
        >
          <Copy aria-hidden className="size-[18px]" />
        </button>
      </div>
      {confirming ? (
        <div className="drop grid gap-3">
          <p className="text-[13px] text-ink-soft">
            Stary kod przestanie działać. Znajomi i wysłane zaproszenia zostaną.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                decide(renewCodeAction);
                setConfirming(false);
              }}
              className={glassButton()}
            >
              Zmień kod
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className={glassButton({ tone: "quiet" })}
            >
              Zostaw
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-ink-soft">
          Podaj go osobie, która ma Cię zaprosić.{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming(true)}
            className="hit-44 cursor-pointer font-medium text-ink underline-offset-4 hover:underline"
          >
            Zmień kod
          </button>
        </p>
      )}
    </div>
  );
}
