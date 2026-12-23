// „kawa 14,50 wczoraj” → gotowy wpis (czysta logika, Ctrl K). Tekst rozkładamy
// na wyrazy: z nich wyjmujemy datę, kwotę i konto, a reszta to opis.

import { visibleAccounts, type Account } from "@/lib/accounts";
import {
  dateKey,
  parseAmount,
  parseDateKey,
  shiftDay,
  toGrosze,
  type CategoryType,
  type Id,
} from "@/lib/budget";
import { guessCategory, type EntryDictionary } from "@/lib/entry-memory";
import { normalizeText } from "@/lib/filters";

export interface QuickEntry {
  /** W groszach. */
  amount: number;
  date: string;
  description: string;
  type: CategoryType;
  /** null, gdy nie da się zgadnąć – kategorię wybiera użytkownik. */
  categoryValue: string | null;
  /** Konto nazwane w tekście; null = główne. */
  accountId: Id | null;
}

const DAY_WORDS: Record<string, number> = {
  dzis: 0,
  dzisiaj: 0,
  wczoraj: -1,
  przedwczoraj: -2,
  jutro: 1,
};

// Mianownik i biernik („w środę”); indeks = `Date.getDay()`.
const WEEKDAYS = [
  ["niedziela", "niedziele"],
  ["poniedzialek"],
  ["wtorek"],
  ["sroda", "srode"],
  ["czwartek"],
  ["piatek"],
  ["sobota", "sobote"],
];

const MONTHS = [
  "stycznia",
  "lutego",
  "marca",
  "kwietnia",
  "maja",
  "czerwca",
  "lipca",
  "sierpnia",
  "wrzesnia",
  "pazdziernika",
  "listopada",
  "grudnia",
];

const CURRENCY = /^(zl|zlotych|zlote|pln)$/;
const AMOUNT = /^([+\-−]?)(\d+(?:[.,]\d{1,2})?)(zl|pln)?$/;


function calendarDay(year: number, month: number, day: number) {
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? dateKey(date) : null;
}

// Data bez roku: ten rok, w którym wypada najbliżej dziś. W styczniu „30.12”
// to więc grudzień poprzedniego roku.
function nearestDay(today: string, month: number, day: number) {
  const now = parseDateKey(today).getTime();
  const year = parseDateKey(today).getFullYear();
  return [year - 1, year, year + 1]
    .map((y) => calendarDay(y, month, day))
    .filter((key): key is string => key !== null)
    .sort((a, b) => Math.abs(parseDateKey(a).getTime() - now) - Math.abs(parseDateKey(b).getTime() - now))[0];
}

interface Found {
  date: string;
  /** Które wyrazy zajmuje data. */
  from: number;
  count: number;
}

function findDate(tokens: string[], today: string): Found | null {
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token in DAY_WORDS) return { date: shiftDay(today, DAY_WORDS[token]), from: i, count: 1 };

    const weekday = WEEKDAYS.findIndex((forms) => forms.includes(token));
    if (weekday !== -1) {
      // Ostatni taki dzień przed dzisiejszym („w środę” powiedziane w środę = tydzień temu).
      const back = (parseDateKey(today).getDay() - weekday + 7) % 7 || 7;
      const preposition = i > 0 && /^we?$/.test(tokens[i - 1]);
      return {
        date: shiftDay(today, -back),
        from: preposition ? i - 1 : i,
        count: preposition ? 2 : 1,
      };
    }

    const month = MONTHS.indexOf(tokens[i + 1] ?? "") + 1;
    if (month > 0 && /^\d{1,2}$/.test(token)) {
      const date = nearestDay(today, month, Number(token));
      if (date) return { date, from: i, count: 2 };
    }

    const numeric = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(token);
    if (numeric) {
      const [day, m] = [Number(numeric[1]), Number(numeric[2])];
      const date =
        m < 1 || m > 12
          ? null
          : numeric[3]
            ? calendarDay(Number(numeric[3]), m, day)
            : nearestDay(today, m, day);
      // „12.10” bez innej liczby to kwota, a nie 12 października.
      const otherAmount = tokens.some((t, j) => j !== i && AMOUNT.test(t));
      if (date && (numeric[3] || otherAmount)) return { date, from: i, count: 1 };
    }
  }
  return null;
}

interface FoundAmount {
  amount: number;
  plus: boolean;
  from: number;
  count: number;
}

