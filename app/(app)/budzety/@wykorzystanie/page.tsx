import { limitPlan, usedPercent } from "@/lib/limits";
import { loadLimits } from "@/lib/server/limits";
import { requireSession } from "@/lib/server/session";
import { warsawToday } from "@/lib/today";

// Dopisek w nagłówku. To osobny fragment widoku, a nie część układu: układ Next trzyma
// w pamięci przeglądarki, więc po dodaniu wpisu gdzie indziej pokazywałby stary procent.
export default async function LimitsUsed() {
  const { limits } = await loadLimits(await requireSession(), warsawToday());
  const { spending } = limitPlan(limits);
  // Komunikat o błędzie i zachęta do pierwszego limitu są w karcie.
  return spending ? ` · wykorzystano ${usedPercent(spending)}% limitów` : null;
}
