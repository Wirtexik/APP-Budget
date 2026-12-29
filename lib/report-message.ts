// Zdania raportu w Analityce (czysta logika). Liczby: lib/analytics.ts.

import { weekLabel, type CategoryTrend, type WeekBar, type YearMonth } from "@/lib/analytics";
import type { Category } from "@/lib/budget";
import { monthOf, shiftMonth } from "@/lib/calendar";
import { DEFAULT_CATEGORIES, sameCategory } from "@/lib/categories";
import {
  changePercent,
  comparisonDay,
  monthEnd,
  monthGenitive,
  monthName,
  type CategoryTotal,
  type Flow,
  type MonthFlow,
} from "@/lib/dashboard";
import { wholeMoney as zl } from "@/lib/money";
import type { MonthMessage } from "@/lib/month-message";

export interface ReportMessage extends MonthMessage {
  /** Napis nad nagłówkiem: „Raport grudnia, do dziś”. */
  label: string;
}

interface Totals extends Flow {
  /** Odłożone na cele; ujemne, gdy więcej z nich wróciło. */
  saved: number;
}

const IN_MONTH = [
  "w styczniu",
  "w lutym",
  "w marcu",
  "w kwietniu",
  "w maju",
  "w czerwcu",
  "w lipcu",
  "w sierpniu",
  "we wrześniu",
  "w październiku",
  "w listopadzie",
  "w grudniu",
];

/** „w listopadzie”. */
const inMonth = (month: string) => IN_MONTH[Number(month.slice(5, 7)) - 1];
/** „listopada”. */
const ofMonth = (month: string) => monthGenitive(`${month.slice(0, 7)}-01`);
/** „listopad”. */
const month = (key: string) => monthName(key).toLowerCase();

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sentences = (...parts: (string | false | null)[]) => parts.filter(Boolean).join(" ");

/** Z domyślnych nazw tylko ta zmienia się w zdaniu „poszło na…”. */
const ACCUSATIVE: Record<string, string> = { Rozrywka: "Rozrywkę" };

/** „na Rachunki”; własnych nazw nie umiemy odmienić, więc „na kategorię Siłownia”. */
export function onCategory(category: Category) {
  const preset = DEFAULT_CATEGORIES.find((c) => sameCategory(c, category));
  return preset
    ? `na ${ACCUSATIVE[preset.name] ?? preset.name}`
    : `na kategorię ${category.name.trim()}`;
}

/** „1 640 zł, czyli 40% wydatków”. */
const shareOf = (part: number, whole: number) =>
  `${zl(part)}, czyli ${Math.round((part / whole) * 100)}% wydatków`;

/** Najwięcej, i na co; gdy jest jedna kategoria, procent nic nie mówi. */
const biggestSentence = ([first, second]: CategoryTotal[], expenses: number) =>
  second && second.total > 0
    ? `Najwięcej poszło ${onCategory(first.category)}: ${shareOf(first.total, expenses)}.`
    : `Wszystko poszło ${onCategory(first.category)}.`;

export interface MonthFacts extends Totals {
  /** `RRRR-MM`. */
  month: string;
  today: string;
  /** Od największej. */
  categories: CategoryTrend[];
  /** Wydatki do tego samego dnia poprzedniego miesiąca; null, gdy nie ma z czym porównać. */
  before: number | null;
  /** Od którego miesiąca pojawi się porównanie; null, gdy już jest albo go nie będzie. */
  waitsFor: string | null;
}

/** O mniejszym wzroście nie ma co mówić. */
const MIN_GROWTH = 20_00;

/** Ta kategoria, na którą wydano najwięcej ponad poprzedni miesiąc. */
function growthSentence(categories: CategoryTrend[]) {
  const growth = ({ total, before }: CategoryTrend) => total - before;
  const [first] = [...categories].sort((a, b) => growth(b) - growth(a));
  // Kwotę nowej kategorii, która jest też największa, podaje już poprzednie zdanie.
  const known = first === categories[0] && first.before === 0;
  return categories.length > 1 && !known && growth(first) >= MIN_GROWTH
    ? `Największy wzrost: ${first.category.name.trim()}, o ${zl(growth(first))}.`
    : null;
}

