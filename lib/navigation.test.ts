import { describe, expect, it } from "vitest";

import { HOME_PATH, LOGIN_PATH, VIEWS, activeView, findView, viewHref } from "@/lib/navigation";
import { config } from "@/proxy";

describe("nawigacja", () => {
  it("ma niepowtarzalne widoki, a strona startowa jest jednym z nich", () => {
    expect(new Set(VIEWS.map((v) => v.id)).size).toBe(VIEWS.length);
    expect(VIEWS.map(viewHref)).toContain(HOME_PATH);
  });

  it("rozpoznaje widok z adresu, także na podstronie", () => {
    expect(activeView("/konta")?.id).toBe("konta");
    expect(activeView("/konta/nowe")?.id).toBe("konta");
    expect(activeView("/")).toBeUndefined();
    expect(activeView("/kontakt")).toBeUndefined();
    expect(findView("login")).toBeUndefined();
  });

  it("mieści się w dolnym pasku telefonu (3 widoki, „+” i „Więcej”)", () => {
    expect(VIEWS.filter((v) => v.dock)).toHaveLength(3);
  });
});

describe("proxy", () => {
  it("chroni każdy widok z menu i obejmuje ekran logowania", () => {
    expect([...config.matcher].sort()).toEqual(
      [LOGIN_PATH, ...VIEWS.map((v) => `${viewHref(v)}/:path*`)].sort()
    );
  });
});
