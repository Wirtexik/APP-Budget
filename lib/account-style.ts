// Ikona i kolor konta. W bazie są tylko klucze z tych list, więc paletę można
// zmienić bez ruszania danych.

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

/** Paleta wykresów z prototypu. `ink`: na jasnym kolorze ikona jest ciemna, nie biała. */
export const ACCOUNT_COLORS = {
  blue: { label: "Niebieski", hex: "#257de0", ink: false },
  violet: { label: "Fioletowy", hex: "#6a4ce2", ink: false },
  pink: { label: "Różowy", hex: "#ee7fac", ink: true },
  red: { label: "Czerwony", hex: "#ec4647", ink: false },
  orange: { label: "Pomarańczowy", hex: "#f47230", ink: true },
  yellow: { label: "Żółty", hex: "#f2a600", ink: true },
  mint: { label: "Miętowy", hex: "#00b894", ink: true },
  green: { label: "Zielony", hex: "#008a17", ink: false },
} satisfies Record<string, { label: string; hex: string; ink: boolean }>;

export type AccountColor = keyof typeof ACCOUNT_COLORS;

export const isAccountIcon = (key: unknown): key is AccountIcon =>
  typeof key === "string" && Object.hasOwn(ACCOUNT_ICONS, key);

export const isAccountColor = (key: unknown): key is AccountColor =>
  typeof key === "string" && Object.hasOwn(ACCOUNT_COLORS, key);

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
  color: (typeof ACCOUNT_COLORS)[AccountColor] | null;
}

export function accountStyle({
  kind,
  icon,
  color,
}: Pick<Account, "kind" | "icon" | "color">): AccountStyle {
  return {
    icon: ACCOUNT_ICONS[isAccountIcon(icon) ? icon : defaultIcon(kind)].icon,
    color: isAccountColor(color) ? ACCOUNT_COLORS[color] : null,
  };
}
