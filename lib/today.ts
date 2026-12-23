// „Dziś” i godziny zawsze w polskiej strefie – jak `budget_today()` w bazie.
// Serwer działa zwykle w UTC, więc bez tego po północy pokazywałby wczorajszy
// dzień, a przeglądarka inny tekst niż serwer.
const ZONE = "Europe/Warsaw";

// Format szwedzki to dokładnie `RRRR-MM-DD`.
const DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONE });
const TIME = new Intl.DateTimeFormat("pl-PL", {
  timeZone: ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

const HOUR = new Intl.DateTimeFormat("pl-PL", {
  timeZone: ZONE,
  hour: "numeric",
  hourCycle: "h23",
});

export const warsawDay = (moment: Date) => DAY.format(moment);

export const warsawToday = () => warsawDay(new Date());

/** „18:40” w polskiej strefie. */
export const warsawTime = (moment: Date) => TIME.format(moment);

/** „Dzień dobry” od 5 do 18, poza tym „Dobry wieczór”. */
export function greeting(moment = new Date()) {
  const hour = Number(HOUR.format(moment));
  return hour >= 5 && hour < 18 ? "Dzień dobry" : "Dobry wieczór";
}

// Kiedy zapisano wpis: godzina, gdy zapisano go tego samego dnia, którego
// dotyczy; w przeciwnym razie data zapisu (dopisany później albo z góry).
export function savedLabel(createdAt: string, date: string) {
  const moment = new Date(createdAt);
  if (Number.isNaN(moment.getTime())) return "";
  const saved = warsawDay(moment);
  if (saved === date.slice(0, 10)) return `godz. ${TIME.format(moment)}`;
  const [y, m, d] = saved.split("-");
  return `dopisano ${d}.${m}.${y}`;
}
