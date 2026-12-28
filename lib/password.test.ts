import { describe, expect, it } from "vitest";

import { SESSION_EXPIRED } from "@/lib/action-result";
import { passwordError, passwordFailure } from "@/lib/password";

const values = (next: string, repeated = next, current = "stare-haslo") => ({
  current,
  next,
  repeated,
});

describe("passwordError", () => {
  it("przepuszcza poprawną zmianę, także ze spacjami i polskimi literami", () => {
    expect(passwordError(values("nowe hasło 1"))).toBeNull();
  });

  it("wymaga obecnego hasła i co najmniej 8 znaków", () => {
    expect(passwordError(values("nowe-haslo", "nowe-haslo", ""))).toBe("Podaj obecne hasło.");
    expect(passwordError(values("1234567"))).toContain("co najmniej 8");
    expect(passwordError(values("12345678"))).toBeNull();
  });

  it("długość liczy w bajtach, bo tak liczy Supabase", () => {
    expect(passwordError(values("a".repeat(72)))).toBeNull();
    expect(passwordError(values("a".repeat(73)))).toContain("za długie");
    expect(passwordError(values("ż".repeat(36)))).toBeNull();
    expect(passwordError(values("ż".repeat(37)))).toContain("za długie");
  });

  it("wyłapuje literówkę i to samo hasło", () => {
    expect(passwordError(values("nowe-haslo", "nowe-hasło"))).toContain("inne niż nowe");
    expect(passwordError(values("stare-haslo"))).toContain("takie samo");
  });
});

describe("passwordFailure", () => {
  it("tłumaczy odmowy Supabase", () => {
    const failure = (code: string, reasons?: string[]) =>
      passwordFailure({ code, message: "english", reasons });
    expect(failure("invalid_credentials")).toBe("Obecne hasło jest nieprawidłowe.");
    expect(failure("current_password_invalid")).toBe("Obecne hasło jest nieprawidłowe.");
    expect(failure("same_password")).toContain("takie samo");
    expect(failure("session_not_found")).toBe(SESSION_EXPIRED);
    expect(failure("over_request_rate_limit")).toContain("Za dużo prób");
    expect(failure("weak_password", ["pwned"])).toContain("wyciekły");
    expect(failure("weak_password", ["characters"])).toContain("za proste");
    expect(failure("weak_password")).toBe("Nowe hasło jest za słabe.");
  });

  it("nie pokazuje angielskich komunikatów", () => {
    expect(passwordFailure({ message: "Failed to fetch" })).toContain("Brak połączenia");
    expect(passwordFailure({ code: "unexpected_failure", message: "boom" })).toContain(
      "Coś poszło nie tak"
    );
  });
});
