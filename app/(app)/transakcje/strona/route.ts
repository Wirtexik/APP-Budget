import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

import { historyQueryFromParams } from "@/lib/history-query";
import { loadHistory } from "@/lib/server/history";
import { readSession } from "@/lib/server/session";
import { MERGE_COOKIE, isMerging } from "@/lib/ui-cookies";

// Kolejna strona Transakcji („Pokaż starsze”): te same parametry co w adresie
// widoku oraz `kursor` z poprzedniej strony.
export async function GET(request: NextRequest) {
  const session = await readSession();
  if (!session) return Response.json({ error: "Sesja wygasła." }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const store = await cookies();
  const page = await loadHistory(session, historyQueryFromParams(params), {
    merge: isMerging(store.get(MERGE_COOKIE)?.value),
    cursor: params.get("kursor"),
  });
  return Response.json(page, {
    status: page.error ? 502 : 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}
