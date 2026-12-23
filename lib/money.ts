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

/** Ze znakiem: „+800,00 zł”, „−45,00 zł”; zero bez znaku. */
export const signedMoney = (grosze: number) =>
  `${grosze > 0 ? "+" : grosze < 0 ? "−" : ""}${money(Math.abs(grosze))}`;

/** Jak wyżej, ale pełne złote bez groszy: „−79 zł”, „−79,50 zł”. Do ciasnych miejsc. */
export const shortSignedMoney = (grosze: number) => signedMoney(grosze).replace(",00", "");
