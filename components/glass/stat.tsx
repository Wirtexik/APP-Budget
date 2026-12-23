import { RollingNumber } from "@/components/glass/rolling-number";
import { wholeZloty } from "@/lib/money";

/** Liczba z podpisem na ciemnej karcie; stoi w `<dl>`. Kwota w groszach. */
export function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col border-l border-white/30 pl-3">
      <dt className="order-1 text-[13px] text-white/80">{label}</dt>
      <dd className="text-[21px] leading-snug font-semibold tracking-[-0.02em]">
        <RollingNumber value={wholeZloty(value)} /> zł
      </dd>
    </div>
  );
}
