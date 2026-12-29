import { loadDictionary } from "@/lib/server/entries";
import { readSession } from "@/lib/server/session";

// Kategorie i pamięć opisów dla okna wpisu i Ctrl K, pobierane po otwarciu aplikacji.
export async function GET() {
  const session = await readSession();
  if (!session) return Response.json({ error: "Sesja wygasła." }, { status: 401 });

  const { error, value } = await loadDictionary(session);
  return error !== null
    ? Response.json({ error }, { status: 502 })
    : Response.json(value, { headers: { "Cache-Control": "private, no-store" } });
}
