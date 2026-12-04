export type DashboardIconName =
  | "overview"
  | "operations"
  | "branches"
  | "employees"
  | "schedule"
  | "qr"
  | "corrections"
  | "leaves"
  | "reports"
  | "announcements"
  | "documents"
  | "installation"
  | "notifications";

export type DashboardNavItem = {
  id: DashboardIconName;
  href: string;
  label: string;
};

const operationalItems: DashboardNavItem[] = [
  {
    id: "operations",
    href: "/dashboard/operations",
    label: "Operasyon merkezi",
  },
  { id: "branches", href: "/dashboard/branches", label: "Şubeler" },
  { id: "employees", href: "/dashboard/employees", label: "Çalışanlar" },
  { id: "schedule", href: "/dashboard/schedule", label: "Vardiya planı" },
  { id: "qr", href: "/dashboard/qr", label: "QR ekranları" },
  { id: "corrections", href: "/dashboard/corrections", label: "Talepler" },
  { id: "leaves", href: "/dashboard/leaves", label: "İzin yönetimi" },
  { id: "reports", href: "/dashboard/reports", label: "Raporlar" },
  {
    id: "announcements",
    href: "/dashboard/announcements",
    label: "Duyurular",
  },
  { id: "documents", href: "/dashboard/documents", label: "Belgeler" },
];

export function getDashboardNavigation(role: "OWNER" | "MANAGER" | "EMPLOYEE") {
  const items: DashboardNavItem[] = [
    { id: "overview", href: "/dashboard", label: "Genel bakış" },
  ];

  if (role !== "EMPLOYEE") items.push(...operationalItems);
  if (role === "OWNER") {
    items.push({
      id: "installation",
      href: "/dashboard/installation",
      label: "Mobil bağlantı",
    });
  }
  items.push({
    id: "notifications",
    href: "/dashboard/notifications",
    label: "Bildirimler",
  });
  return items;
}

export function isDashboardRouteActive(pathname: string, href: string) {
  return href === "/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}