// Kwota: najpierw liczba przy „zł”, potem z groszami, na końcu ostatnia w tekście
// („bilet 20 minut 4,40” to 4,40 zł).
function findAmount(tokens: string[]): FoundAmount | null {
  let best: (FoundAmount & { rank: number }) | null = null;
  for (let i = 0; i < tokens.length; i++) {
    let text = tokens[i];
    let count = 1;
    // „1 200” i „1 200,50”: tysiące oddzielone spacją.
    while (/^[+\-−]?\d{1,3}(\s\d{3})*$/.test(text) && /^\d{3}([.,]\d{1,2})?(zl|pln)?$/.test(tokens[i + count] ?? "")) {
      text = `${text} ${tokens[i + count]}`;
      count++;
    }
    const match = AMOUNT.exec(text.replace(/\s/g, ""));
    if (!match) continue;
    const value = parseAmount(match[2]);
    if (value === null) continue;

    const separateCurrency = CURRENCY.test(tokens[i + count] ?? "");
    const rank = match[3] || separateCurrency ? 2 : /[.,]/.test(match[2]) ? 1 : 0;
    if (!best || rank >= best.rank) {
      best = {
        amount: toGrosze(value),
        plus: match[1] === "+",
        from: i,
        count: count + (separateCurrency ? 1 : 0),
        rank,
      };
    }
    i += count - 1;
  }
  return best;
}

// Nazwy kont odmieniamy: „gotówką”, „z revoluta”, „w gotówce”. Krótkie nazwy
// i inne końcówki muszą się zgadzać co do litery, inaczej „kartka” byłaby „Kartą”.
const ENDING = /^(a|e|i|o|u|y|em|iem|ie|ej|ego|emu|ym|im|owi)?$/;

function sameWord(token: string, word: string) {
  if (token === word) return true;
  if (word.length < 5) return false;
  const stem = word.replace(/[aeiouy]$/, "");
  return [stem, stem.replace(/[kt]$/, "c")].some(
    (form) => token.startsWith(form) && ENDING.test(token.slice(form.length))
  );
}

interface FoundAccount {
  id: Id;
  from: number;
  count: number;
}

/** Konto nazwane w tekście, razem z przyimkiem przed nim; najdłuższa nazwa wygrywa. */
function findNamedAccount(tokens: string[], accounts: Account[]): FoundAccount | null {
  const plain = tokens.map((token) => token.replace(/[^\p{L}\p{N}]/gu, ""));
  let best: (FoundAccount & { words: number }) | null = null;
  for (const { id, name } of accounts) {
    const words = normalizeText(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (words.length <= (best?.words ?? 0)) continue;
    const at = plain.findIndex((_, i) => words.every((word, j) => sameWord(plain[i + j] ?? "", word)));
    if (at === -1) continue;
    const preposition = at > 0 && /^(z|ze|w|na|do|przez)$/.test(plain[at - 1]);
    best = {
      id,
      from: preposition ? at - 1 : at,
      count: words.length + (preposition ? 1 : 0),
      words: words.length,
    };
  }
  return best;
}

/** null, gdy w tekście nie ma kwoty. */
export function parseQuickEntry(
  text: string,
  today: string,
  dictionary: EntryDictionary
): QuickEntry | null {
  let original = text.trim().split(/\s+/).filter(Boolean);
  const take = (from: number, count: number) => {
    original = original.filter((_, i) => i < from || i >= from + count);
  };

  const date = findDate(original.map(normalizeText), today);
  if (date) take(date.from, date.count);
  const found = findAmount(original.map(normalizeText));
  if (!found) return null;
  take(found.from, found.count);

  // Znany opis z nazwą konta w środku („Doładowanie Revolut”) zostaje w całości.
  const whole = normalizeText(original.join(" "));
  const account = dictionary.memory.some((entry) => normalizeText(entry.text) === whole)
    ? null
    : findNamedAccount(original.map(normalizeText), visibleAccounts(dictionary.accounts));
  if (account) take(account.from, account.count);

  const rest = original.join(" ");
  const description = rest.charAt(0).toUpperCase() + rest.slice(1);
  const guess = guessCategory(rest, dictionary);
  const type = found.plus ? "przychod" : (guess?.type ?? "wydatek");
  return {
    amount: found.amount,
    date: date?.date ?? today,
    description,
    type,
    // „+50 kawa”: znak plus wygrywa z kategorią wydatku.
    categoryValue: guess?.type === type ? guess.value : null,
    accountId: account?.id ?? null,
  };
}
