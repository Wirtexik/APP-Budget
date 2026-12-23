// Narzędzia do sprawdzania formularzy po stronie serwera (czysta logika). Akcję serwera może
// wywołać każdy zalogowany z dowolną treścią, więc nic nie zakładamy o jej kształcie.

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export const fail = (error: string) => ({ ok: false, error }) as const;
export const ok = <T>(value: T) => ({ ok: true, value }) as const;

export const fields = (raw: unknown) =>
  (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

export const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
