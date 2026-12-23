import { paidAmount, toGrosze, type Entry } from "@/lib/budget";
import { friendLinkText } from "@/lib/friend-transfers";
import { money } from "@/lib/money";

/** Co jeszcze wiadomo o wpisie: z kim jest przelew i ile z wydatku wróciło. */
export function EntryStory({ entry }: { entry: Entry }) {
  const returned = toGrosze(entry.refunded);
  const lines = [
    entry.friend && `Przelew ze znajomym · ${friendLinkText(entry.friend)}`,
    returned > 0 &&
      `Wróciło ${money(returned)}, więc ten wydatek kosztuje ${money(paidAmount(entry) - returned)}.`,
  ].filter((line) => typeof line === "string");
  if (lines.length === 0) return null;
  return (
    <div className="grid gap-1 rounded-2xl bg-ink/5 px-4 py-3 text-[15px]">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
