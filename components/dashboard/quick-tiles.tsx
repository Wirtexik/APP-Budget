"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  FileChartColumn,
  FileUp,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import { SPAN } from "@/components/glass/grid";
import { useTransferEditor } from "@/components/accounts/transfer-provider";
import { useBudgetEditor } from "@/components/budgets/budget-provider";
import { StageChip, stageLabel } from "@/components/dashboard/stage-chip";
import { useEntryEditor } from "@/components/entry/entry-provider";
import { Glow } from "@/components/glass/glow";
import type { CategoryType } from "@/lib/budget";
import type { ViewId } from "@/lib/navigation";
import { cn } from "@/lib/utils";

type QuickTile = { icon: LucideIcon; label: string; hint: string } & (
  | { entry: CategoryType }
  | { open: "transfer" | "deposit" }
  /** `soon`: zadziała razem z tym widokiem; do tego czasu prowadzi do jego zapowiedzi. */
  | { view: ViewId; soon?: boolean }
);

const tiles = (month: string, goalHint: string | null): QuickTile[] => [
  { icon: TrendingDown, label: "Dodaj wydatek", hint: "np. kawa 14,50", entry: "wydatek" },
  { icon: TrendingUp, label: "Dodaj przychód", hint: "wypłata, premia, zwrot", entry: "przychod" },
  { icon: ArrowLeftRight, label: "Transfer między kontami", hint: "bez udawania wydatku", open: "transfer" },
  { icon: PiggyBank, label: "Wpłać na cel", hint: goalHint ?? "wakacje, laptop, poduszka", open: "deposit" },
  { icon: FileUp, label: "Wczytaj wyciąg", hint: "plik CSV z banku", view: "import", soon: true },
  { icon: FileChartColumn, label: `Raport ${month}`, hint: "podsumowanie miesiąca", view: "analityka" },
];

function Content({
  icon: Icon,
  label,
  hint,
  stage,
  children,
}: Pick<QuickTile, "icon" | "label" | "hint"> & {
  /** Na telefonie pod nazwą, zamiast znaczka z prawej. */
  stage?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <Glow />
      <span aria-hidden className="grid size-[38px] shrink-0 place-items-center rounded-full bg-white @max-[600px]:size-[34px]">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-medium @max-[600px]:text-sm @max-[600px]:leading-tight">{label}</span>
        <span className="block truncate text-[13px] text-ink-soft @max-[600px]:hidden">{hint}</span>
        {stage}
      </span>
      {children}
    </>
  );
}

/** Sześć skrótów z prototypu. */
export function QuickTiles({
  index,
  month,
  goalHint,
}: {
  /** Numer pierwszego kafla w kolejności wejścia. */
  index: number;
  /** W dopełniaczu: „grudnia”. */
  month: string;
  /** „Wakacje: brakuje 1 800 zł”; null, gdy żaden cel nie czeka na wpłatę. */
  goalHint: string | null;
}) {
  const { openNew } = useEntryEditor();
  const { openTransfer } = useTransferEditor();
  const { openMove } = useBudgetEditor();

  function run(tile: Exclude<QuickTile, { view: ViewId }>) {
    if ("entry" in tile) openNew({ type: tile.entry });
    else if (tile.open === "transfer") openTransfer();
    else openMove();
  }

  return tiles(month, goalHint).map((tile, i) => {
    const className = cn(
      SPAN.third,
      "rise glow-card glass-card flex cursor-pointer items-center gap-3 rounded-[20px] px-3.5 py-[11px] text-left transition-transform duration-[450ms] ease-spring hover:-translate-y-1 @max-[600px]:min-h-[58px] @max-[600px]:gap-2 @max-[600px]:rounded-[20px]! @max-[600px]:p-2.5 @max-[600px]:pr-1"
    );
    const style = { "--i": index + i } as CSSProperties;
    if ("view" in tile) {
      return (
        <Link key={tile.label} href={`/${tile.view}`} className={className} style={style}>
          <Content
            {...tile}
            stage={
              tile.soon && (
                <span className="hidden text-[13px] text-ink-soft @max-[600px]:block">
                  {stageLabel(tile.view)}
                </span>
              )
            }
          >
            {tile.soon && <StageChip view={tile.view} className="@max-[600px]:hidden" />}
          </Content>
        </Link>
      );
    }
    return (
      <button
        key={tile.label}
        type="button"
        onClick={() => run(tile)}
        className={className}
        style={style}
      >
        <Content {...tile} />
      </button>
    );
  });
}
