// Kwoty w wersji 2.0, zawsze w groszach (liczbach całkowitych).

// `useGrouping: "always"` – domyślnie polski format nie oddziela tysięcy
// w liczbach czterocyfrowych („7400”), a obok „24 318” wyglądałoby to na błąd.
const FORMAT = new Intl.NumberFormat("pl-PL", {
  style: "currency",
  currency: "PLN",
  useGrouping: "always",
});

// Formaty przeglądarki dają zwykły łącznik; w interfejsie minus jest wszędzie ten sam.
const withMinus = (text: string) => text.replace("-", "−");

/** „1 234,50 zł”, „−20,00 zł”. */
export const money = (grosze: number) => withMinus(FORMAT.format(grosze / 100));

const WHOLE = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0, useGrouping: "always" });

/** Pełne złote bez waluty: „7 400”. Do dużych liczb, przy których grosze tylko przeszkadzają. */
export const wholeZloty = (grosze: number) => withMinus(WHOLE.format(Math.round(grosze / 100)));

/** Pełne złote z walutą, do zdań: „7 400 zł”; poniżej złotówki dokładnie, bo „0 zł” nic by nie mówiło. */
export const wholeMoney = (grosze: number) =>
  grosze !== 0 && Math.abs(grosze) < 100 ? money(grosze) : `${wholeZloty(grosze)}\u00a0zł`;

/** Pełne złote ze znakiem, bez waluty: „+4 104”, „−320”; zero bez znaku. */
export const signedZloty = (grosze: number) =>
  `${grosze >= 50 ? "+" : grosze <= -50 ? "−" : ""}${wholeZloty(Math.abs(grosze))}`;

/** Bez waluty, do najciaśniejszych miejsc: „187”, a poniżej złotówki „0,30”. */
export const tightMoney = (grosze: number) =>
  grosze !== 0 && Math.abs(grosze) < 100 ? money(grosze).replace(/\szł$/, "") : wholeZloty(grosze);

/**
 * Saldo na miarę kratki kalendarza w telefonie: „743”, „27,4k”, „124k”. Końcówkę ucinamy,
 * a nie zaokrąglamy, żeby skrót nie pokazywał więcej, niż jest.
 */
export function thousands(grosze: number) {
  const zloty = Math.floor(Math.abs(grosze) / 100);
  if (zloty < 1000) return tightMoney(zloty > 0 ? Math.sign(grosze) * zloty * 100 : grosze);
  const short = zloty < 100_000 ? (Math.floor(zloty / 100) / 10).toFixed(1) : `${Math.floor(zloty / 1000)}`;
  return `${grosze < 0 ? "−" : ""}${short.replace(".", ",")}k`;
}

/** Ze znakiem: „+800,00 zł”, „−45,00 zł”; zero bez znaku. */
export const signedMoney = (grosze: number) =>
  `${grosze > 0 ? "+" : grosze < 0 ? "−" : ""}${money(Math.abs(grosze))}`;

const withoutZeros = (text: string) => text.replace(",00", "");

/** Pełne złote bez groszy, a inne kwoty dokładnie: „79 zł”, „79,50 zł”. Do ciasnych miejsc. */
export const shortMoney = (grosze: number) => withoutZeros(money(grosze));

/** „368 z 350 zł”. */
export const partOf = (part: number, whole: number) =>
  `${shortMoney(part).replace(/\szł$/, "")} z ${shortMoney(whole)}`;

/** Jak `shortMoney`, ze znakiem: „−79 zł”, „−79,50 zł”. */
export const shortSignedMoney = (grosze: number) => withoutZeros(signedMoney(grosze));
