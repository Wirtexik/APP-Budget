// Ikona celu. W bazie jest tylko klucz z tej listy, więc zestaw można zmienić bez ruszania
// danych.

import {
  Baby,
  Bike,
  Camera,
  Car,
  Gift,
  GraduationCap,
  Hammer,
  Heart,
  House,
  Laptop,
  PiggyBank,
  Plane,
  Shield,
  Smartphone,
  Sofa,
  Target,
  type LucideIcon,
} from "lucide-react";

import type { Goal, GoalRef } from "@/lib/goals";

export const GOAL_ICONS = {
  target: { icon: Target, label: "Cel" },
  plane: { icon: Plane, label: "Podróż" },
  shield: { icon: Shield, label: "Poduszka finansowa" },
  laptop: { icon: Laptop, label: "Laptop" },
  phone: { icon: Smartphone, label: "Telefon" },
  car: { icon: Car, label: "Samochód" },
  bike: { icon: Bike, label: "Rower" },
  house: { icon: House, label: "Dom" },
  sofa: { icon: Sofa, label: "Meble" },
  repair: { icon: Hammer, label: "Remont" },
  gift: { icon: Gift, label: "Prezent" },
  heart: { icon: Heart, label: "Zdrowie" },
  school: { icon: GraduationCap, label: "Nauka" },
  baby: { icon: Baby, label: "Dziecko" },
  camera: { icon: Camera, label: "Hobby" },
} satisfies Record<string, { icon: LucideIcon; label: string }>;

export type GoalIcon = keyof typeof GOAL_ICONS;

export const isGoalIcon = (key: unknown): key is GoalIcon =>
  typeof key === "string" && Object.hasOwn(GOAL_ICONS, key);

/** Skarbonka na listach transferów nie występuje, więc tam `is_piggy` nie jest potrzebne. */
export type GoalLook = Pick<GoalRef, "icon"> & Partial<Pick<Goal, "is_piggy">>;

export const goalStyle = ({ icon, is_piggy }: GoalLook): { icon: LucideIcon } =>
  is_piggy ? { icon: PiggyBank } : GOAL_ICONS[isGoalIcon(icon) ? icon : "target"];
