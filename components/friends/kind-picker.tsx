"use client";

import type { FriendTransferKind } from "@/lib/friend-transfers";
import { cn } from "@/lib/utils";

const KINDS: { value: FriendTransferKind; label: string; hint: string }[] = [
  { value: "zwrot", label: "Zwrot", hint: "Oddaję swoją część. U drugiej osoby obniży jej wydatek." },
  { value: "darowizna", label: "Darowizna", hint: "Prezent albo wsparcie. U drugiej osoby to przychód." },
];

/** Rodzaj przelewu. Na starcie żaden: od niego zależy, jak policzy go druga osoba. */
export function KindPicker({
  value,
  disabled,
  onChange,
}: {
  value: FriendTransferKind | null;
  disabled: boolean;
  onChange: (kind: FriendTransferKind) => void;
}) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0">
      <legend className="mb-2 text-sm text-ink-soft">Co to za przelew?</legend>
      <div className="grid grid-cols-2 gap-2.5">
        {KINDS.map((kind) => {
          const active = kind.value === value;
          return (
            <button
              key={kind.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(kind.value)}
              className={cn(
                "grid cursor-pointer content-start gap-1 rounded-2xl p-4 text-left transition-colors",
                active
                  ? "bg-ink text-white"
                  : "bg-white shadow-[inset_0_0_0_1px_var(--ink-line)] hover:bg-ink/5"
              )}
            >
              <span className="font-medium">{kind.label}</span>
              <span className={cn("text-[13px]", active ? "text-white/80" : "text-ink-soft")}>
                {kind.hint}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
