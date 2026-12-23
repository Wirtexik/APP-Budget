import Link from "next/link";

import { PlannedChip } from "@/components/calendar/day-chip";

/** Co znaczą kratki. `inviting` – nie ma jeszcze żadnej stałej płatności. */
export function CalendarLegend({ inviting }: { inviting: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-[9px] text-[13px] text-ink-soft">
      <p>
        Liczba w rogu to saldo na koniec dnia, od jutra przewidywane po zaplanowanych płatnościach.
      </p>
      <PlannedChip />
      <p>
        Wpis możesz przeciągnąć na inny dzień.
        {inviting && (
          <>
            {" "}
            Gdy dodasz{" "}
            <Link href="/stale" className="font-medium text-ink underline underline-offset-4">
              stałe płatności
            </Link>
            , zobaczysz tu też, ile zostanie po rachunkach.
          </>
        )}
      </p>
    </div>
  );
}
