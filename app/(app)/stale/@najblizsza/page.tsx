import { upcomingPayments } from "@/lib/dashboard";
import { shortMoney } from "@/lib/money";
import { termLabel } from "@/lib/recurring-plan";
import { loadCategories } from "@/lib/server/categories";
import { loadRules } from "@/lib/server/recurring";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Dopisek w nagłówku. To osobny fragment widoku, a nie część układu: układ Next trzyma
// w pamięci przeglądarki, więc po zmianie w innym widoku pokazywałby stary termin.
export default async function NextPayment() {
  const session = await requireSession();
  const today = warsawToday();
  const [{ occurrences }, { categories }] = await Promise.all([
    loadRules(session, today),
    loadCategories(session),
  ]);
  const next = upcomingPayments(
    occurrences,
    [],
    new Map(categories.map((c) => [c.id, c])),
    today
  ).find(({ amount }) => amount < 0);
  // Komunikat o błędzie i zachęta do pierwszej płatności są w kartach.
  return next
    ? ` · najbliższa płatność ${termLabel(next.date, today)}: ${next.title}, ${shortMoney(-next.amount)}`
    : null;
}
