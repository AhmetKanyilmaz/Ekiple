"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { DashboardIcon } from "./dashboard-icon";
import { isDashboardRouteActive, type DashboardNavItem } from "./navigation";

export function DashboardNavigation({
  items,
  onNavigate,
}: {
  items: DashboardNavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Yönetim menüsü" className="grid gap-1">
      {items.map((item) => {
        const active = isDashboardRouteActive(pathname, item.href);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={`group relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium motion-safe:transition-[background-color,color,transform] motion-safe:duration-150 active:translate-y-px ${
              active
                ? "bg-white/11 text-white"
                : "text-emerald-50/70 hover:bg-white/7 hover:text-white"
            }`}
            href={item.href}
            key={item.id}
            onClick={onNavigate}
          >
            {active ? (
              <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-[#67d2bf]" />
            ) : null}
            <DashboardIcon
              className={active ? "text-[#8ee3d3]" : "text-emerald-100/55"}
              name={item.id}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
