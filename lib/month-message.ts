// Zdania z karty głównej Pulpitu (czysta logika). Liczby: lib/dashboard.ts.

import { plural } from "@/lib/budget";
import type { MonthOutlook } from "@/lib/dashboard";
import { wholeZloty } from "@/lib/money";

export interface MonthMessage {
  /** Nagłówek w trzech częściach; środkową wyróżnia krój pisma. */
  title: [before: string, accent: string, after: string];
  text: string;
}

const zl = (grosze: number) => `${wholeZloty(grosze)}\u00a0zł`;

/** „zostało 8 dni”, „został 1 dzień”, „ostatni dzień”. */
export function daysLeftLabel(days: number) {
  if (days === 0) return "ostatni dzień";
  return `${plural(days, "został", "zostały", "zostało")} ${days} ${days === 1 ? "dzień" : "dni"}`;
}

function onTrackText({ incoming, outgoing, remaining, perDay }: MonthOutlook) {
  const planned = [incoming > 0 && "wpływach", outgoing > 0 && "płatnościach"].filter(Boolean);
  const amount = zl(remaining);
  if (planned.length === 0) {
    return perDay
      ? `Do końca miesiąca zostaje ${amount}, czyli około ${zl(perDay)} dziennie.`
      : `Na koniec miesiąca zostaje ${amount}.`;
  }
  const daily = perDay ? `, czyli około ${zl(perDay)} dziennie do końca miesiąca` : "";
  return `Po zaplanowanych ${planned.join(" i ")} zostaje ${amount}${daily}.`;
}

// `month` w mianowniku, wielką literą („Grudzień”) – wszystkie nazwy miesięcy
// są rodzaju męskiego, więc zdania pasują do każdej.
export function monthMessage(outlook: MonthOutlook, month: string): MonthMessage {
  const { state, left, remaining, outgoing, expenses } = outlook;
  switch (state) {
    case "empty":
      return {
        title: [`${month} czeka na`, "pierwszy", "wpis"],
        text: "Dodaj wydatek albo przychód, a zobaczysz tu, ile zostaje do końca miesiąca.",
      };
    case "noIncome":
      return {
        title: [`${month} czeka na`, "pierwszy", "przychód"],
        text: `${
          expenses > 0
            ? `Wydatki w tym miesiącu: ${zl(expenses)}.`
            : `Zaplanowane płatności: ${zl(outgoing)}.`
        } Gdy dodasz wypłatę, zobaczysz tu, ile z niej zostaje.`,
      };
    case "short":
      return {
        title: ["Na płatności", "zabraknie", zl(-remaining)],
        text: `Na dziś zostaje ${zl(left)}, a do końca miesiąca zaplanowane są płatności na ${zl(outgoing)}.`,
      };
    case "over":
      return {
        title: [`${month} jest`, "na minusie", ""],
        text: `Wydatki są o ${zl(-left)} większe niż przychody.${
          outgoing > 0 ? ` Przed Tobą jeszcze płatności na ${zl(outgoing)}.` : ""
        }`,
      };
    case "onTrack":
      return { title: [`${month} idzie`, "zgodnie", "z planem"], text: onTrackText(outlook) };
  }
}
