import type { NextConfig } from "next";

// Nagłówki bezpieczeństwa. Strony nie da się osadzić w cudzej (ramka mogłaby
// podstępem przechwytywać kliknięcia), a adresy widoków z filtrami nie wyciekają
// do innych stron.
const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Podgląd na telefonie w sieci domowej (`npm run dev`, potem adres komputera).
  // Końcówka adresu się zmienia, stąd gwiazdka. Wersji produkcyjnej to nie dotyczy.
  allowedDevOrigins: ["192.168.0.*"],
  // Bez informacji o użytej technologii w odpowiedziach.
  poweredByHeader: false,
  // Tylko produkcja: podgląd w edytorze wyświetla stronę w ramce.
  headers: async () =>
    process.env.NODE_ENV === "production"
      ? [{ source: "/:path*", headers: SECURITY_HEADERS }]
      : [],
};

export default nextConfig;