function comparedTitle(facts: MonthFacts, before: number, past: boolean): MonthMessage["title"] {
  const { expenses } = facts;
  const start = `${monthName(facts.month)} ${past ? "był" : "jest"}`;
  const previous = month(shiftMonth(facts.month, -1));
  const change = changePercent(expenses, before) ?? 0;
  if (change === 0) return [start, "tak samo drogi", `jak ${previous}`];
  // „o 1250%” nikomu nic nie mówi.
  const size =
    expenses >= 3 * before ? `ponad ${Math.floor(expenses / before)} razy` : `o ${Math.abs(change)}%`;
  return [start, `${size} ${change > 0 ? "droższy" : "tańszy"}`, `niż ${previous}`];
}

export function monthReport(facts: MonthFacts): ReportMessage {
  const { income, expenses, saved, today, categories, before, waitsFor } = facts;
  const current = monthOf(today);
  const past = facts.month < current;
  const name = monthName(facts.month);
  const year = facts.month.slice(0, 4);
  const label = `Raport ${ofMonth(facts.month)}${
    year === today.slice(0, 4) ? "" : ` ${year}`
  }${past ? "" : ", do dziś"}`;

  if (expenses === 0) {
    if (income === 0 && saved === 0) {
      return past
        ? { label, title: [name, "bez wpisów", ""], text: "Z tego miesiąca nie ma tu żadnych wpisów." }
        : {
            label,
            title: [`${name} czeka na`, "pierwszy", "wpis"],
            text: "Dodaj wydatek albo przychód, a zobaczysz tu, na co idą pieniądze.",
          };
    }
    return {
      label,
      title: [past ? name : `${name} na razie`, "bez wydatków", ""],
      text: past
        ? "W tym miesiącu nie ma żadnego wydatku."
        : "Po pierwszym wydatku zobaczysz tu, na co idą pieniądze.",
    };
  }

  if (before !== null && before > 0) {
    const until = past ? monthEnd(`${facts.month}-01`) : today;
    const compared = comparisonDay(until);
    const spent =
      until === monthEnd(until)
        ? `Wydane ${zl(expenses)}, a ${inMonth(compared)} ${zl(before)}.`
        : `Wydane ${zl(expenses)}, a do ${Number(compared.slice(8))}. dnia ${ofMonth(compared)} było ${zl(before)}.`;
    return {
      label,
      title: comparedTitle(facts, before, past),
      text: sentences(spent, biggestSentence(categories, expenses), growthSentence(categories)),
    };
  }

  const [first, second] = categories;
  return {
    label,
    title: ["Najwięcej poszło", onCategory(first.category), ""],
    text: sentences(
      second && second.total > 0
        ? `To ${zl(first.total)} z ${zl(expenses)}, czyli ${Math.round((first.total / expenses) * 100)}% wydatków. Na drugim miejscu: ${second.category.name.trim()}, ${zl(second.total)}.`
        : `To wszystkie wydatki tego miesiąca, razem ${zl(expenses)}.`,
      waitsFor && `Od ${ofMonth(waitsFor)} raport porówna też miesiąc z poprzednim.`
    ),
  };
}

export interface YearFacts extends Totals {
  /** `RRRR`. */
  year: string;
  today: string;
  /** Od największej. */
  categories: CategoryTotal[];
  months: YearMonth[];
  /** Zamknięte miesiące zapisane w całości (`fullMonths`). */
  full: MonthFlow[];
  /** Miesiąc, w którym pojawi się średnia; null, gdy nie wiadomo. */
  averageFrom: string | null;
}

/** Średnia z jednego miesiąca to ten miesiąc. */
export const AVERAGE_MONTHS = 2;

