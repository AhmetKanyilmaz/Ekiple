import type { AuthorizationContext } from "@workforce/contracts";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ApiProblem } from "@/lib/api/problem";
import { loadAuthorizationContext } from "@/lib/auth/authorization-context";

import { LogoutButton } from "./logout-button";

const roleLabels = {
  OWNER: "İşletme sahibi",
  MANAGER: "Yönetici",
  EMPLOYEE: "Çalışan",
} as const;

export default async function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  let context: AuthorizationContext;

  try {
    context = await loadAuthorizationContext();
  } catch (error) {
    if (error instanceof ApiProblem) redirect("/login");
    throw error;
  }

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#12372a] text-sm font-bold text-white">
              ÇY
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold">
                {context.organization.name}
              </p>
              <p className="truncate text-xs text-slate-500">
                {context.profile.displayName ?? context.user.email} ·{" "}
                {roleLabels[context.membership.role]}
              </p>
            </div>
          </div>
          <LogoutButton />
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 lg:grid-cols-[220px_1fr] lg:px-8">
        <aside className="rounded-2xl border border-slate-200 bg-white p-3 lg:sticky lg:top-6 lg:h-fit">
          <nav
            aria-label="Yönetim menüsü"
            className="grid grid-cols-2 gap-1 lg:grid-cols-1"
          >
            <NavLink href="/dashboard">Genel bakış</NavLink>
            {context.membership.role !== "EMPLOYEE" ? (
              <>
                <NavLink href="/dashboard/branches">Şubeler</NavLink>
                <NavLink href="/dashboard/employees">Çalışanlar</NavLink>
                <NavLink href="/dashboard/schedule">Vardiya planı</NavLink>
                <NavLink href="/dashboard/qr">QR ekranları</NavLink>
                <NavLink href="/dashboard/corrections">Talepler</NavLink>
                <NavLink href="/dashboard/leaves">İzin yönetimi</NavLink>
                <NavLink href="/dashboard/reports">Raporlar</NavLink>
              </>
            ) : null}
            <NavLink href="/dashboard/notifications">Bildirimler</NavLink>
          </nav>
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}

function NavLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-emerald-50 hover:text-[#12372a]"
      href={href}
    >
      {children}
    </Link>
  );
}
