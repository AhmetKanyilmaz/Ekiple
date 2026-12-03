"use client";

import type { AuthorizationContext } from "@workforce/contracts";
import { Menu, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { LogoutButton } from "@/app/dashboard/logout-button";
import { BrandMark } from "@/components/brand/brand-mark";
import { IconButton } from "@/components/ui/icon-button";

import { DashboardAutoRefresh } from "./dashboard-auto-refresh";
import { DashboardNavigation } from "./dashboard-navigation";
import { getDashboardNavigation } from "./navigation";

const ThemeToggle = dynamic(
  () => import("../theme/theme-toggle").then((module) => module.ThemeToggle),
  { ssr: false },
);

const roleLabels = {
  OWNER: "İşletme sahibi",
  MANAGER: "Yönetici",
  EMPLOYEE: "Çalışan",
} as const;

export function DashboardShell({
  children,
  context,
  unreadNotificationCount,
}: {
  children: React.ReactNode;
  context: AuthorizationContext;
  unreadNotificationCount: number;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const items = getDashboardNavigation(context.membership.role);

  function closeMenu({ restoreFocus = false } = {}) {
    setMenuOpen(false);
    if (restoreFocus)
      requestAnimationFrame(() => menuButtonRef.current?.focus());
  }

  useEffect(() => {
    if (!menuOpen) return;
    const firstFocusable = menuRef.current?.querySelector<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    firstFocusable?.focus();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu({ restoreFocus: true });
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeForDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", closeForDesktop);
    return () => desktop.removeEventListener("change", closeForDesktop);
  }, []);

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <DashboardAutoRefresh />
      <header className="sticky top-0 z-30 flex h-[72px] items-center gap-2 border-b border-line bg-surface px-4 lg:hidden">
        <BrandMark compact />
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-sm font-semibold"
            title={context.organization.name}
          >
            {context.organization.name}
          </p>
          <p className="text-xs text-slate-500">
            {roleLabels[context.membership.role]}
          </p>
        </div>
        <IconButton
          aria-controls="mobile-dashboard-menu"
          aria-expanded={menuOpen}
          label={menuOpen ? "Yönetim menüsünü kapat" : "Yönetim menüsünü aç"}
          onClick={() => setMenuOpen((open) => !open)}
          ref={menuButtonRef}
        >
          {menuOpen ? (
            <X aria-hidden="true" size={20} />
          ) : (
            <Menu aria-hidden="true" size={20} />
          )}
        </IconButton>
        <ThemeToggle compact />
      </header>

      <aside
        id="mobile-dashboard-menu"
        onKeyDown={(event) => {
          if (event.key !== "Tab" || !menuOpen) return;
          const focusable = Array.from(
            menuRef.current?.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ) ?? [],
          );
          if (!focusable.length) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        ref={menuRef}
        className={`${menuOpen ? "flex" : "hidden"} fixed inset-x-3 top-[80px] z-40 max-h-[calc(100vh-92px)] flex-col overflow-y-auto rounded-2xl border border-line bg-surface p-3 shadow-2xl shadow-slate-950/20 lg:sticky lg:top-0 lg:flex lg:h-screen lg:max-h-none lg:rounded-none lg:border-y-0 lg:border-l-0 lg:p-4 lg:shadow-none`}
      >
        <div className="hidden px-2 py-3 lg:block">
          <BrandMark />
        </div>
        <div className="mt-2 border-t border-line pt-3 lg:mt-5 lg:pt-5">
          <DashboardNavigation
            items={items}
            onNavigate={() => setMenuOpen(false)}
            unreadNotificationCount={unreadNotificationCount}
          />
        </div>
        <div className="mt-auto border-t border-line px-2 pt-4">
          <p
            className="truncate text-sm font-semibold text-ink"
            title={context.organization.name}
          >
            {context.organization.name}
          </p>
          <p className="mt-1 truncate text-xs text-muted">
            {context.profile.displayName ?? context.user.email}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {roleLabels[context.membership.role]}
          </p>
          <ThemeToggle />
          <LogoutButton />
        </div>
      </aside>

      {menuOpen ? (
        <button
          aria-label="Yönetim menüsünü kapat"
          className="fixed inset-0 z-30 bg-slate-950/25 lg:hidden"
          data-testid="mobile-menu-backdrop"
          onClick={() => closeMenu({ restoreFocus: true })}
          type="button"
        />
      ) : null}

      <main
        className="page-enter min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 xl:px-10"
        inert={menuOpen}
      >
        <div className="mx-auto w-full max-w-[1440px]">{children}</div>
      </main>
    </div>
  );
}
