import {
  Bell,
  CalendarDays,
  CalendarOff,
  ChartNoAxesCombined,
  ClipboardPenLine,
  FileText,
  Megaphone,
  LayoutDashboard,
  MapPin,
  QrCode,
  RadioTower,
  Smartphone,
  UsersRound,
} from "lucide-react";

import type { DashboardIconName } from "./navigation";

const iconMap = {
  overview: LayoutDashboard,
  operations: RadioTower,
  branches: MapPin,
  employees: UsersRound,
  schedule: CalendarDays,
  qr: QrCode,
  corrections: ClipboardPenLine,
  leaves: CalendarOff,
  reports: ChartNoAxesCombined,
  announcements: Megaphone,
  documents: FileText,
  installation: Smartphone,
  notifications: Bell,
} satisfies Record<DashboardIconName, typeof LayoutDashboard>;

export function DashboardIcon({
  name,
  className,
}: {
  name: DashboardIconName;
  className?: string;
}) {
  const Icon = iconMap[name];
  return (
    <Icon
      aria-hidden="true"
      className={className}
      size={18}
      strokeWidth={1.8}
    />
  );
}
