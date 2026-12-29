export interface SupabaseEnv {
  url: string;
  anonKey: string;
}

// Zmienne w .env.local są początkowo puste – wtedy null zamiast wyjątku
// z biblioteki. Pełne nazwy `process.env.NEXT_PUBLIC_…` są konieczne: Next
// podstawia je w kodzie przeglądarki podczas budowania.
export function supabaseEnv(): SupabaseEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}
