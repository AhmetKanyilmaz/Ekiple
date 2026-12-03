"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { DashboardIcon } from "./dashboard-icon";
import { isDashboardRouteActive, type DashboardNavItem } from "./navigation";

export function DashboardNavigation({
  items,
  onNavigate,
  unreadNotificationCount = 0,
}: {
  items: DashboardNavItem[];
  onNavigate?: () => void;
  unreadNotificationCount?: number;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Yönetim menüsü" className="grid gap-1">
      {items.map((item) => {
        const active = isDashboardRouteActive(pathname, item.href);
        const isNotifications = item.id === "notifications";
        const unread = isNotifications ? unreadNotificationCount : 0;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            aria-label={
              unread ? `Bildirimler, ${unread} okunmamış bildirim` : undefined
            }
            className={`group relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium motion-safe:transition-[background-color,color,transform] motion-safe:duration-150 active:translate-y-px ${
              active
                ? "bg-brand-soft text-accent"
                : "text-muted hover:bg-canvas hover:text-ink"
            }`}
            href={item.href}
            key={item.id}
            onClick={onNavigate}
          >
            {active ? (
              <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-[#22d3ee]" />
            ) : null}
            <DashboardIcon
              className={active ? "text-accent" : "text-muted"}
              name={item.id}
            />
            <span>{item.label}</span>
            {unread ? (
              <span
                aria-hidden="true"
                className="ml-auto min-w-5 rounded-full bg-brand px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-white"
              >
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
