import {
  CalendarDays,
  ChartPie,
  FileUp,
  House,
  ReceiptText,
  Repeat,
  Settings,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { ViewId } from "@/lib/navigation";

const ICONS: Record<ViewId, LucideIcon> = {
  pulpit: House,
  transakcje: ReceiptText,
  analityka: ChartPie,
  kalendarz: CalendarDays,
  konta: Wallet,
  budzety: Target,
  stale: Repeat,
  import: FileUp,
  ustawienia: Settings,
};

export function ViewIcon({ id, className }: { id: ViewId; className?: string }) {
  const Icon = ICONS[id];
  return <Icon aria-hidden className={className} />;
}
