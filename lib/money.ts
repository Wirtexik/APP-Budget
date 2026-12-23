// Kwoty w wersji 2.0, zawsze w groszach (liczbach całkowitych).

// `useGrouping: "always"` – domyślnie polski format nie oddziela tysięcy
// w liczbach czterocyfrowych („7400”), a obok „24 318” wyglądałoby to na błąd.
const FORMAT = new Intl.NumberFormat("pl-PL", {
  style: "currency",
  currency: "PLN",
  useGrouping: "always",
});

/** „1 234,50 zł”. */
export const money = (grosze: number) => FORMAT.format(grosze / 100);

/** Ze znakiem: „+800,00 zł”, „−45,00 zł”; zero bez znaku. */
export const signedMoney = (grosze: number) =>
  `${grosze > 0 ? "+" : grosze < 0 ? "−" : ""}${money(Math.abs(grosze))}`;
