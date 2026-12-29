// Ciasteczka sesji tylko po HTTPS. Na http://localhost i w sieci domowej
// (podgląd na telefonie) `secure` musi być wyłączone, bo przeglądarka
// odrzuciłaby ciasteczko i nie dałoby się zalogować.
export const sessionCookieOptions = (protocol: string | null | undefined) => ({
  // Za serwerem pośredniczącym nagłówek bywa listą („https,http”) – liczy się
  // pierwszy wpis, czyli połączenie z przeglądarką.
  secure: /^https\b/.test(protocol ?? ""),
});
