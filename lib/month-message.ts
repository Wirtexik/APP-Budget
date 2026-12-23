// Zdania z karty głównej Pulpitu (czysta logika). Liczby: lib/dashboard.ts.

import { plural } from "@/lib/budget";
import type { MonthOutlook } from "@/lib/dashboard";
import { money, wholeZloty } from "@/lib/money";

export interface MonthMessage {
  /** Nagłówek w trzech częściach; środkową wyróżnia krój pisma. */
  title: [before: string, accent: string, after: string];
  text: string;
}

// Poniżej złotówki dokładnie: „zabraknie 0 zł” nic by nie mówiło.
const zl = (grosze: number) =>
  grosze !== 0 && Math.abs(grosze) < 100 ? money(grosze) : `${wholeZloty(grosze)}\u00a0zł`;

/** „zostało 8 dni”, „został 1 dzień”, „ostatni dzień”. */
export function daysLeftLabel(days: number) {
  if (days === 0) return "ostatni dzień";
  return `${plural(days, "został", "zostały", "zostało")} ${days} ${days === 1 ? "dzień" : "dni"}`;
}

/** „zaplanowanych wpływach i płatnościach”; pusty tekst, gdy nic nie jest zaplanowane. */
function planned(incoming: number, outgoing: number) {
  const kinds = [incoming > 0 && "wpływach", outgoing > 0 && "płatnościach"].filter(Boolean);
  return kinds.length > 0 ? `zaplanowanych ${kinds.join(" i ")}` : "";
}

// Limit pomniejszają tylko płatności z jego kategorii, a karta pokazuje sumę wszystkich.
// Gdy te kwoty się różnią, zdanie mówi, o które płatności chodzi.
const isPart = ({ spending, outgoing }: MonthOutlook) =>
  spending !== null && spending.planned !== outgoing;

// Kwota wynika z limitów albo z przychodów, zależnie od tego, gdzie zostaje mniej. Zdanie
// mówi, z czego, bo obok stoi „zostało w limitach” i te liczby mogą się różnić.
function onTrackText(outlook: MonthOutlook) {
  const { incoming, outgoing, toSave, remaining, perDay, spending, byLimits } = outlook;
  const inLimits = planned(0, spending?.planned ?? 0);
  const after = byLimits
    ? inLimits && `${inLimits}${isPart(outlook) ? " z kategorii z limitem" : ""}`
    : [planned(incoming, outgoing), toSave > 0 && `odłożeniu ${zl(toSave)}`]
        .filter(Boolean)
        .join(" oraz ");
  const left = `zostaje${byLimits ? " w limitach" : ""} ${zl(remaining)}${
    spending && !byLimits ? ", mniej niż w limitach" : ""
  }`;
  if (!after) {
    return perDay
      ? `Do końca miesiąca ${left}, czyli około ${zl(perDay)} dziennie.`
      : `Na koniec miesiąca ${left}.`;
  }
  const daily = perDay ? `, czyli około ${zl(perDay)} dziennie do końca miesiąca` : "";
  return `Po ${after} ${left}${daily}.`;
}

function overLimitsMessage(
  month: string,
  { used, limit, planned }: NonNullable<MonthOutlook["spending"]>,
  part: boolean
): MonthMessage {
  if (used > limit) {
    const payments = `płatności${part ? " z tych kategorii" : ""} na ${zl(planned)}`;
    return {
      title: [`${month} jest`, "ponad", "limitem"],
      text: `Wydatki w kategoriach z limitem są o ${zl(used - limit)} większe niż limity.${
        planned > 0 ? ` Przed Tobą jeszcze ${payments}.` : ""
      }`,
    };
  }
  return {
    title: ["W limitach", "zabraknie", zl(used + planned - limit)],
    text: `Na dziś zostaje w nich ${zl(limit - used)}, a do końca miesiąca zaplanowane są płatności${
      part ? " z kategorii z limitem" : ""
    } na ${zl(planned)}.`,
  };
}

// Odłożone pieniądze nie są wydatkiem, ale z przychodów ich ubyło, a wypłata z celu je
// powiększa. Bez tego dopisku różnica nie zgadzałaby się z kaflami.
function overText({ left, outgoing, saved }: MonthOutlook) {
  const spent = saved > 0 ? "Wydatki i odłożone pieniądze są razem" : "Wydatki są";
  const income = saved < 0 ? "przychody i wypłaty z celów" : "przychody";
  const ahead = outgoing > 0 ? ` Przed Tobą jeszcze płatności na ${zl(outgoing)}.` : "";
  return `${spent} o ${zl(-left)} większe niż ${income}.${ahead}`;
}

function noIncomeText({ expenses, outgoing, saved }: MonthOutlook) {
  const known =
    expenses > 0
      ? `Wydatki w tym miesiącu: ${zl(expenses)}.`
      : outgoing > 0
        ? `Zaplanowane płatności: ${zl(outgoing)}.`
        : `Odłożone w tym miesiącu: ${zl(saved)}.`;
  return `${known} Gdy dodasz wypłatę, zobaczysz tu, ile z niej zostaje.`;
}

// `month` w mianowniku, wielką literą („Grudzień”) – wszystkie nazwy miesięcy
// są rodzaju męskiego, więc zdania pasują do każdej.
export function monthMessage(outlook: MonthOutlook, month: string): MonthMessage {
  const { state, left, balance, incoming, outgoing, toSave, spending } = outlook;
  // Ten stan istnieje tylko z limitami.
  if (state === "overLimits" && spending) return overLimitsMessage(month, spending, isPart(outlook));
  switch (state) {
    case "empty":
      return {
        title: [`${month} czeka na`, "pierwszy", "wpis"],
        text: "Dodaj wydatek albo przychód, a zobaczysz tu, ile zostaje do końca miesiąca.",
      };
    case "noIncome":
      return {
        title: [`${month} czeka na`, "pierwszy", "przychód"],
        text: noIncomeText(outlook),
      };
    case "short":
      return {
        title: ["Na płatności", "zabraknie", zl(-balance)],
        text: `Na dziś zostaje ${zl(left)}, a do końca miesiąca zaplanowane są płatności na ${zl(outgoing)}.`,
      };
    case "over":
      return {
        title: [`${month} jest`, "na minusie", ""],
        text: overText(outlook),
      };
    case "savingShort":
      return {
        title: ["Na odkładanie", "zabraknie", zl(toSave - balance)],
        text: `${
          incoming + outgoing > 0 ? `Po ${planned(incoming, outgoing)}` : "Do końca miesiąca"
        } zostaje ${zl(balance)}, a do odłożenia z planu jest jeszcze ${zl(toSave)}.`,
      };
    default:
      return { title: [`${month} idzie`, "zgodnie", "z planem"], text: onTrackText(outlook) };
  }
}
