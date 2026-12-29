import { plannedPayments, plannedSentence } from "@/lib/calendar";
import { findView } from "@/lib/navigation";
import type { PageSearchParams } from "@/lib/search-params";
import { readCalendar } from "@/lib/server/calendar";

// Zdanie w nagłówku. To osobny fragment widoku, a nie część układu: układ Next trzyma
// w pamięci przeglądarki, więc po zmianie w innym widoku pokazywałby starą kwotę.
export default async function Planned({ searchParams }: { searchParams: PageSearchParams }) {
  const { month, today, calendar } = await readCalendar(searchParams);
  const categoryById = new Map(calendar.categories.map((c) => [c.id, c]));
  const planned = plannedPayments(calendar.days, { month, today, categoryById });
  // Komunikat o błędzie jest w treści widoku, a miniony miesiąc nie ma już nic przed sobą.
  const sentence = calendar.error ? null : plannedSentence(planned, month, today);
  return sentence ?? findView("kalendarz")?.description;
}
