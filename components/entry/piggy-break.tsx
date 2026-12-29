"use client";

import { useState, useTransition } from "react";

import { glassButton } from "@/components/glass/button";

/** Rozbicie skarbonki: nie da się go edytować, a usunięcie cofa rozbicie. */
export function PiggyBreak({
  onDelete,
  onClose,
  onBusyChange,
}: {
  onDelete: () => Promise<string | null>;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function remove() {
    onBusyChange(true);
    startTransition(async () => {
      const failure = await onDelete();
      onBusyChange(false);
      if (failure) setError(failure);
    });
  }

  return (
    <div className="grid gap-4 p-6 sm:p-7">
      <h2 className="text-xl font-semibold tracking-[-0.02em]">Rozbicie skarbonki</h2>
      <p className="text-[15px] text-ink-soft">
        Tego wpisu nie da się edytować. Usunięcie cofa rozbicie: cała kwota wraca do skarbonki.
      </p>
      {error && (
        <p role="alert" className="text-[15px] font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={onClose} className={glassButton({ tone: "quiet" })}>
          Zostaw
        </button>
        <button type="button" disabled={busy} onClick={remove} className={glassButton({ tone: "danger" })}>
          {busy ? "Usuwanie…" : "Cofnij rozbicie"}
        </button>
      </div>
    </div>
  );
}
