import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";

import { NewLimitButton } from "@/components/budgets/new-limit-button";
import { SPAN } from "@/components/glass/grid";
import { Orbit, type Ring, type Satellite } from "@/components/dashboard/orbit";
import { AccentTitle } from "@/components/glass/accent-title";
import { glassButton } from "@/components/glass/button";
import { Glow } from "@/components/glass/glow";
import { Stat } from "@/components/glass/stat";
import type { MonthOutlook } from "@/lib/dashboard";
import { usedPercent } from "@/lib/limits";
import { daysLeftLabel, monthMessage } from "@/lib/month-message";
import { cn } from "@/lib/utils";

/** Z limitami pierścień pokazuje ich wykorzystanie, bez nich część wydanych przychodów. */
function ringOf({ spending, usedPercent: ofIncome }: MonthOutlook): Ring {
  if (spending) {
    return { percent: usedPercent(spending), label: "limitów", over: spending.used > spending.limit };
  }
  return ofIncome === null
    ? { percent: null, label: "bez przychodów", over: false }
    : { percent: ofIncome, label: "przychodów", over: ofIncome > 100 };
}

interface Figure {
  label: string;
  value: number;
}

function leftFigures({ spending, left, income, expenses, saved }: MonthOutlook): Figure[] {
  if (spending) {
    const inLimits = spending.limit - spending.used;
    return [{ label: inLimits >= 0 ? "zostało w limitach" : "ponad limity", value: Math.abs(inLimits) }];
  }
  const figures: Figure[] = [
    left >= 0
      ? { label: "zostało z przychodów", value: left }
      : income > 0
        ? { label: "ponad przychody", value: -left }
        : { label: "wydane do dziś", value: expenses },
  ];
  // Bez tego przychody minus wydatki z kafli nie dawałyby tej samej kwoty.
  if (saved !== 0) figures.push({ label: saved > 0 ? "odłożone" : "wróciło z celów", value: Math.abs(saved) });
  return figures;
}

/** Karta główna: jak idzie miesiąc i na co poszło najwięcej. */
export function HeroCard({
  month,
  outlook,
  paymentsKnown,
  satellites,
}: {
  /** W mianowniku, wielką literą. */
  month: string;
  outlook: MonthOutlook;
  /** false, gdy nie udało się pobrać płatności – karta o nich nie milczy. */
  paymentsKnown: boolean;
  satellites: Satellite[];
}) {
  const { title, text } = monthMessage(outlook, month);
  const { incoming, outgoing } = outlook;

  return (
    <section
      data-tone="dark"
      className={cn(
        SPAN.wide,
        "rise glow-card glass-accent grid min-h-[330px] items-center gap-5 rounded-[26px] p-7 text-white @min-[560px]:grid-cols-[minmax(0,1fr)_262px] @max-[600px]:min-h-0 @max-[600px]:grid-cols-1 @max-[600px]:gap-4 @max-[600px]:p-5 @max-[600px]:[&>:last-child]:order-first"
      )}
      style={{ "--i": 1 } as CSSProperties}
    >
      <Glow />
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-white/16 px-3 py-[5px] text-[13px]">
          <CalendarDays aria-hidden className="size-[18px]" />
          {month}, {daysLeftLabel(outlook.daysLeft)}
        </p>
        {/* Tytuł widoku ma dwa słowa; te w karcie pojawiają się zaraz po nich. */}
        <AccentTitle title={title} from={2} />
        <p className="max-w-[44ch] text-[15px] leading-normal text-white/85">
          {text}
          {!paymentsKnown && " Zaplanowanych płatności nie udało się wczytać."}
        </p>

        <dl className="mt-[18px] mb-5 flex flex-wrap gap-x-[26px] gap-y-3 @max-[600px]:grid @max-[600px]:grid-cols-2 @max-[600px]:gap-x-3">
          {leftFigures(outlook).map((figure) => (
            <Stat key={figure.label} {...figure} />
          ))}
          {paymentsKnown && <Stat label="płatności przed Tobą" value={outgoing} />}
          {incoming > 0 && <Stat label="wpływy przed Tobą" value={incoming} />}
        </dl>

        <div className="flex flex-wrap gap-2.5 @max-[600px]:gap-2 @max-[600px]:*:flex-1 @max-[600px]:*:px-3">
          <Link href="/budzety" className={glassButton({ tone: "white" })}>
            Zobacz budżety
            <ArrowUpRight aria-hidden />
          </Link>
          <NewLimitButton tone="outline" />
        </div>
      </div>
      <Orbit
        ring={ringOf(outlook)}
        satellites={satellites}
        listLabel={outlook.spending ? "Limity kategorii" : "Największe wydatki miesiąca"}
      />
    </section>
  );
}
