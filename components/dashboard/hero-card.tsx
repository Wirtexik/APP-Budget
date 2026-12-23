import type { CSSProperties } from "react";
import { Instrument_Serif } from "next/font/google";
import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";

import { NewLimitButton } from "@/components/budgets/new-limit-button";
import { SPAN } from "@/components/glass/grid";
import { Orbit, type Ring, type Satellite } from "@/components/dashboard/orbit";
import { glassButton } from "@/components/glass/button";
import { Glow } from "@/components/glass/glow";
import { RisingWords } from "@/components/glass/rising-title";
import { RollingNumber } from "@/components/glass/rolling-number";
import type { MonthOutlook } from "@/lib/dashboard";
import { usedPercent } from "@/lib/limits";
import { wholeZloty } from "@/lib/money";
import { daysLeftLabel, monthMessage } from "@/lib/month-message";
import { cn } from "@/lib/utils";

const serif = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin", "latin-ext"],
});

const wordCount = (text: string) => text.split(" ").length;

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col border-l border-white/30 pl-3">
      <dt className="order-1 text-[13px] text-white/80">{label}</dt>
      <dd className="text-[21px] leading-snug font-semibold tracking-[-0.02em]">
        <RollingNumber value={wholeZloty(value)} /> zł
      </dd>
    </div>
  );
}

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
  const [before, accent, after] = title;
  const { incoming, outgoing } = outlook;
  // Tytuł widoku ma dwa słowa; te w karcie pojawiają się zaraz po nich.
  const accentFrom = 2 + wordCount(before);

  return (
    <section
      data-tone="dark"
      className={cn(
        SPAN.wide,
        "rise glow-card glass-accent grid min-h-[330px] items-center gap-5 rounded-[26px] p-7 text-white @min-[560px]:grid-cols-[minmax(0,1fr)_262px]"
      )}
      style={{ "--i": 1 } as CSSProperties}
    >
      <Glow />
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-white/16 px-3 py-[5px] text-[13px]">
          <CalendarDays aria-hidden className="size-[18px]" />
          {month}, {daysLeftLabel(outlook.daysLeft)}
        </p>
        <h2 className="mt-3.5 mb-2.5 text-[clamp(26px,3.2cqi,38px)] leading-[1.08] font-semibold tracking-[-0.03em] text-balance">
          <RisingWords from={2}>{before}</RisingWords>{" "}
          <em className={cn(serif.className, "text-[1.13em] tracking-[-0.01em]")}>
            <RisingWords from={accentFrom}>{accent}</RisingWords>
          </em>
          {after && (
            <>
              {" "}
              <RisingWords from={accentFrom + wordCount(accent)}>{after}</RisingWords>
            </>
          )}
        </h2>
        <p className="max-w-[44ch] text-[15px] leading-normal text-white/85">
          {text}
          {!paymentsKnown && " Zaplanowanych płatności nie udało się wczytać."}
        </p>

        <dl className="mt-[18px] mb-5 flex flex-wrap gap-x-[26px] gap-y-3">
          {leftFigures(outlook).map((figure) => (
            <Stat key={figure.label} {...figure} />
          ))}
          {paymentsKnown && <Stat label="płatności przed Tobą" value={outgoing} />}
          {incoming > 0 && <Stat label="wpływy przed Tobą" value={incoming} />}
        </dl>

        <div className="flex flex-wrap gap-2.5">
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
