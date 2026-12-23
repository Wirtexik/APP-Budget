import type { NextRequest } from "next/server";

import { isId } from "@/lib/entry-input";
import { loadRefundOffer } from "@/lib/server/refund-offer";
import { readSession } from "@/lib/server/session";

// Moje wydatki, których może dotyczyć przyjmowany zwrot: `przelew` – jego id,
// `q` – szukany tekst.
export async function GET(request: NextRequest) {
  const session = await readSession();
  if (!session) return Response.json({ error: "Sesja wygasła." }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const id = params.get("przelew");
  if (!isId(id)) return Response.json({ error: "Niepoprawny przelew." }, { status: 400 });

  const offer = await loadRefundOffer(session, id, params.get("q") ?? "");
  return Response.json(offer, {
    status: offer.error ? 502 : 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}
