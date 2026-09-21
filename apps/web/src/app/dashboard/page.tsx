import type { AuthorizationContext } from "@workforce/contracts";
import { redirect } from "next/navigation";

import { LogoutButton } from "./logout-button";
import { ApiProblem } from "@/lib/api/problem";
import { loadAuthorizationContext } from "@/lib/auth/authorization-context";

const roleLabels = {
  OWNER: "İşletme sahibi",
  MANAGER: "Yönetici",
  EMPLOYEE: "Çalışan",
} as const;

export default async function DashboardPage() {
  let context: AuthorizationContext;

  try {
    context = await loadAuthorizationContext();
  } catch (error) {
    if (error instanceof ApiProblem) {
      redirect("/login");
    }

    throw error;
  }

  return (
    <main className="min-h-screen bg-slate-100 px-6 py-10 text-slate-950">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold tracking-[0.16em] text-sky-700 uppercase">
              {context.organization.name}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Yönetim alanı
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {context.profile.displayName ?? context.user.email} ·{" "}
              {roleLabels[context.membership.role]}
            </p>
          </div>
          <LogoutButton />
        </header>

        <section className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-white/70 p-10 text-center">
          <p className="text-base font-medium text-slate-800">
            Güvenli oturum ve işletme kapsamı hazır.
          </p>
          <p className="mt-2 text-sm text-slate-500">
            Şube ve çalışan yönetimi bir sonraki geliştirme fazında eklenecek.
          </p>
        </section>
      </div>
    </main>
  );
}
