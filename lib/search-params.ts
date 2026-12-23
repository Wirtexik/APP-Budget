/** `searchParams` strony z Next. */
export type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Jako URLSearchParams, tak jak w przeglądarce; z powtórzonych wartości liczy się pierwsza. */
export async function readSearchParams(raw: PageSearchParams): Promise<URLSearchParams> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  return params;
}
