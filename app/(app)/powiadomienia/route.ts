import { loadInbox } from "@/lib/server/friend-transfers";
import { readSession } from "@/lib/server/session";

// Powiadomienia i lista znajomych dla powłoki. Osobna trasa, a nie akcja: akcje
// przeglądarka wysyła po kolei, więc pobieranie czekałoby na trwający zapis.
export async function GET() {
  const session = await readSession();
  if (!session) return Response.json({ error: "Sesja wygasła." }, { status: 401 });

  const { error, ...inbox } = await loadInbox(session);
  return error !== null
    ? Response.json({ error }, { status: 502 })
    : Response.json(inbox, { headers: { "Cache-Control": "private, no-store" } });
}
