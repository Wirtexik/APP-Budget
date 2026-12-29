// Ikona i kolor kategorii (czysta logika). W bazie są tylko klucze z tej listy i z
// lib/palette.ts, więc wygląd można zmienić bez ruszania danych.
//
// Wersja 2.0 (`categoryLook`) pokazuje to, co wybrano w Ustawieniach, a bez wyboru ikonę
// domyślną w białym krążku. Stara wersja (`categoryStyle`) wyboru nie zna: kategorie
// domyślne mają w niej stałą ikonę i kolor, a własne ikonę ogólną i kolor z palety
// wybrany po nazwie – zawsze ten sam, bez względu na wielkość liter i spacje na brzegach.

import {
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Clapperboard,
  Coffee,
  Coins,
  Droplets,
  Dumbbell,
  Flame,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Hammer,
  HandHeart,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  Music,
  PawPrint,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  Scissors,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sprout,
  Tag,
  TrendingUp,
  Tv,
  Umbrella,
  UtensilsCrossed,
  Wallet,
  Wifi,
  Wine,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { DEFAULT_CATEGORIES, sameCategory } from "@/lib/categories";
import type { Category, CategoryRef } from "@/lib/budget";
import { paletteColor, type PaletteColor } from "@/lib/palette";

export const CATEGORY_ICONS = {
  food: { icon: UtensilsCrossed, label: "Jedzenie" },
  shopping: { icon: ShoppingCart, label: "Zakupy" },
  coffee: { icon: Coffee, label: "Kawa" },
  wine: { icon: Wine, label: "Alkohol" },
  car: { icon: Car, label: "Samochód" },
  fuel: { icon: Fuel, label: "Paliwo" },
  bus: { icon: Bus, label: "Komunikacja" },
  bike: { icon: Bike, label: "Rower" },
  plane: { icon: Plane, label: "Podróże" },
  house: { icon: House, label: "Dom" },
  sofa: { icon: Sofa, label: "Meble" },
  repair: { icon: Hammer, label: "Remont" },
  garden: { icon: Sprout, label: "Ogród" },
  receipt: { icon: Receipt, label: "Rachunki" },
  power: { icon: Zap, label: "Prąd" },
  water: { icon: Droplets, label: "Woda" },
  heating: { icon: Flame, label: "Ogrzewanie" },
  internet: { icon: Wifi, label: "Internet" },
  phone: { icon: Smartphone, label: "Telefon" },
  insurance: { icon: Umbrella, label: "Ubezpieczenie" },
  film: { icon: Clapperboard, label: "Rozrywka" },
  tv: { icon: Tv, label: "Telewizja" },
  games: { icon: Gamepad2, label: "Gry" },
  music: { icon: Music, label: "Muzyka" },
  books: { icon: BookOpen, label: "Książki" },
  sport: { icon: Dumbbell, label: "Sport" },
  health: { icon: HeartPulse, label: "Zdrowie" },
  pills: { icon: Pill, label: "Leki" },
  beauty: { icon: Scissors, label: "Fryzjer" },
  clothes: { icon: Shirt, label: "Ubrania" },
  baby: { icon: Baby, label: "Dzieci" },
  pet: { icon: PawPrint, label: "Zwierzęta" },
  school: { icon: GraduationCap, label: "Nauka" },
  laptop: { icon: Laptop, label: "Elektronika" },
  gift: { icon: Gift, label: "Prezenty" },
  help: { icon: HandHeart, label: "Pomoc innym" },
  bank: { icon: Landmark, label: "Bank" },
  work: { icon: Briefcase, label: "Praca" },
  wallet: { icon: Wallet, label: "Portfel" },
  coins: { icon: Coins, label: "Monety" },
  profit: { icon: TrendingUp, label: "Zysk" },
  piggy: { icon: PiggyBank, label: "Skarbonka" },
  tag: { icon: Tag, label: "Metka" },
} satisfies Record<string, { icon: LucideIcon; label: string }>;

export type CategoryIconKey = keyof typeof CATEGORY_ICONS;

export const isCategoryIcon = (key: unknown): key is CategoryIconKey =>
  typeof key === "string" && Object.hasOwn(CATEGORY_ICONS, key);

const FALLBACK_KEY: CategoryIconKey = "tag";
/** Kategoria własna bez wybranej ikony i wpis bez kategorii. */
export const FALLBACK_ICON: LucideIcon = CATEGORY_ICONS[FALLBACK_KEY].icon;

const DEFAULT_STYLES: Record<string, { icon: CategoryIconKey; /** Stara wersja. */ color: string }> = {
  Jedzenie: { icon: "food", color: "#F97316" },
  Transport: { icon: "car", color: "#0EA5E9" },
  Rachunki: { icon: "receipt", color: "#6366F1" },
  Rozrywka: { icon: "film", color: "#EC4899" },
  Zdrowie: { icon: "health", color: "#EF4444" },
  Skarbonka: { icon: "piggy", color: "#8B5CF6" },
  Wynagrodzenie: { icon: "wallet", color: "#10B981" },
  Premia: { icon: "gift", color: "#A855F7" },
  "Inne przychody": { icon: "coins", color: "#14B8A6" },
  "Ze skarbonki": { icon: "repair", color: "#22C55E" },
};

const defaultStyle = (category: CategoryRef) => {
  const preset = DEFAULT_CATEGORIES.find((d) => sameCategory(category, d));
  return preset && DEFAULT_STYLES[preset.name];
};

/** Domyślna, której nikt jeszcze nie użył, nie ma wiersza w bazie, więc i wyboru. */
export type StyledCategory = CategoryRef & Pick<Category, "icon" | "color">;

/** Ikona wybrana w Ustawieniach albo domyślna. */
export const categoryIconKey = (category: StyledCategory): CategoryIconKey =>
  isCategoryIcon(category.icon) ? category.icon : (defaultStyle(category)?.icon ?? FALLBACK_KEY);

export interface CategoryLook {
  icon: LucideIcon;
  /** null = biały krążek. */
  color: PaletteColor | null;
}

/** Wygląd w wersji 2.0; `undefined` – wpis bez kategorii. */
export const categoryLook = (category: StyledCategory | undefined): CategoryLook => ({
  icon: category ? CATEGORY_ICONS[categoryIconKey(category)].icon : FALLBACK_ICON,
  color: paletteColor(category?.color),
});

export interface CategoryStyle {
  icon: LucideIcon;
  /** Kolor hex, czytelny w obu motywach. */
  color: string;
}

/** Paleta starej wersji dla kategorii własnych. */
export const CATEGORY_PALETTE = [
  "#8B5CF6",
  "#6366F1",
  "#0EA5E9",
  "#14B8A6",
  "#F59E0B",
  "#F97316",
  "#EC4899",
  "#84CC16",
] as const;

// djb2 – prosty, stabilny hash; wystarczy do rozłożenia nazw na paletę.
function hashName(name: string) {
  let hash = 5381;
  for (const char of name.trim().toLowerCase()) {
    hash = ((hash << 5) + hash + char.codePointAt(0)!) >>> 0;
  }
  return hash;
}

/** Wygląd w starej wersji. */
export function categoryStyle(category: CategoryRef): CategoryStyle {
  const preset = defaultStyle(category);
  if (preset) return { icon: CATEGORY_ICONS[preset.icon].icon, color: preset.color };
  return {
    icon: FALLBACK_ICON,
    color: CATEGORY_PALETTE[hashName(category.name) % CATEGORY_PALETTE.length],
  };
}
