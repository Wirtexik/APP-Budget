import type { CSSProperties } from "react";
import { Instrument_Serif } from "next/font/google";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Plus } from "lucide-react";

import { SPAN } from "@/components/dashboard/grid";
import { Orbit, type Satellite } from "@/components/dashboard/orbit";
import { glassButton } from "@/components/glass/button";
import { Glow } from "@/components/glass/glow";
import { RisingWords } from "@/components/glass/rising-title";
import { RollingNumber } from "@/components/glass/rolling-number";
import type { MonthOutlook } from "@/lib/dashboard";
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
  const { income, left, incoming, outgoing } = outlook;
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
          <Stat
            label={
              left >= 0 ? "zostało z przychodów" : income > 0 ? "ponad przychody" : "wydane do dziś"
            }
            value={Math.abs(left)}
          />
          {paymentsKnown && <Stat label="płatności przed Tobą" value={outgoing} />}
          {incoming > 0 && <Stat label="wpływy przed Tobą" value={incoming} />}
        </dl>

        <div className="flex flex-wrap gap-2.5">
          <Link href="/budzety" className={glassButton({ tone: "white" })}>
            Zobacz budżety
            <ArrowUpRight aria-hidden />
          </Link>
          <Link href="/budzety" className={glassButton({ tone: "outline" })}>
            <Plus aria-hidden />
            Nowy limit
          </Link>
        </div>
      </div>
      <Orbit percent={outlook.usedPercent} satellites={satellites} />
    </section>
  );
}