function averageReport({ year, today, expenses, categories, months, full }: YearFacts): MonthMessage {
  const average = full.reduce((sum, flow) => sum + flow.expenses, 0) / full.length;
  const ranked = [...full].sort((a, b) => b.expenses - a.expenses);
  const [top, low] = [ranked[0], ranked[ranked.length - 1]];
  const first = months.find(({ known }) => known)?.month ?? `${year}-01`;
  const whole = year < today.slice(0, 4) && first.endsWith("-01");
  return {
    title: ["Średnio", zl(average), "miesięcznie"],
    text: sentences(
      `${whole ? "W całym roku" : `Od ${ofMonth(first)}`} wydane ${zl(expenses)}, najwięcej ${onCategory(categories[0].category)}: ${zl(categories[0].total)}.`,
      `Najdroższy był ${month(top.month)} (${zl(top.expenses)}), a najtańszy ${month(low.month)} (${zl(low.expenses)}).`
    ),
  };
}

export function yearReport(facts: YearFacts): ReportMessage {
  const { year, today, income, expenses, saved, categories, months, full, averageFrom } = facts;
  const past = year < today.slice(0, 4);
  const label = `Raport roku ${year}${past ? "" : ", do dziś"}`;
  if (expenses === 0) {
    const nothing = income === 0 && saved === 0;
    if (past) {
      return {
        label,
        title: [`Rok ${year}`, nothing ? "bez wpisów" : "bez wydatków", ""],
        text: `Z tego roku nie ma tu żadnych ${nothing ? "wpisów" : "wydatków"}.`,
      };
    }
    return {
      label,
      title: [`Rok ${year} czeka na`, "pierwszy", nothing ? "wpis" : "wydatek"],
      text: "Z każdym miesiącem przybędzie tu słupków i porównań.",
    };
  }
  if (full.length >= AVERAGE_MONTHS) return { label, ...averageReport(facts) };

  const first = months.find(({ known }) => known)?.month ?? `${year}-01`;
  const since = `od ${ofMonth(first)}`;
  const waits =
    !past && averageFrom !== null && averageFrom.startsWith(year)
      ? `${capital(inMonth(averageFrom))} zobaczysz tu średnią i najdroższy miesiąc.`
      : null;
  // Kto zaczął w listopadzie, dla tego rok 2026 się nie zaczyna.
  if (!past && first.endsWith("-01")) {
    return {
      label,
      title: ["Rok dopiero", "się zaczyna", ""],
      text: sentences(
        `${capital(since)} wydane ${zl(expenses)}, najwięcej ${onCategory(categories[0].category)}.`,
        waits
      ),
    };
  }
  return {
    label,
    title: ["Wydane", zl(expenses), past ? `w ${year} roku` : since],
    text: sentences(biggestSentence(categories, expenses), waits),
  };
}

export interface ReportFigure {
  label: string;
  /** Zawsze dodatnia; znak mówi podpis. */
  value: number;
}

/** Liczby pod zdaniem: przychody minus wydatki i odłożone daje to, co zostało. */
export function reportFigures({ income, expenses, saved }: Totals): ReportFigure[] {
  const left = income - expenses - saved;
  const figures: ReportFigure[] = [
    { label: "przychody", value: income },
    { label: "wydatki", value: expenses },
  ];
  if (saved !== 0) {
    figures.push({ label: saved > 0 ? "odłożone" : "wróciło z celów", value: Math.abs(saved) });
  }
  if (income > 0) {
    figures.push({ label: left >= 0 ? "zostało" : "ponad przychody", value: Math.abs(left) });
  }
  return figures;
}

/**
 * „Najwięcej w dniach 1–7: 1 790 zł, w tym Czynsz 1 200 zł.” `largest` to największy wydatek
 * z tych dni, a `waitsFor` znaczy to samo co w `MonthFacts`.
 */
export function weeksSentence(
  bar: WeekBar,
  largest: { title: string; amount: number },
  waitsFor: string | null
): string {
  const days = bar.first === bar.last ? `dniu ${bar.first}` : `dniach ${weekLabel(bar)}`;
  return sentences(
    largest.amount === bar.total
      ? `Najwięcej w ${days}: ${largest.title}, ${zl(bar.total)}.`
      : `Najwięcej w ${days}: ${zl(bar.total)}, w tym ${largest.title} ${zl(largest.amount)}.`,
    waitsFor && `Od ${ofMonth(waitsFor)} obok stanie poprzedni miesiąc.`
  );
}
