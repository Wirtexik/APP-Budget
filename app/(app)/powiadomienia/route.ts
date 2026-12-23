import { loadInbox } from "@/lib/server/friend-transfers";
import { loadNotices } from "@/lib/server/notices";
import { readSession } from "@/lib/server/session";

// Powiadomienia i lista znajomych dla powłoki. Osobna trasa, a nie akcja: akcje
// przeglądarka wysyła po kolei, więc pobieranie czekałoby na trwający zapis.
export async function GET() {
  const session = await readSession();
  if (!session) return Response.json({ error: "Sesja wygasła." }, { status: 401 });

  const [{ error, ...inbox }, notices] = await Promise.all([loadInbox(session), loadNotices(session)]);
  if (error !== null) return Response.json({ error }, { status: 502 });
  // Bez informacji o limitach czy celach sprawy do decyzji i tak mają działać.
  return Response.json(
    { ...inbox, notices: notices.value ?? [] },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
