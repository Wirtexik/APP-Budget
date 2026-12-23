"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { pluralEntries } from "@/lib/budget";
import { materializeRecurring } from "@/lib/recurring-queries";

/**
 * Raz po otwarciu aplikacji tworzy należne wpisy ze zleceń stałych (baza robi to
 * też sama raz dziennie) i odświeża widok, jeśli coś doszło.
 */
export function useDueRecurring() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    void materializeRecurring().then(({ error, created }) => {
      if (cancelled) return;
      if (error) {
        toast.error("Nie udało się wykonać zleceń stałych", { description: error });
      } else if (created > 0) {
        toast.success(`Dodano ${created} ${pluralEntries(created)} ze zleceń stałych`);
        router.refresh();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router]);
}
