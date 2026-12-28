// Ikona i kolor konta. W bazie są tylko klucze z tej listy i z lib/palette.ts, więc wygląd
// można zmienić bez ruszania danych.

import {
  Banknote,
  Briefcase,
  Coins,
  CreditCard,
  Globe,
  Landmark,
  PiggyBank,
  Smartphone,
  Vault,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { Account, AccountKind } from "@/lib/accounts";
import { paletteColor, type PaletteColor } from "@/lib/palette";

export const ACCOUNT_ICONS = {
  wallet: { icon: Wallet, label: "Portfel" },
  bank: { icon: Landmark, label: "Bank" },
  card: { icon: CreditCard, label: "Karta" },
  piggy: { icon: PiggyBank, label: "Skarbonka" },
  cash: { icon: Banknote, label: "Banknot" },
  coins: { icon: Coins, label: "Monety" },
  vault: { icon: Vault, label: "Sejf" },
  globe: { icon: Globe, label: "Internet" },
  phone: { icon: Smartphone, label: "Telefon" },
  work: { icon: Briefcase, label: "Teczka" },
} satisfies Record<string, { icon: LucideIcon; label: string }>;

export type AccountIcon = keyof typeof ACCOUNT_ICONS;

export const isAccountIcon = (key: unknown): key is AccountIcon =>
  typeof key === "string" && Object.hasOwn(ACCOUNT_ICONS, key);

const KIND_ICON: Record<AccountKind, AccountIcon> = {
  bank: "wallet",
  oszczednosci: "piggy",
  portfel: "card",
  gotowka: "cash",
  inne: "coins",
};

export const defaultIcon = (kind: AccountKind): AccountIcon => KIND_ICON[kind];

export interface AccountStyle {
  icon: LucideIcon;
  /** null = biały krążek, jak przy kategoriach. */
  color: PaletteColor | null;
}

export function accountStyle({
  kind,
  icon,
  color,
}: Pick<Account, "kind" | "icon" | "color">): AccountStyle {
  return {
    icon: ACCOUNT_ICONS[isAccountIcon(icon) ? icon : defaultIcon(kind)].icon,
    color: paletteColor(color),
  };
}
