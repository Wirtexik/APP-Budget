import { redirect } from "next/navigation";

import { HOME_PATH } from "@/lib/navigation";

// Adres główny, także ikony na ekranie telefonu. Niezalogowanego użytkownika
// proxy.ts kieruje z Pulpitu na /login.
export default function RootPage(): never {
  redirect(HOME_PATH);
}
