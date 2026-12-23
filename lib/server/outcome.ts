import "server-only";

/** Wynik operacji na serwerze: komunikat dla użytkownika albo wartość. */
export type Outcome<T> = { error: string; value: null } | { error: null; value: T };

export const fail = (error: string) => ({ error, value: null });
export const done = <T>(value: T) => ({ error: null, value });
