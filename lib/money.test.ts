import { describe, expect, it } from "vitest";

import {
  money,
  shortMoney,
  shortSignedMoney,
  signedMoney,
  signedZloty,
  thousands,
  tightMoney,
  wholeMoney,
  wholeZloty,
} from "@/lib/money";

// Intl wstawia twarde spacje.
const plain = (text: string) => text.replace(/\s/g, " ");

describe("kwoty", () => {
  it("oddziela tysiące także w liczbach czterocyfrowych", () => {
    expect([740000, 2431850, 450].map(money).map(plain)).toEqual(["7 400,00 zł", "24 318,50 zł", "4,50 zł"]);
  });

  it("zaokrągla duże liczby do pełnych złotych", () => {
    expect([740049, 740050, 0].map(wholeZloty).map(plain)).toEqual(["7 400", "7 401", "0"]);
  });

  it("w ciasnych miejscach pomija zerowe grosze", () => {
    expect([-7900, -7950, 100000, 0].map(shortSignedMoney).map(plain)).toEqual(["−79 zł", "−79,50 zł", "+1 000 zł", "0 zł"]);
    expect([7900, 7950, 180000].map(shortMoney).map(plain)).toEqual(["79 zł", "79,50 zł", "1 800 zł"]);
  });

  it("w kratce kalendarza zostają złote, a drobne nie udają zera", () => {
    expect([18640, 120000, 99, 30, -30, 0].map(tightMoney).map(plain)).toEqual(["186", "1 200", "0,99", "0,30", "−0,30", "0"]);
  });

  it("saldo w kratce na telefonie skraca do tysięcy i nie zawyża", () => {
    expect([74399, 99999, 100000, 2749900, 9999900, 12499900].map(thousands).map(plain)).toEqual(["743", "999", "1,0k", "27,4k", "99,9k", "124k"]);
    expect([-125700, -45099, 30, -30, 0].map(thousands).map(plain)).toEqual(["−1,2k", "−450", "0,30", "−0,30", "0"]);
  });

  it("w zdaniach podaje pełne złote, a drobne dokładnie", () => {
    expect([740049, 30, 0, -12000].map(wholeMoney).map(plain)).toEqual(["7 400 zł", "0,30 zł", "0 zł", "−120 zł"]);
  });

  it("pod słupkiem ma znak, a kilka groszy to zero", () => {
    expect([410400, -32000, 0, 30, -49].map(signedZloty).map(plain)).toEqual(["+4 104", "−320", "0", "0", "0"]);
  });

  it("dodaje znak, a zero zostawia bez znaku", () => {
    expect([80000, -4500, 0].map(signedMoney).map(plain)).toEqual(["+800,00 zł", "−45,00 zł", "0,00 zł"]);
  });
});
