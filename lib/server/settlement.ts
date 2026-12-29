import "server-only";

import type { BalanceCorrection } from "@/lib/balance-question";
import { fromGrosze, toGrosze } from "@/lib/budget";
import type { ServerSession } from "@/lib/server/session";

async function shiftOpening(
  { supabase, user }: ServerSession,
  { account, amount }: BalanceCorrection
): Promise<boolean> {
  const { data } = await supabase
    .from("accounts")
    .select("opening_balance")
    .eq("id", account.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) return false;

  const opening = data.opening_balance as number;
  const saved = await supabase
    .from("accounts")
    .update({ opening_balance: fromGrosze(toGrosze(opening) + amount) })
    .eq("id", account.id)
    .eq("user_id", user.id)
    // Nie nadpisujemy salda, które ktoś w tej samej chwili wyrównał w innej karcie.
    .eq("opening_balance", opening)
    .select("id");
  return (saved.data?.length ?? 0) > 0;
}

/**
 * Tylko konta z saldem sprzed ukrytej chwili (`opening_at` = null), do pierwszego
 * wyrównania. Saldo już uwzględniało zapisany ruch: przesuwa saldo początkowe, żeby
 * dzisiejsze zostało takie, jak wskazał użytkownik. Zwraca ostrzeżenie, gdy się nie
 * udało; sam wpis jest już wtedy zapisany.
 */
export async function correctBalances(
  session: ServerSession,
  corrections: BalanceCorrection[]
): Promise<string | null> {
  const results = await Promise.all(corrections.map((item) => shiftOpening(session, item)));
  const failed = corrections.filter((_, i) => !results[i]).map(({ account }) => account.name);
  return failed.length > 0
    ? `Nie udało się poprawić salda (${failed.join(", ")}). Wyrównaj je w widoku Konta.`
    : null;
}
