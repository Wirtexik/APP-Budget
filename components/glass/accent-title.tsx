import { Instrument_Serif } from "next/font/google";

import { RisingWords } from "@/components/glass/rising-title";
import type { MonthMessage } from "@/lib/month-message";
import { cn } from "@/lib/utils";

const serif = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin", "latin-ext"],
});

const wordCount = (text: string) => text.split(" ").length;

/** Duży nagłówek ciemnej karty; środkową część wyróżnia krój pisma. */
export function AccentTitle({
  title: [before, accent, after],
  from,
}: {
  title: MonthMessage["title"];
  /** Ile słów pojawia się wcześniej (tytuł widoku). */
  from: number;
}) {
  const accentFrom = from + wordCount(before);
  return (
    <h2 className="mt-3.5 mb-2.5 text-[clamp(26px,3.2cqi,38px)] leading-[1.08] font-semibold tracking-[-0.03em] text-balance">
      <RisingWords from={from}>{before}</RisingWords>{" "}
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
  );
}
