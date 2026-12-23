import { describe, expect, it } from "vitest";

import { money, signedMoney } from "@/lib/money";

// Intl wstawia twarde spacje.
const plain = (text: string) => text.replace(/\s/g, " ");

describe("kwoty", () => {
  it("oddziela tysiące także w liczbach czterocyfrowych", () => {
    expect([740000, 2431850, 450].map(money).map(plain)).toEqual(["7 400,00 zł", "24 318,50 zł", "4,50 zł"]);
  });

  it("dodaje znak, a zero zostawia bez znaku", () => {
    expect([80000, -4500, 0].map(signedMoney).map(plain)).toEqual(["+800,00 zł", "−45,00 zł", "0,00 zł"]);
  });
});
