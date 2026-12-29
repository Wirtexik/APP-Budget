// Siatka kart (Pulpit, Konta): 12 kolumn. W węższym oknie (rozwinięte menu, pół
// ekranu) karty zajmują ich więcej. Wspólna dla widoku i zarysu przy wczytywaniu.
// Poniżej 600 px (telefon) karty są ciaśniej i mają mniejsze zaokrąglenia.

export const GRID =
  "grid grid-cols-12 gap-4 @max-[600px]:gap-3 @max-[600px]:*:rounded-[22px]";

export const SPAN = {
  wide: "col-span-12 @min-[900px]:col-span-8",
  side: "col-span-12 @min-[900px]:col-span-4",
  tile: "col-span-6 @min-[900px]:col-span-3",
  third: "col-span-6 @min-[900px]:col-span-4",
  full: "col-span-12",
};

/**
 * Obok `truncate`: na telefonie i na dotyku długi tekst zawija się zamiast ucinać, bo nie ma
 * tam dymka z całą nazwą.
 */
export const TOUCH_WRAP = "wrap-break-word touch:leading-snug touch:whitespace-normal";
