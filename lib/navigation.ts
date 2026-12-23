// Widoki wersji 2.0 (czysta logika): menu boczne, dolny pasek i adresy.
// Ikony dobiera components/shell/view-icon.tsx.

export const LOGIN_PATH = "/login";
export const HOME_PATH = "/pulpit";

export type ViewId =
  | "pulpit"
  | "transakcje"
  | "analityka"
  | "kalendarz"
  | "budzety"
  | "konta"
  | "znajomi"
  | "stale"
  | "import"
  | "ustawienia";

export interface AppView {
  id: ViewId;
  label: string;
  /** Jedno zdanie pod tytułem widoku. */
  description: string;
  /** Na telefonie w dolnym pasku; pozostałe widoki są pod „Więcej”. */
  dock: boolean;
  /** Etap z DO_ZROBIENIA.md, w którym powstaje widok. */
  stage: number;
  /** Odpowiednik w starym interfejsie, dopóki widok nie jest gotowy. */
  legacyHref: string | null;
}

export interface NavSection {
  label: string;
  views: AppView[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Główne",
    views: [
      {
        id: "pulpit",
        label: "Pulpit",
        description: "Najważniejsze liczby miesiąca na jednym ekranie.",
        dock: true,
        stage: 2,
        legacyHref: "/",
      },
      {
        id: "transakcje",
        label: "Transakcje",
        description: "Cała historia wpisów, z łączeniem takich samych zakupów.",
        dock: true,
        stage: 2,
        legacyHref: "/?widok=historia",
      },
      {
        id: "analityka",
        label: "Analityka",
        description: "Odpowiedź na pytanie, gdzie znikają pieniądze.",
        dock: false,
        stage: 6,
        legacyHref: "/?widok=raporty",
      },
      {
        id: "kalendarz",
        label: "Kalendarz",
        description: "Płatności i przewidywane saldo dzień po dniu.",
        dock: false,
        stage: 6,
        legacyHref: null,
      },
    ],
  },
  {
    label: "Pieniądze",
    views: [
      {
        id: "konta",
        label: "Konta",
        description: "Bank, oszczędności, portfele i gotówka w jednym miejscu.",
        dock: true,
        stage: 3,
        legacyHref: null,
      },
      {
        id: "znajomi",
        label: "Znajomi",
        description: "Zwroty i przelewy z osobami, które też mają Budżet.",
        dock: false,
        stage: 4,
        legacyHref: null,
      },
      {
        id: "budzety",
        label: "Budżety i cele",
        description: "Limity na kategorie i odkładanie na konkretny cel.",
        dock: false,
        stage: 5,
        legacyHref: null,
      },
      {
        id: "stale",
        label: "Stałe płatności",
        description: "Zlecenia i abonamenty z kosztem w skali roku.",
        dock: false,
        stage: 6,
        legacyHref: "/?widok=zlecenia",
      },
    ],
  },
  {
    label: "System",
    views: [
      {
        id: "import",
        label: "Import i eksport",
        description: "Wyciąg z banku bez przepisywania i kopia danych.",
        dock: false,
        stage: 7,
        legacyHref: null,
      },
      {
        id: "ustawienia",
        label: "Ustawienia",
        description: "Kategorie, hasło i wygląd.",
        dock: false,
        stage: 7,
        legacyHref: null,
      },
    ],
  },
];

export const VIEWS: AppView[] = NAV_SECTIONS.flatMap((section) => section.views);

export const viewHref = (view: AppView) => `/${view.id}`;

export const findView = (id: string) => VIEWS.find((view) => view.id === id);

// Widok z adresu, także dla podstron („/konta/nowe” należy do „Konta”).
export const activeView = (pathname: string) => findView(pathname.split("/")[1] ?? "");
