// Znajomi (czysta logika). Listę i zaproszenia prowadzi baza (migracja
// 20261223180000_friends_refunds.sql), woła ją lib/server/friends.ts.

import type { Id } from "@/lib/budget";

/**
 * `zaproszony` – czekam na odpowiedź; `zaprasza` – ktoś czeka na moją; `dawny` –
 * usunięty, ale zostaje w historii przelewów.
 */
export type FriendState = "znajomy" | "zaproszony" | "zaprasza" | "dawny";

export interface Friend {
  id: Id;
  /** Nazwa z profilu: dziś login, a po włączeniu rejestracji ta podana przy zakładaniu konta. */
  name: string;
  state: FriendState;
}

/** To, co mam do podania znajomemu. */
export interface FriendProfile {
  name: string;
  code: string;
}

export const CODE_LENGTH = 8;

/** Kod z pola: „k7qf 2mxd” → „K7QF2MXD”. */
export const cleanCode = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CODE_LENGTH);

/** Czytelnie, po cztery znaki: „K7QF-2MXD”. */
export const formatCode = (code: string) =>
  code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;

export const friendsOnly = (friends: Friend[]) =>
  friends.filter(({ state }) => state === "znajomy");

/** Odpowiedź funkcji `invite_friend`. */
export type InviteResult = "zaproszony" | "znajomy" | "juz" | "ja" | "brak" | "limit";

/** Błąd do formularza albo komunikat po zaproszeniu. */
export function inviteReply(result: InviteResult): { error: string | null; message: string } {
  const problem = (error: string) => ({ error, message: "" });
  switch (result) {
    case "brak":
      return problem("Nie ma takiego kodu. Sprawdź go albo poproś znajomego o nowy.");
    case "limit":
      return problem("Za dużo nietrafionych kodów. Spróbuj ponownie za godzinę.");
    case "ja":
      return problem("To Twój własny kod. Wpisz kod znajomego.");
    case "juz":
      return problem("Ta osoba jest już na Twojej liście.");
    case "znajomy":
      return { error: null, message: "Ta osoba też Cię zaprasza, więc od razu jesteście znajomymi" };
    case "zaproszony":
      return { error: null, message: "Wysłano zaproszenie" };
  }
}
