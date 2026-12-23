/** Podpisane kwoty jedna pod drugą, z których wynika duża liczba na karcie. */
export function AmountList({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="mt-auto grid gap-[7px] text-sm">
      {rows.map(({ label, value }) => (
        <div key={label} className="flex justify-between gap-2.5">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="font-medium whitespace-nowrap tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const BIG_AMOUNT =
  "mt-2 text-[clamp(28px,3.4cqi,38px)] leading-[1.15] font-semibold tracking-[-0.035em] whitespace-nowrap";
