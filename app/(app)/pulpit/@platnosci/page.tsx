import { plural } from "@/lib/budget";
import { paymentsThisMonth } from "@/lib/dashboard";
import { loadPayments } from "@/lib/server/dashboard";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Dopisek w nagłówku Pulpitu. To osobny fragment widoku, a nie część układu:
// układ Next trzyma w pamięci przeglądarki, więc po dodaniu wpisu w innym
// widoku pokazywałby starą liczbę.
export default async function PaymentsLeft() {
  const session = await requireSession();
  const today = warsawToday();
  const { error, payments } = await loadPayments(session, today);
  // Komunikat o błędzie i „Spróbuj ponownie” są w karcie tygodnia.
  if (error) return null;

  const count = paymentsThisMonth(payments, today).length;
  return count > 0
    ? ` · ${count} ${plural(count, "płatność", "płatności", "płatności")} do końca miesiąca`
    : " · bez płatności do końca miesiąca";
}
