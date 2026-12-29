/** Zarys listy w czasie wczytywania. */
export default function TransactionsLoading() {
  return (
    <div role="status" className="grid gap-5">
      <span className="sr-only">Wczytywanie…</span>
      <div className="glass-card h-[68px] @max-[600px]:h-[172px] animate-pulse rounded-[26px]" />
      <div className="grid gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[58px] animate-pulse rounded-2xl bg-white/40" />
        ))}
      </div>
    </div>
  );
}
