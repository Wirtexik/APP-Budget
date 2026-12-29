import Link from "next/link";

import { PlannedChip } from "@/components/calendar/day-chip";
import { Dot } from "@/components/calendar/day-dots";
import type { DotKind } from "@/lib/calendar";

const DOTS: [DotKind, string][] = [
  ["expense", "wydatek"],
  ["income", "przychód"],
  ["moved", "transfer, zwrot"],
  ["planned", "zaplanowane"],
];

/** Co znaczą kratki. `inviting` – nie ma jeszcze żadnej stałej płatności. */
export function CalendarLegend({ inviting }: { inviting: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-[9px] text-[13px] text-ink-soft @max-[600px]:px-1.5 @max-[600px]:pb-1 @max-[600px]:leading-snug">
      <ul className="hidden flex-wrap gap-x-4 gap-y-1 @max-[600px]:flex">
        {DOTS.map(([kind, name]) => (
          <li key={kind} className="flex items-center gap-1.5">
            <Dot kind={kind} />
            {name}
          </li>
        ))}
      </ul>
      <p className="@max-[600px]:hidden">
        Liczba w rogu to saldo na koniec dnia, od jutra przewidywane po zaplanowanych płatnościach.
      </p>
      <p className="hidden @max-[600px]:block">
        Liczba pod dniem to saldo na koniec dnia (k to tysiące złotych), od jutra przewidywane po
        zaplanowanych płatnościach.
      </p>
      <span className="contents @max-[600px]:hidden">
        <PlannedChip />
      </span>
      <p>
        {/* Palcem nie da się przeciągać, bo ten sam ruch przewija ekran. */}
        <span className="@max-[600px]:hidden pointer-coarse:hidden">
          Wpis możesz przeciągnąć na inny dzień.{" "}
        </span>
        {inviting && (
          <>
            Gdy dodasz{" "}
            <Link href="/stale" className="hit-44 font-medium text-ink underline underline-offset-4">
              stałe płatności
            </Link>
            , zobaczysz tu też, ile zostanie po rachunkach.
          </>
        )}
      </p>
    </div>
  );
}
