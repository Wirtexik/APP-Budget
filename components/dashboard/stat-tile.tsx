import type { CSSProperties } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import { SPAN } from "@/components/glass/grid";
import { StageChip } from "@/components/dashboard/stage-chip";
import { Glow } from "@/components/glass/glow";
import { RollingNumber } from "@/components/glass/rolling-number";
import { wholeZloty } from "@/lib/money";
import type { ViewId } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const TILE =
  "rise glow-card flex min-h-[168px] flex-col gap-0.5 rounded-[26px] p-5 transition-transform duration-[450ms] ease-spring hover:-translate-y-1";
const FIGURE =
  "mt-3.5 text-[clamp(23px,2.75cqi,32px)] leading-snug font-semibold tracking-[-0.035em] whitespace-nowrap";

function TileIcon({ icon: Icon, accent }: { icon: LucideIcon; accent?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-[38px] shrink-0 place-items-center rounded-full",
        accent ? "bg-white/16" : "bg-white"
      )}
    >
      <Icon className="size-[18px]" />
    </span>
  );
}

/** Linia trendu: tylko kształt zmian, bez osi i podpisów. */
function Sparkline({ values }: { values: number[] }) {
  const min = Math.min(...values);
  const spread = Math.max(...values) - min;
  const points = values.map((value, i) => [
    1 + (i / (values.length - 1)) * 70,
    spread === 0 ? 15 : 27 - ((value - min) / spread) * 24,
  ]);
  const [x, y] = points[points.length - 1];
  return (
    <svg
      viewBox="0 0 74 30"
      aria-hidden
      className="h-[30px] w-[74px] shrink-0 overflow-visible fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path
        className="trace"
        pathLength="1"
        d={`M${points.map((point) => point.map((n) => n.toFixed(1)).join(" ")).join("L")}`}
      />
      <circle className="trace-end fill-current stroke-none" cx={x} cy={y} r="3" />
    </svg>
  );
}

/** Kafel z kwotą, zmianą wobec poprzedniego miesiąca i linią trendu. */
export function StatTile({
  index,
  icon,
  label,
  note,
  total,
  change,
  goodWhenUp,
  trend,
  accent = false,
}: {
  index: number;
  icon: LucideIcon;
  label: string;
  note: string;
  /** W groszach. */
  total: number;
  /** W procentach; null, gdy nie ma z czym porównać. */
  change: number | null;
  /** Czy wzrost to dobra wiadomość (przychody tak, wydatki nie). */
  goodWhenUp: boolean;
  trend: number[];
  accent?: boolean;
}) {
  return (
    <article
      data-tone={accent ? "dark" : undefined}
      className={cn(TILE, SPAN.tile, accent ? "glass-accent text-white" : "glass-card")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <header className="mb-auto flex items-center justify-between">
        <TileIcon icon={icon} accent={accent} />
        {change !== null && (
          <span
            className={cn(
              "rounded-xl bg-white/75 px-[9px] py-[3px] text-[13px] leading-snug font-semibold text-ink-soft",
              change !== 0 && (change > 0 === goodWhenUp ? "text-positive" : "text-danger")
            )}
          >
            {change > 0 ? "+" : change < 0 ? "−" : ""}
            {Math.abs(change)}%
            <span className="sr-only"> wobec poprzedniego miesiąca</span>
          </span>
        )}
      </header>
      <p className={FIGURE}>
        <RollingNumber value={wholeZloty(total)} />
        <small className="ml-[0.25em] text-[0.58em] font-medium tracking-normal">zł</small>
      </p>
      <footer className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-medium">{label}</h2>
          <p className={cn("text-[13px]", accent ? "text-white/80" : "text-ink-soft")}>{note}</p>
        </div>
        <Sparkline values={trend} />
      </footer>
    </article>
  );
}

/** Kafel, którego danych nie udało się wczytać; reszta Pulpitu działa. */
export function FailedTile({
  index,
  icon,
  label,
}: {
  index: number;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <article
      className={cn(TILE, SPAN.tile, "glass-card")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <header className="mb-auto">
        <TileIcon icon={icon} />
      </header>
      <p aria-hidden className={cn(FIGURE, "text-ink-soft")}>
        —
      </p>
      <h2 className="font-medium">{label}</h2>
      <p role="alert" className="text-[13px] text-danger">
        nie udało się wczytać
      </p>
    </article>
  );
}

/** Kafel, którego dane powstaną razem z podanym widokiem. */
export function SoonTile({
  index,
  icon,
  label,
  note,
  view,
}: {
  index: number;
  icon: LucideIcon;
  label: string;
  note: string;
  view: ViewId;
}) {
  return (
    <Link
      href={`/${view}`}
      className={cn(TILE, SPAN.tile, "glass-card")}
      style={{ "--i": index } as CSSProperties}
    >
      <Glow />
      <span className="mb-auto flex items-center justify-between">
        <TileIcon icon={icon} />
        <StageChip view={view} />
      </span>
      <span aria-hidden className={cn(FIGURE, "text-ink-soft")}>
        —
      </span>
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-[13px] text-ink-soft">{note}</span>
      </span>
    </Link>
  );
}
