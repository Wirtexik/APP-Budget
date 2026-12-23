// Siatka kart (Pulpit, Konta): 12 kolumn. W węższym oknie (rozwinięte menu, pół
// ekranu) karty zajmują ich więcej. Wspólna dla widoku i zarysu przy wczytywaniu.

export const GRID = "grid grid-cols-12 gap-4";

export const SPAN = {
  wide: "col-span-12 @min-[900px]:col-span-8",
  side: "col-span-12 @min-[900px]:col-span-4",
  tile: "col-span-6 @min-[900px]:col-span-3",
  third: "col-span-6 @min-[900px]:col-span-4",
  full: "col-span-12",
};
